import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { formatRand } from "@/lib/entry-fee-math";
import { monthlySummary, monthInputValue } from "@/lib/entry-fee-day";
import { prisma } from "@/lib/prisma";
import { buildDayFeeView } from "@/lib/entry-fee-day";

export default async function AdminFeeReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");
  const latestDay = await prisma.competitionDay.findFirst({
    orderBy: { date: "desc" },
    select: { date: true },
  });
  const { month = latestDay
    ? monthInputValue(latestDay.date)
    : monthInputValue() } = await searchParams;
  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const monthNum = Number(monthStr);
  const summary =
    Number.isInteger(year) && Number.isInteger(monthNum)
      ? await monthlySummary(year, monthNum)
      : { rows: [], totals: null };

  const openDays = await prisma.competitionDay.findMany({
    where: { lockStatus: "OPEN" },
    orderBy: { date: "desc" },
  });
  const unpaidBlocks = [];
  for (const day of openDays) {
    const view = await buildDayFeeView(day.id);
    if (view && view.unpaid.length > 0) {
      unpaidBlocks.push({ day, unpaid: view.unpaid, cashUp: view.cashUp });
    }
  }

  return (
    <div className="card-stack fee-laptop">
      <Link href="/admin/fees" className="text-sm text-emerald-800 underline">
        Entry fee for the day
      </Link>
      <h1 className="font-display text-3xl text-emerald-950">Fee reports</h1>

      <form className="flex flex-wrap items-end gap-2">
        <label>
          Month
          <input type="month" name="month" defaultValue={month} />
        </label>
        <button className="btn btn-secondary" type="submit">
          Show summary
        </button>
        <a
          className="btn btn-secondary"
          href={`/api/admin/fees/reports/export?month=${month}&format=csv`}
        >
          Export CSV
        </a>
        <a
          className="btn btn-secondary"
          href={`/api/admin/fees/reports/export?month=${month}&format=xlsx`}
        >
          Export XLSX
        </a>
      </form>

      <section className="overflow-x-auto">
        <h2 className="font-display text-xl">Monthly summary</h2>
        <table className="fee-table mt-2 w-full text-left text-sm">
          <thead>
            <tr>
              <th>Sheet</th>
              <th>Date</th>
              <th>Fees</th>
              <th>Prizes</th>
              <th>Expenses</th>
              <th>Cash</th>
              <th>Vleispryse</th>
              <th>Vleisdag (book)</th>
              <th>FNB Kaart</th>
              <th>SnapScan</th>
              <th>Rounds</th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <Link href={`/admin/fees/${row.id}`} className="underline">
                    {row.title}
                  </Link>
                </td>
                <td>{row.dateLabel}</td>
                <td>{formatRand(row.feesRand)}</td>
                <td>{formatRand(row.prizesRand)}</td>
                <td>{formatRand(row.expensesRand)}</td>
                <td>{formatRand(row.cashRand)}</td>
                <td>{formatRand(row.meatPrizeRand)}</td>
                <td>{formatRand(row.meatBookkeepingRand)}</td>
                <td>{formatRand(row.cardRand)}</td>
                <td>{formatRand(row.snapscanRand)}</td>
                <td>{row.rounds}</td>
              </tr>
            ))}
            {summary.totals ? (
              <tr>
                <td />
                <td>Totaal</td>
                <td>{formatRand(summary.totals.feesRand)}</td>
                <td>{formatRand(summary.totals.prizesRand)}</td>
                <td>{formatRand(summary.totals.expensesRand)}</td>
                <td>{formatRand(summary.totals.cashRand)}</td>
                <td>{formatRand(summary.totals.meatPrizeRand)}</td>
                <td>{formatRand(summary.totals.meatBookkeepingRand)}</td>
                <td>{formatRand(summary.totals.cardRand)}</td>
                <td>{formatRand(summary.totals.snapscanRand)}</td>
                <td>{summary.totals.rounds}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      <section className="card-stack">
        <h2 className="font-display text-xl">Unpaid players</h2>
        {unpaidBlocks.length === 0 ? (
          <p className="text-sm text-emerald-950/70">No unpaid fees on open days.</p>
        ) : (
          unpaidBlocks.map((block) => (
            <div key={block.day.id} className="rounded-lg border border-emerald-900/10 bg-white/80 p-3">
              <Link href={`/admin/fees/${block.day.id}`} className="font-medium underline">
                {block.day.title}
              </Link>
              <p className="text-sm text-emerald-950/70">
                Outstanding {formatRand(block.cashUp.outstandingRand)}
              </p>
              <ul className="mt-1 text-sm">
                {block.unpaid.map((row) => (
                  <li key={row.playerName}>
                    {row.playerName}: {formatRand(row.outstandingRand)}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
