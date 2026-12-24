import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatClubDate, formatClubDateTime } from "@/lib/slots";
import { setPlayingDayStatus } from "@/actions/admin";
import { TeeSheetGrid } from "@/components/TeeSheetGrid";
import { RegenerateSlotsForm } from "@/components/RegenerateSlotsForm";
import { AdminDayActions } from "@/components/AdminDayActions";
import { autoClosePlayingDayIfPast } from "@/lib/playing-days";
import { getClubSettings, resolveClubDisplayName } from "@/lib/club";
import { buildTeeSheetJpegModel } from "@/lib/teesheet-jpeg";
import {
  auditMetadataMentionsDay,
  formatAuditPlayerSummary,
  parseAuditMetadata,
} from "@/lib/audit-format";
import {
  bookedPlayersWithoutHomeClub,
  NO_HOME_CLUB_HANDICAP_NOTE,
  NO_HOME_CLUB_SHEET_LABEL,
} from "@/lib/home-club";

export default async function AdminDayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");
  const { id } = await params;

  await autoClosePlayingDayIfPast(id);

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
              booking: { select: { ownerId: true } },
            },
          },
        },
      },
    },
  });
  if (!day) notFound();

  const bookedNames = day.slots.flatMap((slot) =>
    slot.places.map((p) => p.playerName),
  );
  const registeredPlayers = await prisma.user.findMany({
    where: { role: { not: "ADMIN" } },
    select: { name: true, homeClub: true },
  });
  const noHomeClubOnSheet = bookedPlayersWithoutHomeClub(
    bookedNames,
    registeredPlayers,
  );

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
        dateLabel={formatClubDate(day.date)}
        sponsor={day.sponsor}
        formatLabel={formatOfPlay}
        notes={day.notes}
        showTeeColumn={day.format === "SHOTGUN"}
        slots={day.slots.map((slot) => ({
          ...slot,
          places: slot.places.map((p) => ({
            id: p.id,
            position: p.position,
            playerName: p.playerName,
            ownerId: p.booking.ownerId,
          })),
        }))}
        canBook={true}
        isAdmin={true}
        currentUserId={session.user.id}
        defaultPlayerName=""
        viewOnlyReason={null}
      />

      {noHomeClubOnSheet.length > 0 ? (
        <section className="rounded-md bg-amber-50 px-3 py-3 text-sm text-amber-950">
          <p className="font-semibold">
            Visitors with no home club on this sheet
          </p>
          <p className="mt-1">{NO_HOME_CLUB_HANDICAP_NOTE}</p>
          <ul className="mt-2 list-disc pl-5">
            {noHomeClubOnSheet.map((row) => (
              <li key={row.playerName}>
                {row.playerName} · {NO_HOME_CLUB_SHEET_LABEL}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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
