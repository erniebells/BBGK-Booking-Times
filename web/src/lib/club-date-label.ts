import { formatClubDate, formatClubDateInput } from "./slots";
import { formatDateWithHoliday } from "./sa-public-holidays";

/** Club date label, with the South African public holiday name when it falls on one. */
export function formatClubDateWithHoliday(
  date: Date,
  timeZone?: string,
): string {
  return formatDateWithHoliday(
    formatClubDate(date, timeZone),
    formatClubDateInput(date, timeZone),
  );
}
