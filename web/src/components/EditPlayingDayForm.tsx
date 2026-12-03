"use client";

import Link from "next/link";
import { useActionState } from "react";
import { updatePlayingDayDetails } from "@/actions/admin";
import { FormMessage } from "@/components/ActionForm";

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
      <form action={formAction} className="card-stack">
        <FormMessage result={state} />
        <input type="hidden" name="dayId" value={dayId} />
        <label>
          Sheet name
          <input name="title" required defaultValue={title} maxLength={120} />
        </label>
        <label>
          Date
          <input name="date" type="date" required defaultValue={date} />
        </label>
        <label>
          Sponsor (shown under the date; leave blank to hide)
          <input
            name="sponsor"
            defaultValue={sponsor}
            maxLength={120}
            placeholder="e.g. Local sponsor"
          />
        </label>
        <label>
          Format of play (label on sheet)
          <input
            name="formatLabel"
            required
            defaultValue={formatLabel}
            maxLength={80}
            placeholder="e.g. Tee Times, Shotgun, Stableford"
          />
        </label>
        <label>
          Notes
          <textarea name="notes" rows={3} maxLength={2000} defaultValue={notes} />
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
