import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClubSettings } from "@/lib/club";
import { formatClubDateInput } from "@/lib/slots";
import { EditPlayingDayForm } from "@/components/EditPlayingDayForm";

export default async function EditPlayingDayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");
  const { id } = await params;

  const [day, settings] = await Promise.all([
    prisma.playingDay.findUnique({ where: { id } }),
    getClubSettings(),
  ]);
  if (!day) notFound();

  const formatLabel =
    day.formatLabel ||
    (day.format === "SHOTGUN" ? "Shotgun" : "Tee Times");

  return (
    <EditPlayingDayForm
      dayId={day.id}
      title={day.title}
      date={formatClubDateInput(day.date, settings.timezone)}
      type={day.type}
      sponsor={day.sponsor ?? ""}
      formatLabel={formatLabel}
      notes={day.notes ?? ""}
      prepaidMemberNames={settings.prepaidMemberNames}
    />
  );
}
