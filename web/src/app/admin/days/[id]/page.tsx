import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatClubDateTime } from "@/lib/slots";
import { formatClubDateWithHoliday } from "@/lib/club-date-label";
import { setPlayingDayStatus } from "@/actions/admin";
import { TeeSheetGrid } from "@/components/TeeSheetGrid";
import { RegenerateSlotsForm } from "@/components/RegenerateSlotsForm";
import { AdminDayActions } from "@/components/AdminDayActions";
import { autoClosePlayingDayIfPast } from "@/lib/playing-days";
import { getClubSettings, resolveClubDisplayName } from "@/lib/club";
import { decimalToNumber } from "@/lib/playing-day-settings";
import {
  ensureDayHandicaps,
  nonHandicappedFlagsForNames,
  sheetHandicapFields,
  visitorFlagsForNames,
  visitorStateForPlace,
} from "@/lib/handicap-place";
import { normalizePlayerNameKey } from "@/lib/player-name";
import { loadTeeSheetNameChoices } from "@/lib/player-directory";
import { loadBookingFeeCatalog } from "@/lib/booking-fee-resolve";
import { buildTeeSheetJpegModel } from "@/lib/teesheet-jpeg";
import {
  auditMetadataMentionsDay,
  formatAuditPlayerSummary,
  parseAuditMetadata,
} from "@/lib/audit-format";

export default async function AdminDayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");
  const { id } = await params;

  await autoClosePlayingDayIfPast(id);
  await ensureDayHandicaps(id);

  const day = await prisma.playingDay.findUnique({
    where: { id },
    include: {
      slots: {
        orderBy: [{ teeNumber: "asc" }, { startsAt: "asc" }],
        include: {
          places: {
            where: { booking: { cancelledAt: null } },
            orderBy: { position: "asc" },
            include: {
              booking: {
                select: {
                  ownerId: true,
                  payCover: true,
                  payMethod: true,
                  payFeeNote: true,
                  paidAt: true,
                },
              },
            },
          },
        },
      },
    },
  });
  if (!day) notFound();

  async function publish() {
    "use server";
    await setPlayingDayStatus(id, "PUBLISHED");
  }

  const formatOfPlay =
    day.formatLabel ||
    (day.format === "SHOTGUN" ? "Shotgun" : "Tee Times");
  const settings = await getClubSettings();
  const clubName = resolveClubDisplayName(settings.clubName);
  const jpegModel = await buildTeeSheetJpegModel(day.id);
  const nameChoices = await loadTeeSheetNameChoices();
  const bookingFeeCatalog = await loadBookingFeeCatalog();

  // Light day audit: recent logs for this sheet (PlayingDay id or metadata.dayId).
  const recentLogs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 80,
    include: { actor: { select: { name: true, email: true } } },
  });
  const dayAudit = recentLogs
    .filter(
      (l) =>
        (l.entityType === "PlayingDay" && l.entityId === day.id) ||
        auditMetadataMentionsDay(l.metadata, day.id),
    )
    .slice(0, 12);

  return (
    <div className="card-stack">
      <Link href="/admin" className="text-sm text-emerald-800 underline">
        Admin home
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-emerald-900/60">{day.status}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AdminDayActions
            dayId={day.id}
            status={day.status}
            jpegModel={jpegModel}
          />
          <Link href={`/admin/fees/${day.id}`} className="btn btn-secondary">
            Entry fee for the day
          </Link>
          {day.status === "DRAFT" && (
            <form action={publish} className="flex flex-col items-end gap-1">
              <button className="btn" type="submit">
                Publish
              </button>
              <p className="max-w-[14rem] text-right text-xs text-emerald-900/60">
                Opens booking immediately for members.
              </p>
            </form>
          )}
        </div>
      </div>

      {day.format === "TEE_TIMES" && (
        <RegenerateSlotsForm
          dayId={day.id}
          firstTeeTime={day.firstTeeTime}
          lastTeeTime={day.lastTeeTime}
          intervalMinutes={day.intervalMinutes}
        />
      )}

      <TeeSheetGrid
        dayId={day.id}
        dayTitle={day.title}
        clubName={clubName}
        dateLabel={formatClubDateWithHoliday(day.date)}
        sheetClosed={day.status === "CLOSED" || day.status === "CANCELLED"}
        sponsor={day.sponsor}
        formatLabel={formatOfPlay}
        notes={day.notes}
        entryFee={Math.round(decimalToNumber(day.entryFee))}
        paymentRequired={day.paymentRequired}
        showPlayingHandicaps={day.showPlayingHandicaps}
        teamPlayers={day.playerCount}
        handicapAllowance={decimalToNumber(day.handicapAllowance)}
        handicapAllowances={(day.handicapAllowances ?? []).map((n) =>
          decimalToNumber(n),
        )}
        showTeeColumn={day.format === "SHOTGUN"}
        slots={await (async () => {
          const bookedNames = day.slots.flatMap((slot) =>
            slot.places.map((p) => p.playerName),
          );
          const visitorFlags = await visitorFlagsForNames(bookedNames);
          const nonHandicappedFlags =
            await nonHandicappedFlagsForNames(bookedNames);
          return Promise.all(
            day.slots.map(async (slot) => ({
              ...slot,
              places: await Promise.all(
                slot.places.map(async (p) => {
                  const visitor = await visitorStateForPlace(p);
                  return {
                    id: p.id,
                    position: p.position,
                    playerName: p.playerName,
                    ownerId: p.booking.ownerId,
                    payCover: p.booking.payCover,
                    payMethod: p.booking.payMethod,
                    payFeeNote: p.booking.payFeeNote,
                    paidAt: p.booking.paidAt,
                    canRename: true,
                    canClear: true,
                    ...sheetHandicapFields(p),
                    isVisitor:
                      visitor.isVisitor ||
                      (visitorFlags.get(normalizePlayerNameKey(p.playerName)) ??
                        true),
                    canFlagVisitor: visitor.canFlagVisitor,
                    visitorFromOtherClub: visitor.visitorFromOtherClub,
                    nonHandicapped:
                      nonHandicappedFlags.get(
                        normalizePlayerNameKey(p.playerName),
                      ) ?? false,
                  };
                }),
              ),
            })),
          );
        })()}
        canBook={true}
        isAdmin={true}
        currentUserId={session.user.id}
        defaultPlayerName=""
        nameChoices={nameChoices}
        bookingFeeCatalog={bookingFeeCatalog}
        viewOnlyReason={null}
      />

      <section className="card-stack">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl text-emerald-950">
            Sheet audit trail
          </h2>
          <Link
            href="/admin/audit"
            className="text-sm text-emerald-800 underline"
          >
            Full audit log
          </Link>
        </div>
        {dayAudit.length === 0 ? (
          <p className="text-sm text-emerald-950/65">
            No recent audited changes for this sheet yet.
          </p>
        ) : (
          <ul className="grid gap-1 text-sm">
            {dayAudit.map((l) => {
              const meta = parseAuditMetadata(l.metadata);
              const players = formatAuditPlayerSummary(meta);
              return (
                <li
                  key={l.id}
                  className="rounded-md border border-emerald-900/10 bg-white/70 px-3 py-1.5"
                >
                  <span className="font-medium text-emerald-950">
                    {l.action}
                  </span>
                  {players ? (
                    <span className="text-emerald-950"> · {players}</span>
                  ) : null}
                  <span className="text-emerald-950/60">
                    {" "}
                    · {l.actor?.name ?? "system"} ·{" "}
                    {formatClubDateTime(l.createdAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
