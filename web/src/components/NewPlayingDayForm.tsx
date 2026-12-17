"use client";

import { useActionState, useState } from "react";
import { createPlayingDay, previewSlots } from "@/actions/admin";
import { FormMessage } from "@/components/ActionForm";
import {
  SHOTGUN_WAVE_INTERVAL_MINUTES,
  addMinutesToHhMm,
} from "@/lib/slots";
import { PLAYING_DAY_TYPE_OPTIONS } from "@/lib/fees";

const DEFAULT_WAVE1 = "10:30";

export function NewPlayingDayForm() {
  const [createState, createAction, creating] = useActionState(
    createPlayingDay,
    null,
  );
  const [format, setFormat] = useState<"TEE_TIMES" | "SHOTGUN">("TEE_TIMES");
  const [wave1, setWave1] = useState(DEFAULT_WAVE1);
  const [wave2, setWave2] = useState(
    addMinutesToHhMm(DEFAULT_WAVE1, SHOTGUN_WAVE_INTERVAL_MINUTES),
  );
  const [wave2Touched, setWave2Touched] = useState(false);
  const [preview, setPreview] = useState<string[] | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  function onWave1Change(value: string) {
    setWave1(value);
    if (!wave2Touched) {
      try {
        setWave2(addMinutesToHhMm(value, SHOTGUN_WAVE_INTERVAL_MINUTES));
      } catch {
        // Keep prior wave 2 while wave 1 is incomplete / invalid.
      }
    }
  }

  async function onPreview(formData: FormData) {
    setPreviewError(null);
    const result = await previewSlots(formData);
    if (result.ok && (result.rows || result.times)) {
      setPreview(result.rows ?? result.times ?? []);
    } else {
      setPreview(null);
      setPreviewError(result.ok ? null : result.error);
    }
  }

  return (
    <div className="mx-auto max-w-2xl card-stack">
      <h1 className="font-display text-3xl text-emerald-950">New tee sheet</h1>
      <form action={createAction} className="card-stack">
        <FormMessage result={createState} />
        <label>
          Sheet name (optional — defaults to the date)
          <input name="title" placeholder="Leave blank to use the date" />
        </label>
        <label>
          Date
          <input name="date" type="date" required />
        </label>
        <label>
          Sponsor of the day
          <input name="sponsor" placeholder="e.g. Local sponsor" />
        </label>
        <label>
          Fee day type (rates shown on the tee sheet)
          <select name="type" defaultValue="NORMAL">
            {PLAYING_DAY_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-emerald-950/70">
          Use <strong>Normal Saturday</strong> or{" "}
          <strong>Sponsor Saturday</strong> so prepaid members show competition
          only (R50 / R70). Competition / sponsor days are R180 for everyone
          else.
        </p>
        <label>
          Type of play
          <select
            name="sheetFormat"
            value={format}
            onChange={(e) =>
              setFormat(e.target.value as "TEE_TIMES" | "SHOTGUN")
            }
          >
            <option value="TEE_TIMES">Tee Times (normal)</option>
            <option value="SHOTGUN">Shotgun</option>
          </select>
        </label>
        <label>
          Format of play (label on sheet)
          <input
            name="formatLabel"
            key={format}
            defaultValue={format === "SHOTGUN" ? "Shotgun" : "Tee Times"}
          />
        </label>
        <label>
          Notes
          <textarea name="notes" rows={2} />
        </label>

        {format === "TEE_TIMES" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              First start time
              <input name="firstTeeTime" required defaultValue="07:00" />
            </label>
            <label>
              Number of slots (10 min apart, Tee 1)
              <input
                name="slotCount"
                type="number"
                min={1}
                max={80}
                defaultValue={12}
                required
              />
            </label>
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Wave 1 start time (all tees)
                <input
                  name="firstTeeTime"
                  required
                  value={wave1}
                  onChange={(e) => onWave1Change(e.target.value)}
                />
              </label>
              <label>
                Wave 2 start time (all tees except 6 &amp; 9)
                <input
                  name="secondTeeTime"
                  required
                  value={wave2}
                  onChange={(e) => {
                    setWave2Touched(true);
                    setWave2(e.target.value);
                  }}
                />
              </label>
            </div>
            <p className="text-sm text-emerald-950/70">
              Wave 2 defaults to Wave 1 + {SHOTGUN_WAVE_INTERVAL_MINUTES}{" "}
              minutes. <strong>Tees 6 and 9</strong> get Wave 1 only; every
              other tee gets both waves (16 rows).
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            formAction={onPreview}
            className="btn btn-secondary"
          >
            Preview slots
          </button>
          <button type="submit" className="btn" disabled={creating}>
            {creating ? "Saving…" : "Create draft"}
          </button>
        </div>
      </form>
      {previewError && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {previewError}
        </p>
      )}
      {preview && (
        <div className="rounded-xl border border-emerald-900/10 bg-white/80 p-4 text-sm">
          <p className="font-semibold">{preview.length} rows</p>
          <p className="mt-2 text-emerald-950/70">{preview.join(" · ")}</p>
        </div>
      )}
    </div>
  );
}
