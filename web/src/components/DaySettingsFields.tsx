"use client";

import {
  HANDICAP_ALLOWANCE_PERCENTS,
  SATURDAY_COMPETITION_FEES,
  defaultEntryFeeRand,
  formatEntryFeeRand,
  isSponsorDay,
  prepaidFeeRand,
} from "@/lib/playing-day-settings";

function fieldClass(invalid: boolean): string | undefined {
  return invalid ? "field-invalid" : undefined;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

function AllowanceSelect({
  name,
  value,
  onChange,
  invalid,
}: {
  name: string;
  value: number;
  onChange: (value: number) => void;
  invalid?: boolean;
}) {
  return (
    <select
      name={name}
      value={String(value)}
      onChange={(e) => onChange(Number(e.target.value))}
      className={fieldClass(Boolean(invalid))}
      aria-invalid={Boolean(invalid)}
    >
      {HANDICAP_ALLOWANCE_PERCENTS.map((pct) => (
        <option key={pct} value={pct}>
          {pct}%
        </option>
      ))}
    </select>
  );
}

export function DaySettingsFields({
  playerCount,
  handicapAllowance,
  handicapAllowances,
  paymentRequired,
  showPlayingHandicaps,
  entryFee,
  sponsor,
  fieldErrors,
  onPlayerCount,
  onHandicapAllowance,
  onHandicapAllowances,
  onPaymentRequired,
  onShowPlayingHandicaps,
  onEntryFee,
  showAllowance = true,
}: {
  playerCount: number;
  handicapAllowance: number;
  handicapAllowances: number[];
  paymentRequired: boolean;
  showPlayingHandicaps: boolean;
  entryFee: number;
  sponsor: string;
  fieldErrors: Record<string, string>;
  onPlayerCount: (value: number) => void;
  onHandicapAllowance: (value: number) => void;
  onHandicapAllowances: (value: number[]) => void;
  onPaymentRequired: (value: boolean) => void;
  onShowPlayingHandicaps: (value: boolean) => void;
  onEntryFee: (value: number) => void;
  showAllowance?: boolean;
}) {
  return (
    <>
      <label>
        Team players
        <select
          name="playerCount"
          value={String(playerCount)}
          onChange={(e) => onPlayerCount(Number(e.target.value))}
          className={fieldClass(Boolean(fieldErrors.playerCount))}
          aria-invalid={Boolean(fieldErrors.playerCount)}
        >
          <option value="1">1 player</option>
          <option value="2">2 players</option>
          <option value="4">4 players</option>
        </select>
        <FieldError message={fieldErrors.playerCount} />
      </label>
      {showAllowance ? (
        <label>
          Handicap allowance (%)
          <AllowanceSelect
            name="handicapAllowance"
            value={handicapAllowance}
            onChange={(next) => {
              onHandicapAllowance(next);
              onHandicapAllowances([next, next, next, next]);
            }}
            invalid={Boolean(fieldErrors.handicapAllowance)}
          />
          <FieldError message={fieldErrors.handicapAllowance} />
        </label>
      ) : null}
      {playerCount === 4 ? (
        <fieldset className="grid gap-2">
          <legend>Handicap allowance per player</legend>
          {[1, 2, 3, 4].map((player) => (
            <label key={player}>
              Player {player}
              <AllowanceSelect
                name={`handicapAllowance_${player}`}
                value={handicapAllowances[player - 1] ?? handicapAllowance}
                onChange={(next) => {
                  const copy = [...handicapAllowances];
                  copy[player - 1] = next;
                  onHandicapAllowances(copy);
                }}
                invalid={Boolean(fieldErrors[`handicapAllowance_${player}`])}
              />
              <FieldError
                message={fieldErrors[`handicapAllowance_${player}`]}
              />
            </label>
          ))}
        </fieldset>
      ) : (
        [1, 2, 3, 4].map((player) => (
          <input
            key={player}
            type="hidden"
            name={`handicapAllowance_${player}`}
            value={String(handicapAllowances[player - 1] ?? handicapAllowance)}
          />
        ))
      )}
      <label>
        SnapScan
        <select
          name="paymentRequired"
          value={paymentRequired ? "true" : "false"}
          onChange={(e) => onPaymentRequired(e.target.value === "true")}
          className={fieldClass(Boolean(fieldErrors.paymentRequired))}
          aria-invalid={Boolean(fieldErrors.paymentRequired)}
        >
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
        <FieldError message={fieldErrors.paymentRequired} />
      </label>
      <label>
        Red/yellow playing handicaps
        <select
          name="showPlayingHandicaps"
          value={showPlayingHandicaps ? "true" : "false"}
          onChange={(e) => onShowPlayingHandicaps(e.target.value === "true")}
          className={fieldClass(Boolean(fieldErrors.showPlayingHandicaps))}
          aria-invalid={Boolean(fieldErrors.showPlayingHandicaps)}
        >
          <option value="true">On</option>
          <option value="false">Off</option>
        </select>
        <FieldError message={fieldErrors.showPlayingHandicaps} />
      </label>
      {isSponsorDay(sponsor) ? (
        <>
          <label>
            Entry fee (whole rand)
            <input
              name="entryFee"
              type="number"
              inputMode="numeric"
              min={0}
              max={10000}
              step={1}
              value={entryFee}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  onEntryFee(defaultEntryFeeRand(true));
                  return;
                }
                if (!/^\d+$/.test(raw)) return;
                onEntryFee(Number(raw));
              }}
              className={fieldClass(Boolean(fieldErrors.entryFee))}
              aria-invalid={Boolean(fieldErrors.entryFee)}
            />
            <FieldError message={fieldErrors.entryFee} />
          </label>
          <p className="text-sm text-emerald-950">
            Prepaid: {formatEntryFeeRand(prepaidFeeRand(entryFee))}
          </p>
        </>
      ) : (
        <fieldset className="grid gap-2">
          <legend>Normal Saturday competition</legend>
          <input
            type="hidden"
            name="entryFee"
            value={String(SATURDAY_COMPETITION_FEES[0].amount)}
          />
          <ul className="m-0 list-none space-y-1 p-0 text-sm text-emerald-950">
            {SATURDAY_COMPETITION_FEES.map((fee) => (
              <li key={fee.label}>
                {fee.label}: {formatEntryFeeRand(fee.amount)}
              </li>
            ))}
          </ul>
        </fieldset>
      )}
    </>
  );
}
