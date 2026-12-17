import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { canBookSession } from "@/lib/auth";
import { safeAuth } from "@/lib/safe-auth";
import { prisma } from "@/lib/prisma";
import { canBook } from "@/lib/booking";
import { formatClubDate } from "@/lib/slots";
import { TeeSheetGrid } from "@/components/TeeSheetGrid";
import {
  autoClosePlayingDayIfPast,
  isPlayingDayPast,
} from "@/lib/playing-days";
import { getClubSettings, resolveClubDisplayName } from "@/lib/club";
import { parsePrepaidMemberNames, ratesForDayType } from "@/lib/fees";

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

  const settings = await getClubSettings();
  const clubName = resolveClubDisplayName(settings.clubName);
  const feeRates = ratesForDayType(
    day.type,
    parsePrepaidMemberNames(settings.prepaidMemberNames),
  );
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

  const slots = day.slots.map((slot) => ({
    ...slot,
    places: slot.places.map((p) => ({
      id: p.id,
      position: p.position,
      playerName: p.playerName,
      ownerId: p.booking.ownerId,
    })),
  }));

  return (
    <div className="card-stack">
      <Link href="/days" className="text-sm text-emerald-800 underline">
        All dates
      </Link>
      <TeeSheetGrid
        dayId={day.id}
        dayTitle={day.title}
        clubName={clubName}
        dateLabel={formatClubDate(day.date)}
        sponsor={day.sponsor}
        formatLabel={formatOfPlay}
        notes={day.notes}
        feeRates={feeRates}
        showTeeColumn={showTee}
        slots={slots}
        canBook={allowBook || isAdmin}
        isAdmin={isAdmin}
        currentUserId={session.user.id}
        defaultPlayerName=""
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
