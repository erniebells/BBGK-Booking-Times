import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClubSettings } from "@/lib/club";
import { formatClubDateInput } from "@/lib/slots";
import { EditPlayingDayForm } from "@/components/EditPlayingDayForm";
import { decimalToNumber } from "@/lib/playing-day-settings";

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

  const formatLabel = day.formatLabel || "IPS";
  const allowances = (day.handicapAllowances ?? []).map((n) =>
    decimalToNumber(n),
  );

  return (
    <EditPlayingDayForm
      dayId={day.id}
      title={day.title}
      date={formatClubDateInput(day.date, settings.timezone)}
      sponsor={day.sponsor ?? ""}
      formatLabel={formatLabel}
      notes={day.notes ?? ""}
      playerCount={day.playerCount}
      handicapAllowance={decimalToNumber(day.handicapAllowance)}
      handicapAllowances={
        allowances.length === 4 ? allowances : [100, 100, 100, 100]
      }
      paymentRequired={day.paymentRequired}
      showPlayingHandicaps={day.showPlayingHandicaps}
      entryFee={Math.round(decimalToNumber(day.entryFee))}
    />
  );
}
