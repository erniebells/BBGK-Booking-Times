import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatClubDate } from "@/lib/slots";
import { setPlayingDayStatus } from "@/actions/admin";
import { TeeSheetGrid } from "@/components/TeeSheetGrid";
import { RegenerateSlotsForm } from "@/components/RegenerateSlotsForm";
import { AdminDayActions } from "@/components/AdminDayActions";
import { autoClosePlayingDayIfPast } from "@/lib/playing-days";
import { getClubSettings, resolveClubDisplayName } from "@/lib/club";
import { buildTeeSheetJpegModel } from "@/lib/teesheet-jpeg";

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
        slots={day.slots}
        canBook={true}
        isAdmin={true}
        defaultPlayerName=""
        viewOnlyReason={null}
      />
    </div>
  );
}
