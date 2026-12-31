import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { formatClubDateWithHoliday } from "@/lib/club-date-label";
import { listNormalSaturdayDays } from "@/lib/entry-fee-day";
import { openCompetitionDayAction } from "@/actions/entry-fee";

export default async function AdminFeesHomePage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");

  const days = await listNormalSaturdayDays();

  return (
    <div className="card-stack">
      <Link href="/admin" className="text-sm text-emerald-800 underline">
        Admin home
      </Link>
      <h1 className="font-display text-3xl text-emerald-950">
        Entry fee for the day
      </h1>
      <p className="text-sm text-emerald-950/70">
        Normal Saturday competition days only. Sponsored days and Wednesdays
        can be added later. Fees stay attached to each booked place.
      </p>
      <nav className="flex flex-wrap gap-3 text-sm">
        <Link href="/admin/fees/settings" className="btn btn-secondary">
          Fee settings
        </Link>
        <Link href="/admin/fees/reports" className="btn btn-secondary">
          Reports and monthly summary
        </Link>
      </nav>

      <section className="card-stack">
        <h2 className="font-display text-xl">Saturday tee sheets</h2>
        {days.length === 0 ? (
          <p className="text-sm text-emerald-950/70">
            No normal Saturday tee sheets yet.
          </p>
        ) : (
          <ul className="grid gap-2">
            {days.map((day) => (
              <li
                key={day.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  {formatClubDateWithHoliday(day.date)} · {day.title}
                  <span className="ml-2 text-emerald-900/55">{day.status}</span>
                  {day.competitionDay ? (
                    <span className="ml-2 text-emerald-900/55">
                      {day.competitionDay.lockStatus === "CLOSED"
                        ? "Fees closed"
                        : "Fees open"}
                    </span>
                  ) : null}
                </div>
                {day.competitionDay ? (
                  <Link
                    href={`/admin/fees/${day.competitionDay.id}`}
                    className="btn btn-secondary"
                  >
                    Open fees
                  </Link>
                ) : (
                  <form action={openCompetitionDayAction}>
                    <input type="hidden" name="playingDayId" value={day.id} />
                    <button className="btn" type="submit">
                      Start fee sheet
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
