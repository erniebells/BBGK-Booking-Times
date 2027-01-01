"use client";

import { useActionState, useEffect, useState } from "react";
import { createPlayingDay, previewSlots } from "@/actions/admin";
import { FormMessage } from "@/components/ActionForm";
import { DaySettingsFields } from "@/components/DaySettingsFields";
import { FormatOfPlayFields } from "@/components/FormatOfPlayFields";
import { defaultEntryFeeRand } from "@/lib/playing-day-settings";
import { HolidayDatePreview } from "@/components/HolidayDatePreview";
import {
  SHOTGUN_WAVE_INTERVAL_MINUTES,
  addMinutesToHhMm,
} from "@/lib/slots";

const DEFAULT_WAVE1 = "10:30";

function fieldClass(invalid: boolean): string | undefined {
  return invalid ? "field-invalid" : undefined;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

export function NewPlayingDayForm() {
  const [createState, createAction, creating] = useActionState(
    createPlayingDay,
    null,
  );
  const [format, setFormat] = useState<"TEE_TIMES" | "SHOTGUN">("TEE_TIMES");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [sponsor, setSponsor] = useState("");
  const [formatLabel, setFormatLabel] = useState("IPS");
  const [notes, setNotes] = useState("");
  const [paymentRequired, setPaymentRequired] = useState(true);
  const [showPlayingHandicaps, setShowPlayingHandicaps] = useState(true);
  const [firstTeeTime, setFirstTeeTime] = useState("10:00");
  const [slotCount, setSlotCount] = useState("10");
  const [wave1, setWave1] = useState(DEFAULT_WAVE1);
  const [wave2, setWave2] = useState(
    addMinutesToHhMm(DEFAULT_WAVE1, SHOTGUN_WAVE_INTERVAL_MINUTES),
  );
  const [wave2Touched, setWave2Touched] = useState(false);
  const [preview, setPreview] = useState<string[] | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [handicapAllowance, setHandicapAllowance] = useState<number>(100);
  const [handicapAllowances, setHandicapAllowances] = useState<
    number[]
  >([100, 100, 100, 100]);
  const [entryFee, setEntryFee] = useState<number>(defaultEntryFeeRand(false));
  const [entryFeeTouched, setEntryFeeTouched] = useState(false);

  const fieldErrors =
    createState && !createState.ok ? createState.fieldErrors ?? {} : {};

  useEffect(() => {
    if (!createState || createState.ok || !createState.values) return;
    const v = createState.values;
    setTitle(v.title ?? "");
    setDate(v.date ?? "");
    setSponsor(v.sponsor ?? "");
    setNotes(v.notes ?? "");
    if (v.formatLabel) setFormatLabel(v.formatLabel);
    if (v.sheetFormat === "SHOTGUN" || v.sheetFormat === "TEE_TIMES") {
      setFormat(v.sheetFormat);
    }
    if (v.sheetFormat === "SHOTGUN") {
      if (v.firstTeeTime) setWave1(v.firstTeeTime);
      if (v.secondTeeTime) {
        setWave2(v.secondTeeTime);
        setWave2Touched(true);
      }
    } else {
      if (v.firstTeeTime) setFirstTeeTime(v.firstTeeTime);
      if (v.slotCount) setSlotCount(v.slotCount);
    }
    // Handle player count and handicap allowances
    if (v.playerCount) setPlayerCount(Number(v.playerCount));
    if (v.handicapAllowance != null) setHandicapAllowance(Number(v.handicapAllowance));
    if (v.handicapAllowance_1 || v.handicapAllowance_2) {
      setHandicapAllowances(
        [1, 2, 3, 4].map((n) =>
          Number(v[`handicapAllowance_${n}`] || v.handicapAllowance || 100),
        ),
      );
    }
    if (v.paymentRequired === "true" || v.paymentRequired === "false") {
      setPaymentRequired(v.paymentRequired === "true");
    }
    if (
      v.showPlayingHandicaps === "true" ||
      v.showPlayingHandicaps === "false"
    ) {
      setShowPlayingHandicaps(v.showPlayingHandicaps === "true");
    }
    if (v.entryFee) {
      setEntryFee(Number(v.entryFee));
      setEntryFeeTouched(true);
    }
  }, [createState]);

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
      <form action={createAction} className="card-stack" noValidate>
        <FormMessage result={createState} />
        <label>
          Sheet name (optional — defaults to the date)
          <input
            name="title"
            placeholder="Leave blank to use the date"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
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
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={fieldClass(Boolean(fieldErrors.date))}
            aria-invalid={Boolean(fieldErrors.date)}
          />
          <FieldError message={fieldErrors.date} />
          <HolidayDatePreview isoDate={date} />
        </label>
        <label>
          Sponsor of the day
          <input
            name="sponsor"
            placeholder="e.g. Local sponsor"
            value={sponsor}
            onChange={(e) => {
              const next = e.target.value;
              setSponsor(next);
              if (!entryFeeTouched) {
                setEntryFee(defaultEntryFeeRand(Boolean(next.trim())));
              }
            }}
            className={fieldClass(Boolean(fieldErrors.sponsor))}
            aria-invalid={Boolean(fieldErrors.sponsor)}
          />
          <FieldError message={fieldErrors.sponsor} />
        </label>
        <label>
          Type of play
          <select
            name="sheetFormat"
            value={format}
            onChange={(e) => {
              const next = e.target.value as "TEE_TIMES" | "SHOTGUN";
              setFormat(next);
              if (
                formatLabel === "IPS" ||
                formatLabel === "Tee Times" ||
                formatLabel === "Shotgun"
              ) {
                setFormatLabel("IPS");
              }
            }}
            className={fieldClass(Boolean(fieldErrors.sheetFormat))}
            aria-invalid={Boolean(fieldErrors.sheetFormat)}
          >
            <option value="TEE_TIMES">Tee Times (normal)</option>
            <option value="SHOTGUN">Shotgun</option>
          </select>
          <FieldError message={fieldErrors.sheetFormat} />
        </label>
        <FormatOfPlayFields
          formatLabel={formatLabel}
          handicapAllowance={handicapAllowance}
          fieldErrors={fieldErrors}
          onFormatLabel={setFormatLabel}
          onHandicapAllowance={setHandicapAllowance}
          onHandicapAllowances={setHandicapAllowances}
        />
        <DaySettingsFields
          playerCount={playerCount}
          handicapAllowance={handicapAllowance}
          handicapAllowances={handicapAllowances}
          paymentRequired={paymentRequired}
          showPlayingHandicaps={showPlayingHandicaps}
          entryFee={entryFee}
          sponsor={sponsor}
          fieldErrors={fieldErrors}
          onPlayerCount={setPlayerCount}
          onHandicapAllowance={setHandicapAllowance}
          onHandicapAllowances={setHandicapAllowances}
          onPaymentRequired={setPaymentRequired}
          onShowPlayingHandicaps={setShowPlayingHandicaps}
          showAllowance={false}
          onEntryFee={(value) => {
            setEntryFeeTouched(true);
            setEntryFee(value);
          }}
        />
        <label>
          Notes
          <textarea
            name="notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={fieldClass(Boolean(fieldErrors.notes))}
            aria-invalid={Boolean(fieldErrors.notes)}
          />
          <FieldError message={fieldErrors.notes} />
        </label>
        {format === "TEE_TIMES" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              First start time
              <input
                name="firstTeeTime"
                required
                value={firstTeeTime}
                onChange={(e) => setFirstTeeTime(e.target.value)}
                className={fieldClass(Boolean(fieldErrors.firstTeeTime))}
                aria-invalid={Boolean(fieldErrors.firstTeeTime)}
              />
              <FieldError message={fieldErrors.firstTeeTime} />
            </label>
            <label>
              Number of slots (10 min apart, Tee 1)
              <input
                name="slotCount"
                type="number"
                min={1}
                max={80}
                value={slotCount}
                onChange={(e) => setSlotCount(e.target.value)}
                required
                className={fieldClass(Boolean(fieldErrors.slotCount))}
                aria-invalid={Boolean(fieldErrors.slotCount)}
              />
              <FieldError message={fieldErrors.slotCount} />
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
                  className={fieldClass(Boolean(fieldErrors.firstTeeTime))}
                  aria-invalid={Boolean(fieldErrors.firstTeeTime)}
                />
                <FieldError message={fieldErrors.firstTeeTime} />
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
                  className={fieldClass(Boolean(fieldErrors.secondTeeTime))}
                  aria-invalid={Boolean(fieldErrors.secondTeeTime)}
                />
                <FieldError message={fieldErrors.secondTeeTime} />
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
