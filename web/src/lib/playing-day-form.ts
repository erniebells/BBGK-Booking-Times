import type { ZodError } from "zod";
import { isValidClubDateInput } from "./slots";

export const DAY_FORM_CORRECT_MESSAGE =
  "Please correct the highlighted fields.";

export const CREATE_DAY_FORM_KEYS = [
  "title",
  "date",
  "type",
  "sheetFormat",
  "formatLabel",
  "sponsor",
  "notes",
  "firstTeeTime",
  "secondTeeTime",
  "slotCount",
  "playerCount",
  "handicapAllowance",
  "handicapAllowance_1",
  "handicapAllowance_2",
  "handicapAllowance_3",
  "handicapAllowance_4",
  "paymentRequired",
  "showPlayingHandicaps",
  "entryFee",
] as const;

export const EDIT_DAY_FORM_KEYS = [
  "dayId",
  "title",
  "date",
  "sponsor",
  "formatLabel",
  "notes",
  "playerCount",
  "handicapAllowance",
  "handicapAllowance_1",
  "handicapAllowance_2",
  "handicapAllowance_3",
  "handicapAllowance_4",
  "paymentRequired",
  "showPlayingHandicaps",
  "entryFee",
] as const;

export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function readFormValues(
  formData: FormData,
  keys: readonly string[],
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const key of keys) values[key] = formString(formData, key);
  return values;
}

export function clubDateFieldError(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Enter a date.";
  if (!isValidClubDateInput(value)) return "Enter a valid calendar date.";
  return null;
}

export function fieldErrorsFromZod(error: ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = friendlyZodMessage(key, issue.message);
    }
  }
  return fieldErrors;
}

function friendlyZodMessage(field: string, fallback: string): string {
  if (field === "date") return "Enter a valid calendar date.";
  if (field === "title") return "Enter a sheet name.";
  if (field === "formatLabel") return "Enter the format of play.";
  if (field === "sheetFormat") return "Choose tee times or shotgun.";
  if (field === "sponsor") return "Sponsor is too long.";
  if (field === "notes") return "Notes are too long.";
  return fallback || "Please correct this field.";
}

export function teeTimeFieldError(
  raw: string,
  label: string,
): string | null {
  const value = raw.trim();
  if (!value) return `Enter ${label}.`;
  if (!/^([01]?\d|2[0-3]):([0-5]\d)$/.test(value)) {
    return `${label} must be HH:MM (24-hour).`;
  }
  return null;
}

export function slotCountFieldError(raw: string): string | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 80) {
    return "Number of slots must be between 1 and 80.";
  }
  return null;
}
