"use client";

import { HANDICAP_ALLOWANCE_PERCENTS } from "@/lib/playing-day-settings";

export const FORMAT_OF_PLAY_OPTIONS = ["IPS", "BBS", "Medal", "Scramble"] as const;

function fieldClass(invalid: boolean): string | undefined {
  return invalid ? "field-invalid" : undefined;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="field-error">{message}</span>;
}

export function formatOfPlayChoices(current: string): string[] {
  const value = current.trim();
  if (value && !(FORMAT_OF_PLAY_OPTIONS as readonly string[]).includes(value)) {
    return [value, ...FORMAT_OF_PLAY_OPTIONS];
  }
  return [...FORMAT_OF_PLAY_OPTIONS];
}

export function FormatOfPlayFields({
  formatLabel,
  handicapAllowance,
  fieldErrors,
  onFormatLabel,
  onHandicapAllowance,
  onHandicapAllowances,
}: {
  formatLabel: string;
  handicapAllowance: number;
  fieldErrors: Record<string, string>;
  onFormatLabel: (value: string) => void;
  onHandicapAllowance: (value: number) => void;
  onHandicapAllowances: (value: number[]) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label>
        Format of play
        <select
          name="formatLabel"
          value={formatLabel || "IPS"}
          onChange={(e) => onFormatLabel(e.target.value)}
          className={fieldClass(Boolean(fieldErrors.formatLabel))}
          aria-invalid={Boolean(fieldErrors.formatLabel)}
        >
          {formatOfPlayChoices(formatLabel).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <FieldError message={fieldErrors.formatLabel} />
      </label>
      <label>
        Handicap allowance (%)
        <select
          name="handicapAllowance"
          value={String(handicapAllowance)}
          onChange={(e) => {
            const next = Number(e.target.value);
            onHandicapAllowance(next);
            onHandicapAllowances([next, next, next, next]);
          }}
          className={fieldClass(Boolean(fieldErrors.handicapAllowance))}
          aria-invalid={Boolean(fieldErrors.handicapAllowance)}
        >
          {HANDICAP_ALLOWANCE_PERCENTS.map((pct) => (
            <option key={pct} value={pct}>
              {pct}%
            </option>
          ))}
        </select>
        <FieldError message={fieldErrors.handicapAllowance} />
      </label>
    </div>
  );
}
