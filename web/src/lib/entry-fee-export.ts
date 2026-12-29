import { csvEscape, rowsToCsv } from "./teesheet-csv";
import { formatClubDate, formatClubDateInput } from "./slots";
import { formatRand } from "./entry-fee-math";
import { buildDayFeeView, monthlySummary } from "./entry-fee-day";
import { buildXlsx } from "./xlsx";

function dayFeeRows(view: NonNullable<Awaited<ReturnType<typeof buildDayFeeView>>>) {
  const rows: Array<Array<string | number>> = [
    ["Entry fee for the day", formatClubDate(view.day.date)],
    ["Sheet", view.day.title],
    ["Competition fee", view.day.competitionFeeRand],
    ["Meat day", view.day.meatDayEnabled ? "ON" : "OFF"],
    ["Meat contribution", view.day.meatContributionRand],
    [],
    [
      "Nr",
      "Category",
      "Competition",
      "Fee",
      "Paid",
      "Outstanding",
      "Method",
      "Player",
      "Partner",
      "H/cap",
      "Net",
      "Gross",
      "Check",
      "Status",
    ],
  ];
  view.entries.forEach((entry, index) => {
    rows.push([
      index + 1,
      entry.categoryLabel,
      entry.inCompetition ? "Yes" : "No",
      entry.feeRand,
      entry.paidRand,
      entry.outstandingRand,
      entry.methods,
      entry.playerName,
      entry.partnerName ?? "",
      entry.handicap ?? "",
      entry.netPoints ?? "",
      entry.grossStrokes ?? "",
      entry.scoreCheck,
      entry.status,
    ]);
  });
  rows.push([]);
  rows.push(["Competition players", view.split.competitionPlayers]);
  rows.push(["Prize pool", view.split.prizePoolRand]);
  rows.push(["Spog 2", view.split.spog2Rand]);
  rows.push(["Meat prizes", view.split.meatPrizePoolRand]);
  rows.push(["Prize count", view.split.prizeCount]);
  rows.push([]);
  rows.push(["Financial summary"]);
  rows.push(["Fees charged", view.cashUp.feesChargedRand]);
  rows.push(["Cash received", view.cashUp.cashReceivedRand]);
  rows.push(["Card received", view.cashUp.cardReceivedRand]);
  rows.push(["SnapScan received", view.cashUp.snapscanReceivedRand]);
  rows.push(["EFT received", view.cashUp.eftReceivedRand]);
  rows.push(["Outstanding", view.cashUp.outstandingRand]);
  rows.push(["Payouts", view.cashUp.payoutsRand]);
  rows.push(["Refunds", view.cashUp.refundsRand]);
  rows.push([
    "Meat day to book (vleisdag, bookkeeping only)",
    view.meatBookkeepingRand,
  ]);
  rows.push(["Expected cash", view.cashUp.expectedCashRand]);
  rows.push(["Counted cash", view.cashUp.countedCashRand]);
  rows.push(["Difference", view.cashUp.differenceRand]);
  rows.push([]);
  rows.push(["Payouts"]);
  for (const payout of view.day.payouts) {
    rows.push([payout.kind, payout.description, payout.amountRand]);
  }
  rows.push([]);
  rows.push(["Ranked players"]);
  view.rankedIndividuals.forEach((player, index) => {
    rows.push([
      index + 1,
      player.playerName,
      player.partnerName ?? "",
      player.handicap ?? "",
      player.netPoints ?? "",
      player.prizeRand,
    ]);
  });
  return rows;
}

export async function buildDayFeeCsv(competitionDayId: string) {
  const view = await buildDayFeeView(competitionDayId);
  if (!view) return null;
  const rows = dayFeeRows(view);
  const csv =
    "\uFEFF" +
    rows.map((row) => row.map((cell) => csvEscape(cell)).join(",")).join("\r\n") +
    "\r\n";
  return {
    filename: `entry-fees-${formatClubDateInput(view.day.date)}.csv`,
    csv,
  };
}

export async function buildDayFeeXlsx(competitionDayId: string) {
  const view = await buildDayFeeView(competitionDayId);
  if (!view) return null;
  return {
    filename: `entry-fees-${formatClubDateInput(view.day.date)}.xlsx`,
    buffer: buildXlsx([{ name: "Saterdag", rows: dayFeeRows(view) }]),
  };
}

export async function buildMonthlySummaryCsv(year: number, month: number) {
  const summary = await monthlySummary(year, month);
  const header = [
    "Sheet Name",
    "Datum",
    "Totale Baanfooi",
    "Pryse",
    "Uitgawes",
    "Kontant (kluis)",
    "Vleispryse",
    "Vleisdag (book)",
    "FNB Kaart",
    "SnapScan",
    "Rontes",
  ];
  const rows = summary.rows.map((row) => [
    row.title,
    formatClubDateInput(row.date),
    formatRand(row.feesRand),
    formatRand(row.prizesRand),
    formatRand(row.expensesRand),
    formatRand(row.cashRand),
    formatRand(row.meatPrizeRand),
    formatRand(row.meatBookkeepingRand),
    formatRand(row.cardRand),
    formatRand(row.snapscanRand),
    String(row.rounds),
  ]);
  rows.push([
    "",
    "Totaal",
    formatRand(summary.totals.feesRand),
    formatRand(summary.totals.prizesRand),
    formatRand(summary.totals.expensesRand),
    formatRand(summary.totals.cashRand),
    formatRand(summary.totals.meatPrizeRand),
    formatRand(summary.totals.meatBookkeepingRand),
    formatRand(summary.totals.cardRand),
    formatRand(summary.totals.snapscanRand),
    String(summary.totals.rounds),
  ]);
  return {
    filename: `opsomming-${year}-${String(month).padStart(2, "0")}.csv`,
    csv: rowsToCsv(header, rows),
    summary,
  };
}

export async function buildMonthlySummaryXlsx(year: number, month: number) {
  const built = await buildMonthlySummaryCsv(year, month);
  const rows: Array<Array<string | number>> = [
    ["Opsomming van maand", `${year}-${String(month).padStart(2, "0")}`],
    [
      "Sheet Name",
      "Datum",
      "Totale Baanfooi",
      "Pryse",
      "Uitgawes",
      "Kontant (kluis)",
      "Vleispryse",
      "Vleisdag (book)",
      "FNB Kaart",
      "SnapScan",
      "Rontes",
    ],
    ...built.summary.rows.map((row) => [
      row.title,
      formatClubDateInput(row.date),
      row.feesRand,
      row.prizesRand,
      row.expensesRand,
      row.cashRand,
      row.meatPrizeRand,
      row.meatBookkeepingRand,
      row.cardRand,
      row.snapscanRand,
      row.rounds,
    ]),
    [
      "",
      "Totaal",
      built.summary.totals.feesRand,
      built.summary.totals.prizesRand,
      built.summary.totals.expensesRand,
      built.summary.totals.cashRand,
      built.summary.totals.meatPrizeRand,
      built.summary.totals.meatBookkeepingRand,
      built.summary.totals.cardRand,
      built.summary.totals.snapscanRand,
      built.summary.totals.rounds,
    ],
  ];
  return {
    filename: `opsomming-${year}-${String(month).padStart(2, "0")}.xlsx`,
    buffer: buildXlsx([{ name: "Opsomming", rows }]),
  };
}
