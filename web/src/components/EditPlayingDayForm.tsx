"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { updatePlayingDayDetails } from "@/actions/admin";
import { FormMessage } from "@/components/ActionForm";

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
}: {
  dayId: string;
  title: string;
  date: string;
  sponsor: string;
  formatLabel: string;
  notes: string;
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

  const fieldErrors = state && !state.ok ? state.fieldErrors ?? {} : {};

  useEffect(() => {
    if (!state || state.ok || !state.values) return;
    const v = state.values;
    setTitleValue(v.title ?? "");
    setDateValue(v.date ?? "");
    setSponsorValue(v.sponsor ?? "");
    setFormatLabelValue(v.formatLabel ?? "");
    setNotesValue(v.notes ?? "");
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
        Change the date, sheet name, sponsor, format of play, or notes. Slots
        and bookings stay; moving the date keeps the same tee times on the new
        day.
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
        <label>
          Format of play (label on sheet)
          <input
            name="formatLabel"
            required
            value={formatLabelValue}
            onChange={(e) => setFormatLabelValue(e.target.value)}
            maxLength={80}
            placeholder="e.g. Tee Times, Shotgun, Stableford"
            className={fieldClass(Boolean(fieldErrors.formatLabel))}
            aria-invalid={Boolean(fieldErrors.formatLabel)}
          />
          <FieldError message={fieldErrors.formatLabel} />
        </label>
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
