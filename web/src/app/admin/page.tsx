import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatClubDateTime } from "@/lib/slots";
import { formatClubDateWithHoliday } from "@/lib/club-date-label";
import { AdminDayActions } from "@/components/AdminDayActions";
import { autoClosePastPlayingDays } from "@/lib/playing-days";
import {
  formatAuditPlayerSummary,
  parseAuditMetadata,
} from "@/lib/audit-format";

export default async function AdminHomePage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");

  // Keep statuses fresh when admin opens the list (past → CLOSED).
  await autoClosePastPlayingDays();

  const [days, recentAudit] = await Promise.all([
    prisma.playingDay.findMany({ orderBy: { date: "desc" }, take: 20 }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { actor: { select: { name: true, email: true } } },
    }),
  ]);

  return (
    <div className="card-stack">
      <h1 className="font-display text-3xl text-emerald-950">Club admin</h1>
      <nav className="flex flex-wrap gap-3 text-sm">
        <Link href="/admin/days/new" className="btn">
          New tee sheet
        </Link>
        <Link href="/admin/accounts" className="btn btn-secondary">
          Accounts / reset players
        </Link>
        <Link href="/admin/audit" className="btn btn-secondary">
          Audit log
        </Link>
        <Link href="/admin/handicaps" className="btn btn-secondary">
          Handicaps
        </Link>
        <Link href="/admin/fees" className="btn btn-secondary">
          Entry fee for the day
        </Link>
      </nav>

      <section className="card-stack">
        <h2 className="font-display text-xl">Playing days</h2>
        {days.length === 0 ? (
          <p className="text-sm text-emerald-950/70">No days yet.</p>
        ) : (
          <ul className="grid gap-2">
            {days.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-2 text-sm"
              >
                <Link
                  href={`/admin/days/${d.id}`}
                  className="min-w-0 flex-1 hover:text-emerald-800"
                >
                  {formatClubDateWithHoliday(d.date)} · {d.title} ·{" "}
                  {d.formatLabel ||
                    (d.format === "SHOTGUN" ? "Shotgun" : "Tee Times")}
                  {d.sponsor ? ` · ${d.sponsor}` : ""}
                  <span className="ml-2 text-emerald-900/55">{d.status}</span>
                </Link>
                <AdminDayActions dayId={d.id} status={d.status} compact />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card-stack">
        <h2 className="font-display text-xl">Recent activity</h2>
        <ul className="grid gap-1 text-sm text-emerald-950/70">
          {recentAudit.map((a) => {
            const players = formatAuditPlayerSummary(
              parseAuditMetadata(a.metadata),
            );
            return (
              <li key={a.id}>
                {a.action}
                {players ? ` · ${players}` : ""} · {a.actor?.name ?? "system"} ·{" "}
                {formatClubDateTime(a.createdAt)}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
