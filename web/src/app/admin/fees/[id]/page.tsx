import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { formatClubDate } from "@/lib/slots";
import { formatRand } from "@/lib/entry-fee-math";
import {
  buildDayFeeView,
  ensureCompetitionDayForPlayingDay,
  syncCompetitionEntries,
} from "@/lib/entry-fee-day";
import { prisma } from "@/lib/prisma";
import { FeeActionForm } from "@/components/FeeActionForm";
import {
  applySuggestedPayoutsAction,
  closeCompetitionDayAction,
  recordPaymentAction,
  recordPayoutAction,
  reopenCompetitionDayAction,
  saveCashCountAction,
  saveDaySetupAction,
  saveEntryAction,
} from "@/actions/entry-fee";

export default async function AdminFeeDayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");
  const { id } = await params;

  let view = await buildDayFeeView(id);
  if (!view) {
    const playingDay = await prisma.playingDay.findUnique({ where: { id } });
    if (playingDay) {
      const created = await ensureCompetitionDayForPlayingDay(playingDay.id);
      if (created) redirect(`/admin/fees/${created.id}`);
    }
    notFound();
  }

  if (!view.locked && view.day.playingDayId) {
    await syncCompetitionEntries(view.day.id);
    view = (await buildDayFeeView(id)) ?? view;
  }

  const locked = view.locked;
  const cash = view.day.cashCount;

  return (
    <div className="card-stack">
      <Link href="/admin/fees" className="text-sm text-emerald-800 underline">
        Entry fee for the day
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-emerald-950">
            {view.day.title}
          </h1>
          <p className="text-sm text-emerald-950/70">
            {formatClubDate(view.day.date)} ·{" "}
            {locked ? "Closed and snapshotted" : "Open"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            className="btn btn-secondary"
            href={`/api/admin/fees/${view.day.id}/export?format=csv`}
          >
            Export CSV
          </a>
          <a
            className="btn btn-secondary"
            href={`/api/admin/fees/${view.day.id}/export?format=xlsx`}
          >
            Export XLSX
          </a>
        </div>
      </div>

      <FeeActionForm action={saveDaySetupAction} className="card-stack rounded-lg border border-emerald-900/10 bg-white/80 p-3">
        <h2 className="font-display text-xl">Day setup</h2>
        <input type="hidden" name="competitionDayId" value={view.day.id} />
        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            Competition fee (R)
            <input
              name="competitionFeeRand"
              defaultValue={view.day.competitionFeeRand}
              disabled={locked}
            />
          </label>
          <label>
            Meat contribution (R)
            <input
              name="meatContributionRand"
              defaultValue={view.day.meatContributionRand}
              disabled={locked}
            />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="meatDayEnabled"
              defaultChecked={view.day.meatDayEnabled}
              disabled={locked}
            />
            Meat day (vleisdag) deduction on
          </label>
        </div>
        {!locked ? (
          <button className="btn" type="submit">
            Save day setup
          </button>
        ) : null}
      </FeeActionForm>

      <section className="overflow-x-auto">
        <h2 className="font-display text-xl">Player fees</h2>
        <p className="text-sm text-emerald-950/70">
          Each row is linked to a booked place. Removing or moving a player
          does not shift fees onto someone else. SnapScan webhook payments
          prefill as paid.
        </p>
        <div className="mt-3 grid gap-3">
          {view.entries.map((entry) => (
            <FeeActionForm
              key={entry.id}
              action={saveEntryAction}
              className="grid gap-2 rounded-lg border border-emerald-900/10 bg-white/80 p-3 text-sm"
            >
              <input type="hidden" name="entryId" value={entry.id} />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong>
                  {entry.playerName}
                  {entry.archived ? " · removed from sheet" : ""}
                </strong>
                <span>
                  {entry.teeLabel}
                  {entry.position ? ` · P${entry.position}` : ""} · Fee{" "}
                  {formatRand(entry.feeRand)} · Paid {formatRand(entry.paidRand)}{" "}
                  · Outstanding {formatRand(entry.outstandingRand)}
                  {entry.methods ? ` · ${entry.methods}` : ""}
                  {entry.bookingPaidSnapscan ? " · SnapScan confirmed" : ""}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-4">
                <label>
                  Category
                  <select
                    name="categoryCode"
                    defaultValue={entry.categoryCode}
                    disabled={locked}
                  >
                    {view.catalog.categories.map((category) => (
                      <option key={category.code} value={category.code}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Status
                  <select name="status" defaultValue={entry.status} disabled={locked}>
                    <option value="PLAYING">Playing</option>
                    <option value="SPONSORED">Sponsored / free</option>
                    <option value="FREE">Free</option>
                    <option value="NO_SHOW">No-show</option>
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="inCompetition"
                    defaultChecked={entry.inCompetition}
                    disabled={locked}
                  />
                  Competition
                </label>
                <label>
                  Partner
                  <input
                    name="partnerName"
                    defaultValue={entry.partnerName ?? ""}
                    disabled={locked}
                  />
                </label>
                <label>
                  Override fee (R)
                  <input
                    name="overrideFeeRand"
                    defaultValue={entry.overrideFeeRand ?? ""}
                    disabled={locked}
                  />
                </label>
                <label>
                  Override reason
                  <input
                    name="overrideReason"
                    defaultValue={entry.overrideReason ?? ""}
                    disabled={locked}
                  />
                </label>
                <label>
                  H/cap
                  <input
                    name="handicap"
                    defaultValue={entry.handicap ?? ""}
                    disabled={locked}
                  />
                </label>
                <label>
                  Net points
                  <input
                    name="netPoints"
                    defaultValue={entry.netPoints ?? ""}
                    disabled={locked}
                  />
                </label>
                <label>
                  Gross
                  <input
                    name="grossStrokes"
                    defaultValue={entry.grossStrokes ?? ""}
                    disabled={locked}
                  />
                </label>
                <label>
                  Pair score
                  <input
                    name="pairScore"
                    defaultValue={entry.pairScore ?? ""}
                    disabled={locked}
                  />
                </label>
                <p>Score check: {entry.scoreCheck}</p>
                {entry.prepaidApplied ? <p>Prepaid R110 off</p> : null}
              </div>
              {!locked ? (
                <button className="btn btn-secondary" type="submit">
                  Save player
                </button>
              ) : null}
            </FeeActionForm>
          ))}
        </div>
      </section>

      {!locked ? (
        <FeeActionForm
          action={recordPaymentAction}
          className="card-stack rounded-lg border border-emerald-900/10 bg-white/80 p-3"
        >
          <h2 className="font-display text-xl">Record a payment</h2>
          <input type="hidden" name="competitionDayId" value={view.day.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              Method
              <select name="method" defaultValue="CASH">
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="SNAPSCAN">SnapScan</option>
                <option value="EFT">EFT</option>
              </select>
            </label>
            <label>
              Amount (R)
              <input name="amountRand" />
            </label>
            <label>
              Paid by
              <input name="payerName" />
            </label>
          </div>
          <label>
            Note
            <input name="note" />
          </label>
          <fieldset className="grid gap-1">
            <legend className="text-sm font-semibold">Players covered</legend>
            {view.entries
              .filter((entry) => entry.outstandingRand > 0)
              .map((entry) => (
                <label key={entry.id} className="flex items-center gap-2">
                  <input type="checkbox" name="entryId" value={entry.id} />
                  {entry.playerName} · outstanding {formatRand(entry.outstandingRand)}
                </label>
              ))}
          </fieldset>
          <button className="btn" type="submit">
            Save payment
          </button>
        </FeeActionForm>
      ) : null}

      <section className="card-stack">
        <h2 className="font-display text-xl">Prizes and rankings</h2>
        <p className="text-sm">
          Competition players {view.split.competitionPlayers} · Prize pool{" "}
          {formatRand(view.split.prizePoolRand)} · Meat prizes{" "}
          {formatRand(view.split.meatPrizePoolRand)} · Spog 2{" "}
          {formatRand(view.split.spog2Rand)} · Prizes {view.split.prizeCount}
        </p>
        {!locked ? (
          <form action={applySuggestedPayoutsAction}>
            <input type="hidden" name="competitionDayId" value={view.day.id} />
            <button className="btn btn-secondary" type="submit">
              Record prize, meat-prize and Spog 2 cash payouts
            </button>
          </form>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="font-semibold">Individual ranking</h3>
            <ol className="text-sm">
              {view.rankedIndividuals.map((player, index) => (
                <li key={player.id}>
                  {index + 1}. {player.playerName}
                  {player.partnerName ? ` + ${player.partnerName}` : ""} ·{" "}
                  {player.netPoints ?? "—"} pts · H/cap {player.handicap ?? "—"}
                  {player.prizeRand ? ` · ${formatRand(player.prizeRand)}` : ""}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="font-semibold">Pair ranking</h3>
            <ol className="text-sm">
              {view.rankedPairs.map((pair, index) => (
                <li key={pair.id}>
                  {index + 1}. {pair.playerNames} · {pair.score ?? "—"} · H/cap{" "}
                  {pair.handicap ?? "—"}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {!locked ? (
        <FeeActionForm
          action={recordPayoutAction}
          className="card-stack rounded-lg border border-emerald-900/10 bg-white/80 p-3"
        >
          <h2 className="font-display text-xl">Cash payout or refund</h2>
          <input type="hidden" name="competitionDayId" value={view.day.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              Type
              <select name="kind" defaultValue="OTHER">
                <option value="PRIZE">Prize</option>
                <option value="MEAT_PRIZE">Meat prize</option>
                <option value="SPOG2">Spog 2</option>
                <option value="PETROL">Petrol</option>
                <option value="REFUND">Refund (cash expense)</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label>
              Amount (R)
              <input name="amountRand" />
            </label>
            <label>
              Description
              <input name="description" />
            </label>
          </div>
          <button className="btn" type="submit">
            Record cash payout
          </button>
        </FeeActionForm>
      ) : null}

      <section>
        <h2 className="font-display text-xl">Payouts</h2>
        <ul className="text-sm">
          {view.day.payouts.map((payout) => (
            <li key={payout.id}>
              {payout.kind} · {payout.description} · {formatRand(payout.amountRand)} · cash
            </li>
          ))}
        </ul>
      </section>

      <section className="card-stack rounded-lg border border-emerald-900/10 bg-white/80 p-3">
        <h2 className="font-display text-xl">Cash-up</h2>
        <dl className="grid gap-1 text-sm sm:grid-cols-2">
          <div>Fees charged: {formatRand(view.cashUp.feesChargedRand)}</div>
          <div>Received: {formatRand(view.cashUp.receivedRand)}</div>
          <div>Outstanding: {formatRand(view.cashUp.outstandingRand)}</div>
          <div>Cash received: {formatRand(view.cashUp.cashReceivedRand)}</div>
          <div>Card: {formatRand(view.cashUp.cardReceivedRand)}</div>
          <div>SnapScan: {formatRand(view.cashUp.snapscanReceivedRand)}</div>
          <div>EFT: {formatRand(view.cashUp.eftReceivedRand)}</div>
          <div>Payouts: {formatRand(view.cashUp.payoutsRand)}</div>
          <div>Refunds: {formatRand(view.cashUp.refundsRand)}</div>
          <div>
            Meat deduction: {formatRand(view.cashUp.meatDeductionRand)}
            {view.day.meatDayEnabled
              ? ` (${view.payingCompetitionPlayers} × ${formatRand(view.day.meatContributionRand)})`
              : " (off)"}
          </div>
          <div>Expected cash: {formatRand(view.cashUp.expectedCashRand)}</div>
          <div>Counted cash: {formatRand(view.cashUp.countedCashRand)}</div>
          <div>Difference: {formatRand(view.cashUp.differenceRand)}</div>
        </dl>

        <FeeActionForm action={saveCashCountAction} className="grid gap-2 sm:grid-cols-3">
          <input type="hidden" name="competitionDayId" value={view.day.id} />
          {(
            [
              ["r200", "R200", cash?.r200 ?? 0],
              ["r100", "R100", cash?.r100 ?? 0],
              ["r50", "R50", cash?.r50 ?? 0],
              ["r20", "R20", cash?.r20 ?? 0],
              ["r10", "R10", cash?.r10 ?? 0],
              ["coinsRand", "Coins (R)", cash?.coinsRand ?? 0],
            ] as const
          ).map(([name, label, value]) => (
            <label key={name}>
              {label}
              <input name={name} defaultValue={value} disabled={locked} />
            </label>
          ))}
          {!locked ? (
            <button className="btn btn-secondary" type="submit">
              Save cash count
            </button>
          ) : null}
        </FeeActionForm>

        {!locked ? (
          <form action={closeCompetitionDayAction}>
            <input type="hidden" name="competitionDayId" value={view.day.id} />
            <button className="btn" type="submit">
              Close and lock day
            </button>
          </form>
        ) : (
          <form action={reopenCompetitionDayAction}>
            <input type="hidden" name="competitionDayId" value={view.day.id} />
            <button className="btn btn-secondary" type="submit">
              Reopen day
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
