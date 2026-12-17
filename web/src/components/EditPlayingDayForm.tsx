"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { PlayingDayType } from "@prisma/client";
import { updatePlayingDayDetails } from "@/actions/admin";
import { FormMessage } from "@/components/ActionForm";
import { PLAYING_DAY_TYPE_OPTIONS } from "@/lib/fees";

export function EditPlayingDayForm({
  dayId,
  title,
  date,
  type,
  sponsor,
  formatLabel,
  notes,
  prepaidMemberNames,
}: {
  dayId: string;
  title: string;
  date: string;
  type: PlayingDayType;
  sponsor: string;
  formatLabel: string;
  notes: string;
  /** Club-wide prepaid list (comma-separated). */
  prepaidMemberNames: string;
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
        Change the date, fee day type, sheet name, sponsor, format of play, or
        notes. Slots and bookings stay; moving the date keeps the same tee times
        on the new day.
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
          Fee day type (rates shown on the tee sheet)
          <select name="type" defaultValue={type}>
            {PLAYING_DAY_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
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
        <label>
          Prepaid members (club-wide, competition fee only on Saturdays)
          <input
            name="prepaidMemberNames"
            defaultValue={prepaidMemberNames}
            maxLength={500}
            placeholder="Jarno, Irmadel, Oeloff, Heinie"
          />
        </label>
        <p className="text-sm text-emerald-950/70">
          Comma-separated names; matched case-insensitively with flexible
          spacing. Applies to all sheets.
        </p>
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
