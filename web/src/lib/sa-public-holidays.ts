/** South African public holidays, including Sunday → Monday observance. */

export type SaPublicHoliday = {
  date: string;
  name: string;
  observed: boolean;
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function ymd(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const next = new Date(Date.UTC(year!, month! - 1, day! + days, 12));
  return ymd(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

function weekdayUtc(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!, 12)).getUTCDay();
}

/** Anonymous Gregorian algorithm. Returns Easter Sunday as YYYY-MM-DD. */
export function easterSundayIso(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(year, month, day);
}

function fixedHolidays(year: number): Array<{ date: string; name: string }> {
  return [
    { date: ymd(year, 1, 1), name: "New Year's Day" },
    { date: ymd(year, 3, 21), name: "Human Rights Day" },
    { date: ymd(year, 4, 27), name: "Freedom Day" },
    { date: ymd(year, 5, 1), name: "Workers' Day" },
    { date: ymd(year, 6, 16), name: "Youth Day" },
    { date: ymd(year, 8, 9), name: "National Women's Day" },
    { date: ymd(year, 9, 24), name: "Heritage Day" },
    { date: ymd(year, 12, 16), name: "Day of Reconciliation" },
    { date: ymd(year, 12, 25), name: "Christmas Day" },
    { date: ymd(year, 12, 26), name: "Day of Goodwill" },
  ];
}

export function southAfricanPublicHolidays(year: number): SaPublicHoliday[] {
  const easter = easterSundayIso(year);
  const base = [
    ...fixedHolidays(year),
    { date: addDays(easter, -2), name: "Good Friday" },
    { date: addDays(easter, 1), name: "Family Day" },
  ];
  const holidays: SaPublicHoliday[] = base.map((holiday) => ({
    ...holiday,
    observed: false,
  }));
  const taken = new Set(holidays.map((holiday) => holiday.date));

  for (const holiday of base) {
    if (weekdayUtc(holiday.date) !== 0) continue;
    let observedDate = addDays(holiday.date, 1);
    while (taken.has(observedDate)) {
      observedDate = addDays(observedDate, 1);
    }
    holidays.push({
      date: observedDate,
      name: holiday.name,
      observed: true,
    });
    taken.add(observedDate);
  }

  return holidays.sort((a, b) => a.date.localeCompare(b.date));
}

export function publicHolidayForDate(
  isoDate: string,
): SaPublicHoliday | null {
  const year = Number(isoDate.slice(0, 4));
  if (!Number.isInteger(year)) return null;
  return (
    southAfricanPublicHolidays(year).find((holiday) => holiday.date === isoDate) ??
    null
  );
}

export function publicHolidayLabel(isoDate: string): string | null {
  const holiday = publicHolidayForDate(isoDate);
  if (!holiday) return null;
  return holiday.observed ? `${holiday.name} (observed)` : holiday.name;
}

export function formatDateWithHoliday(
  dateLabel: string,
  isoDate: string,
): string {
  const holiday = publicHolidayLabel(isoDate);
  return holiday ? `${dateLabel} — ${holiday}` : dateLabel;
}
