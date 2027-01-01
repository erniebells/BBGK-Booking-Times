"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { updatePlayingDayDetails } from "@/actions/admin";
import { FormMessage } from "@/components/ActionForm";
import { DaySettingsFields } from "@/components/DaySettingsFields";
import { HolidayDatePreview } from "@/components/HolidayDatePreview";
import { FormatOfPlayFields } from "@/components/FormatOfPlayFields";

function fieldClass(invalid: boolean): string | undefined {
  return invalid ? "field-invalid" : undefined;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

export function EditPlayingDayForm({
  dayId,
  title,
  date,
  sponsor,
  formatLabel,
  notes,
  playerCount,
  handicapAllowance,
  handicapAllowances,
  paymentRequired,
  showPlayingHandicaps,
  entryFee,
}: {
  dayId: string;
  title: string;
  date: string;
  sponsor: string;
  formatLabel: string;
  notes: string;
  playerCount: number;
  handicapAllowance: number;
  handicapAllowances: number[];
  paymentRequired: boolean;
  showPlayingHandicaps: boolean;
  entryFee: number;
}) {
  const [state, formAction, pending] = useActionState(
    updatePlayingDayDetails,
    null,
  );
  const [titleValue, setTitleValue] = useState(title);
  const [dateValue, setDateValue] = useState(date);
  const [sponsorValue, setSponsorValue] = useState(sponsor);
  const [formatLabelValue, setFormatLabelValue] = useState(formatLabel);
  const [notesValue, setNotesValue] = useState(notes);
  const [playerCountValue, setPlayerCountValue] = useState(playerCount);
  const [handicapAllowanceValue, setHandicapAllowanceValue] =
    useState(handicapAllowance);
  const [handicapAllowancesValue, setHandicapAllowancesValue] =
    useState(handicapAllowances);
  const [paymentRequiredValue, setPaymentRequiredValue] =
    useState(paymentRequired);
  const [showPlayingHandicapsValue, setShowPlayingHandicapsValue] =
    useState(showPlayingHandicaps);
  const [entryFeeValue, setEntryFeeValue] = useState(entryFee);

  const fieldErrors = state && !state.ok ? state.fieldErrors ?? {} : {};

  useEffect(() => {
    if (!state || state.ok || !state.values) return;
    const v = state.values;
    setTitleValue(v.title ?? "");
    setDateValue(v.date ?? "");
    setSponsorValue(v.sponsor ?? "");
    setFormatLabelValue(v.formatLabel ?? "");
    setNotesValue(v.notes ?? "");
    if (v.playerCount) setPlayerCountValue(Number(v.playerCount));
    if (v.handicapAllowance) {
      setHandicapAllowanceValue(Number(v.handicapAllowance));
    }
    if (v.handicapAllowance_1) {
      setHandicapAllowancesValue(
        [1, 2, 3, 4].map((n) =>
          Number(v[`handicapAllowance_${n}`] || v.handicapAllowance || 100),
        ),
      );
    }
    if (v.paymentRequired === "true" || v.paymentRequired === "false") {
      setPaymentRequiredValue(v.paymentRequired === "true");
    }
    if (
      v.showPlayingHandicaps === "true" ||
      v.showPlayingHandicaps === "false"
    ) {
      setShowPlayingHandicapsValue(v.showPlayingHandicaps === "true");
    }
    if (v.entryFee) setEntryFeeValue(Number(v.entryFee));
  }, [state]);

  return (
    <div className="mx-auto max-w-2xl card-stack">
      <Link
        href={`/admin/days/${dayId}`}
        className="text-sm text-emerald-800 underline"
      >
        Back to tee sheet
      </Link>
      <h1 className="font-display text-3xl text-emerald-950">Edit tee sheet</h1>
      <p className="text-sm text-emerald-950/70">
        Change the date, sheet name, sponsor, format of play, team players,
        handicap allowance, SnapScan, red/yellow playing handicaps, entry fee,
        or notes. Slots and bookings stay; moving the date keeps the same tee
        times on the new day.
      </p>
      <form action={formAction} className="card-stack" noValidate>
        <FormMessage result={state} />
        <input type="hidden" name="dayId" value={dayId} />
        <label>
          Sheet name
          <input
            name="title"
            required
            value={titleValue}
            onChange={(e) => setTitleValue(e.target.value)}
            maxLength={120}
            className={fieldClass(Boolean(fieldErrors.title))}
            aria-invalid={Boolean(fieldErrors.title)}
          />
          <FieldError message={fieldErrors.title} />
        </label>
        <label>
          Date
          <input
            name="date"
            type="date"
            required
            value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
            className={fieldClass(Boolean(fieldErrors.date))}
            aria-invalid={Boolean(fieldErrors.date)}
          />
          <FieldError message={fieldErrors.date} />
          <HolidayDatePreview isoDate={dateValue} />
        </label>
        <label>
          Sponsor (shown under the date; leave blank to hide)
          <input
            name="sponsor"
            value={sponsorValue}
            onChange={(e) => setSponsorValue(e.target.value)}
            maxLength={120}
            placeholder="e.g. Local sponsor"
            className={fieldClass(Boolean(fieldErrors.sponsor))}
            aria-invalid={Boolean(fieldErrors.sponsor)}
          />
          <FieldError message={fieldErrors.sponsor} />
        </label>
        <FormatOfPlayFields
          formatLabel={formatLabelValue || "IPS"}
          handicapAllowance={handicapAllowanceValue}
          fieldErrors={fieldErrors}
          onFormatLabel={setFormatLabelValue}
          onHandicapAllowance={setHandicapAllowanceValue}
          onHandicapAllowances={setHandicapAllowancesValue}
        />
        <DaySettingsFields
          playerCount={playerCountValue}
          handicapAllowance={handicapAllowanceValue}
          handicapAllowances={handicapAllowancesValue}
          paymentRequired={paymentRequiredValue}
          showPlayingHandicaps={showPlayingHandicapsValue}
          entryFee={entryFeeValue}
          sponsor={sponsorValue}
          fieldErrors={fieldErrors}
          onPlayerCount={setPlayerCountValue}
          onHandicapAllowance={setHandicapAllowanceValue}
          onHandicapAllowances={setHandicapAllowancesValue}
          onPaymentRequired={setPaymentRequiredValue}
          onShowPlayingHandicaps={setShowPlayingHandicapsValue}
          onEntryFee={setEntryFeeValue}
          showAllowance={false}
        />
        <label>
          Notes
          <textarea
            name="notes"
            rows={3}
            maxLength={2000}
            value={notesValue}
            onChange={(e) => setNotesValue(e.target.value)}
            className={fieldClass(Boolean(fieldErrors.notes))}
            aria-invalid={Boolean(fieldErrors.notes)}
          />
          <FieldError message={fieldErrors.notes} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </button>
          <Link href={`/admin/days/${dayId}`} className="btn btn-secondary">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
