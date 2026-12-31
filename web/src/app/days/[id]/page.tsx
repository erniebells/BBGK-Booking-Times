import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { canBookSession } from "@/lib/auth";
import { safeAuth } from "@/lib/safe-auth";
import { prisma } from "@/lib/prisma";
import { canBook, memberMayChangeUntilCutoff } from "@/lib/booking";
import { memberMayRenamePlace } from "@/lib/place-rename";
import { memberMayClearPlace } from "@/lib/place-clear";
import { formatClubDateWithHoliday } from "@/lib/club-date-label";
import { TeeSheetGrid } from "@/components/TeeSheetGrid";
import {
  autoClosePlayingDayIfPast,
  isPlayingDayPast,
} from "@/lib/playing-days";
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

export default async function DayDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await safeAuth();
  if (!session?.user) redirect("/login");
  const { id } = await params;

  // Auto-close if the club calendar date has passed (DRAFT/PUBLISHED → CLOSED).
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

  const settings = await getClubSettings();
  const clubName = resolveClubDisplayName(settings.clubName);
  const past = isPlayingDayPast(day.date, new Date(), settings.timezone);

  // Member (and /days) path: only published today/future. Past/closed stay on Admin.
  if (day.status !== "PUBLISHED" || past) notFound();

  const eligibility = canBook({
    id: session.user.id,
    role: session.user.role,
    status: session.user.status,
    emailVerifiedAt: session.user.emailVerifiedAt,
    profileComplete: session.user.profileComplete,
    provisional: session.user.provisional,
  });
  const isAdmin = session.user.role === "ADMIN";
  const allowBook =
    canBookSession(session.user) && eligibility.ok;
  const showTee = day.format === "SHOTGUN";
  const formatOfPlay =
    day.formatLabel ||
    (day.format === "SHOTGUN" ? "Shotgun" : "Tee Times");

  const bookedNames = day.slots.flatMap((slot) =>
    slot.places.map((p) => p.playerName),
  );
  const visitorFlags = await visitorFlagsForNames(bookedNames);
  const nonHandicappedFlags = await nonHandicappedFlagsForNames(bookedNames);
  const nameChoices = await loadTeeSheetNameChoices();
  const bookingFeeCatalog = await loadBookingFeeCatalog();
  const memberChangesOpen = memberMayChangeUntilCutoff(
    day.date,
    new Date(),
    settings.timezone,
  );
  const [actor, members] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, bookingName: true },
    }),
    prisma.user.findMany({
      where: { role: { not: "ADMIN" }, status: "ACTIVE" },
      select: { id: true, name: true, bookingName: true },
    }),
  ]);
  const slots = await Promise.all(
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
            canRename:
              !!actor &&
              memberMayRenamePlace({
                asAdmin: isAdmin,
                memberChangesOpen,
                actor,
                ownerId: p.booking.ownerId,
                placePlayerName: p.playerName,
                placePlayerUserId: p.playerUserId,
                members,
              }),
            canClear:
              !!actor &&
              memberMayClearPlace({
                asAdmin: isAdmin,
                memberChangesOpen,
                dayStatus: day.status,
                actor,
                ownerId: p.booking.ownerId,
                placePlayerName: p.playerName,
                placePlayerUserId: p.playerUserId,
                members,
              }),
            ...sheetHandicapFields(p),
            isVisitor:
              visitor.isVisitor ||
              (visitorFlags.get(normalizePlayerNameKey(p.playerName)) ?? true),
            canFlagVisitor: visitor.canFlagVisitor,
            visitorFromOtherClub: visitor.visitorFromOtherClub,
            nonHandicapped:
              nonHandicappedFlags.get(normalizePlayerNameKey(p.playerName)) ??
              false,
          };
        }),
      ),
    })),
  );

  return (
    <div className="card-stack">
      <Link href="/days" className="text-sm text-emerald-800 underline">
        All dates
      </Link>
      <TeeSheetGrid
        dayId={day.id}
        dayTitle={day.title}
        clubName={clubName}
        dateLabel={formatClubDateWithHoliday(day.date)}
        sheetClosed={false}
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
        showTeeColumn={showTee}
        slots={slots}
        canBook={allowBook || isAdmin}
        isAdmin={isAdmin}
        currentUserId={session.user.id}
        defaultPlayerName=""
        nameChoices={nameChoices}
        memberChangesOpen={memberChangesOpen}
        bookingFeeCatalog={bookingFeeCatalog}
        viewOnlyReason={
          allowBook || isAdmin
            ? null
            : eligibility.ok
              ? "This sheet is read-only."
              : eligibility.reason
        }
      />
    </div>
  );
}
