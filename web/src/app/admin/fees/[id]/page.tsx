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
    <div className="card-stack fee-laptop">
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

      <FeeActionForm
        action={saveDaySetupAction}
        className="fee-toolbar rounded-lg border border-emerald-900/10 bg-white/80 p-3"
      >
        <h2 className="font-display text-xl">Day setup</h2>
        <input type="hidden" name="competitionDayId" value={view.day.id} />
        <label>
          Competition fee (R)
          <input
            name="competitionFeeRand"
            defaultValue={view.day.competitionFeeRand}
            disabled={locked}
          />
        </label>
        <label>
          Meat fee per player (R)
          <input
            name="meatContributionRand"
            defaultValue={view.day.meatContributionRand}
            disabled={locked}
          />
        </label>
        <label className="fee-check">
          <input
            type="checkbox"
            name="meatDayEnabled"
            defaultChecked={view.day.meatDayEnabled}
            disabled={locked}
          />
          Meat day (vleisdag) bookkeeping on
        </label>
        {!locked ? (
          <button className="btn" type="submit">
            Save day setup
          </button>
        ) : null}
      </FeeActionForm>

      <section>
        <h2 className="font-display text-xl">Player fees</h2>
        <p className="text-sm text-emerald-950/70">
          One row per booked place. Tab across the row, then Enter or Save.
          Unmatched visitors default to Gas van Lid.
        </p>
        {view.entries.map((entry) => (
          <FeeActionForm
            key={`form-${entry.id}`}
            id={`entry-${entry.id}`}
            action={saveEntryAction}
            className="fee-row-form"
          >
            <input type="hidden" name="entryId" value={entry.id} />
          </FeeActionForm>
        ))}
        <div className="fee-sheet-wrap">
          <table className="fee-table fee-sheet">
            <thead>
              <tr>
                <th>Tee</th>
                <th>P</th>
                <th>Player</th>
                <th>Category</th>
                <th>Comp</th>
                <th>Status</th>
                <th>Fee</th>
                <th>Paid</th>
                <th>Due</th>
                <th>Method</th>
                <th>Override</th>
                <th>Reason</th>
                <th>Partner</th>
                <th>HC</th>
                <th>Net</th>
                <th>Gross</th>
                <th>Pair</th>
                <th>Check</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {view.entries.map((entry) => {
                const formId = `entry-${entry.id}`;
                return (
                  <tr key={entry.id}>
                    <td>{entry.teeLabel}</td>
                    <td>{entry.position ?? ""}</td>
                    <td>
                      {entry.playerName}
                      {entry.archived ? " · left sheet" : ""}
                      {entry.prepaidApplied ? " · prepaid" : ""}
                      {entry.bookingPaidSnapscan ? " · SnapScan" : ""}
                    </td>
                    <td>
                      <select
                        form={formId}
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
                    </td>
                    <td>
                      <input
                        form={formId}
                        type="checkbox"
                        name="inCompetition"
                        defaultChecked={entry.inCompetition}
                        disabled={locked}
                      />
                    </td>
                    <td>
                      <select
                        form={formId}
                        name="status"
                        defaultValue={entry.status}
                        disabled={locked}
                      >
                        <option value="PLAYING">Playing</option>
                        <option value="SPONSORED">Sponsored</option>
                        <option value="FREE">Free</option>
                        <option value="NO_SHOW">No-show</option>
                      </select>
                    </td>
                    <td>{formatRand(entry.feeRand)}</td>
                    <td>{formatRand(entry.paidRand)}</td>
                    <td>{formatRand(entry.outstandingRand)}</td>
                    <td>{entry.methods || "—"}</td>
                    <td>
                      <input
                        form={formId}
                        name="overrideFeeRand"
                        defaultValue={entry.overrideFeeRand ?? ""}
                        disabled={locked}
                        inputMode="numeric"
                      />
                    </td>
                    <td>
                      <input
                        form={formId}
                        name="overrideReason"
                        defaultValue={entry.overrideReason ?? ""}
                        disabled={locked}
                      />
                    </td>
                    <td>
                      <input
                        form={formId}
                        name="partnerName"
                        defaultValue={entry.partnerName ?? ""}
                        disabled={locked}
                      />
                    </td>
                    <td>
                      <input
                        form={formId}
                        name="handicap"
                        defaultValue={entry.handicap ?? ""}
                        disabled={locked}
                        inputMode="numeric"
                      />
                    </td>
                    <td>
                      <input
                        form={formId}
                        name="netPoints"
                        defaultValue={entry.netPoints ?? ""}
                        disabled={locked}
                        inputMode="numeric"
                      />
                    </td>
                    <td>
                      <input
                        form={formId}
                        name="grossStrokes"
                        defaultValue={entry.grossStrokes ?? ""}
                        disabled={locked}
                        inputMode="numeric"
                      />
                    </td>
                    <td>
                      <input
                        form={formId}
                        name="pairScore"
                        defaultValue={entry.pairScore ?? ""}
                        disabled={locked}
                        inputMode="numeric"
                      />
                    </td>
                    <td>{entry.scoreCheck}</td>
                    <td>
                      {!locked ? (
                        <button
                          form={formId}
                          className="btn btn-secondary fee-save"
                          type="submit"
                        >
                          Save
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {!locked ? (
        <FeeActionForm
          action={recordPaymentAction}
          className="fee-toolbar rounded-lg border border-emerald-900/10 bg-white/80 p-3"
        >
          <h2 className="font-display text-xl">Record a payment</h2>
          <input type="hidden" name="competitionDayId" value={view.day.id} />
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
            <input name="amountRand" inputMode="numeric" />
          </label>
          <label>
            Paid by
            <input name="payerName" />
          </label>
          <label>
            Note
            <input name="note" />
          </label>
          <fieldset className="fee-pay-players">
            <legend>Players covered</legend>
            {view.entries
              .filter((entry) => entry.outstandingRand > 0)
              .map((entry) => (
                <label key={entry.id} className="fee-check">
                  <input type="checkbox" name="entryId" value={entry.id} />
                  {entry.playerName} · {formatRand(entry.outstandingRand)}
                </label>
              ))}
          </fieldset>
          <button className="btn" type="submit">
            Save payment
          </button>
        </FeeActionForm>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-xl">Prizes and rankings</h2>
          <p className="text-sm">
            Competition players {view.split.competitionPlayers} · Prize pool{" "}
            {formatRand(view.split.prizePoolRand)} · Meat prizes{" "}
            {formatRand(view.split.meatPrizePoolRand)} · Spog 2{" "}
            {formatRand(view.split.spog2Rand)} · Prizes {view.split.prizeCount}
          </p>
          {!locked ? (
            <form action={applySuggestedPayoutsAction} className="mt-2">
              <input type="hidden" name="competitionDayId" value={view.day.id} />
              <button className="btn btn-secondary" type="submit">
                Record prize, meat-prize and Spog 2 cash payouts
              </button>
            </form>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">Individual ranking</h3>
            <ol className="text-sm">
              {view.rankedIndividuals.map((player, index) => (
                <li key={player.id}>
                  {index + 1}. {player.playerName}
                  {player.partnerName ? ` + ${player.partnerName}` : ""} ·{" "}
                  {player.netPoints ?? "—"} · HC {player.handicap ?? "—"}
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
                  {index + 1}. {pair.playerNames} · {pair.score ?? "—"} · HC{" "}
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
          className="fee-toolbar rounded-lg border border-emerald-900/10 bg-white/80 p-3"
        >
          <h2 className="font-display text-xl">Cash payout or refund</h2>
          <input type="hidden" name="competitionDayId" value={view.day.id} />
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
            <input name="amountRand" inputMode="numeric" />
          </label>
          <label>
            Description
            <input name="description" />
          </label>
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

      <section className="rounded-lg border border-emerald-900/10 bg-white/80 p-3">
        <h2 className="font-display text-xl">Cash-up</h2>
        <table className="fee-table fee-cashup">
          <tbody>
            <tr>
              <th>Fees charged</th>
              <td>{formatRand(view.cashUp.feesChargedRand)}</td>
              <th>Received</th>
              <td>{formatRand(view.cashUp.receivedRand)}</td>
              <th>Outstanding</th>
              <td>{formatRand(view.cashUp.outstandingRand)}</td>
            </tr>
            <tr>
              <th>Cash received</th>
              <td>{formatRand(view.cashUp.cashReceivedRand)}</td>
              <th>FNB Kaart</th>
              <td>{formatRand(view.cashUp.cardReceivedRand)}</td>
              <th>SnapScan</th>
              <td>{formatRand(view.cashUp.snapscanReceivedRand)}</td>
            </tr>
            <tr>
              <th>EFT</th>
              <td>{formatRand(view.cashUp.eftReceivedRand)}</td>
              <th>Payouts</th>
              <td>{formatRand(view.cashUp.payoutsRand)}</td>
              <th>Refunds</th>
              <td>{formatRand(view.cashUp.refundsRand)}</td>
            </tr>
            <tr>
              <th>Expected cash</th>
              <td>{formatRand(view.cashUp.expectedCashRand)}</td>
              <th>Counted cash</th>
              <td>{formatRand(view.cashUp.countedCashRand)}</td>
              <th>Difference</th>
              <td>{formatRand(view.cashUp.differenceRand)}</td>
            </tr>
            <tr>
              <th>Meat day to book</th>
              <td colSpan={5}>
                {formatRand(view.meatBookkeepingRand)}
                {view.day.meatDayEnabled
                  ? ` · ${view.payingCompetitionPlayers} × ${formatRand(view.day.meatContributionRand)} · bookkeeping only, not taken from cash`
                  : " · off"}
              </td>
            </tr>
          </tbody>
        </table>

        <FeeActionForm action={saveCashCountAction} className="fee-toolbar mt-3">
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
              <input
                name={name}
                defaultValue={value}
                disabled={locked}
                inputMode="numeric"
              />
            </label>
          ))}
          {!locked ? (
            <button className="btn btn-secondary" type="submit">
              Save cash count
            </button>
          ) : null}
        </FeeActionForm>

        {!locked ? (
          <form action={closeCompetitionDayAction} className="mt-3">
            <input type="hidden" name="competitionDayId" value={view.day.id} />
            <button className="btn" type="submit">
              Close and lock day
            </button>
          </form>
        ) : (
          <form action={reopenCompetitionDayAction} className="mt-3">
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
