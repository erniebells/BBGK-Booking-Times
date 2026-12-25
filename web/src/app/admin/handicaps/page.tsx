import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { formatClubDateTime } from "@/lib/slots";
import { AdminHandicapSync } from "@/components/AdminHandicapSync";
import { AdminUncertainHandicapRow } from "@/components/AdminUncertainHandicapRow";
import { getClubSettings } from "@/lib/club";
import { listUncertainHandicapBookings } from "@/lib/handicap-certainty";

export default async function AdminHandicapsPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");

  const [settings, uncertainHandicaps] = await Promise.all([
    getClubSettings(),
    listUncertainHandicapBookings(),
  ]);

  return (
    <div className="card-stack">
      <Link href="/admin" className="text-sm text-emerald-800 underline">
        Admin home
      </Link>
      <h1 className="font-display text-3xl text-emerald-950">Handicaps</h1>

      <AdminHandicapSync
        lastSyncLabel={
          settings.handicapLastSyncAt
            ? formatClubDateTime(settings.handicapLastSyncAt)
            : null
        }
      />

      <section className="card-stack">
        <h2 className="font-display text-xl">
          Handicaps to check
          {uncertainHandicaps.length > 0
            ? ` (${uncertainHandicaps.length})`
            : ""}
        </h2>
        <p className="text-sm text-emerald-950/70">
          Open tee sheets where a booked name did not match one player with a
          handicap index, or the index is still empty. Correct the name or fill
          in the handicap index.
        </p>
        {uncertainHandicaps.length === 0 ? (
          <p className="text-sm text-emerald-950/70">
            Every booked player on open sheets has a certain handicap index.
          </p>
        ) : (
          <ul className="grid gap-3">
            {uncertainHandicaps.map((row) => (
              <AdminUncertainHandicapRow key={row.placeId} {...row} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
