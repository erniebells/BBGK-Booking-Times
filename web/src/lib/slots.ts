/** Parse "HH:MM" (24h) to minutes from midnight. */
export function parseTimeToMinutes(time: string): number {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time.trim());
  if (!match) {
    throw new Error(`Invalid time "${time}". Use HH:MM (24-hour).`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Generate inclusive tee-time strings from first to last at interval minutes.
 * Defaults: interval 10.
 */
export function generateSlotTimes(
  firstTeeTime: string,
  lastTeeTime: string,
  intervalMinutes = 10,
): string[] {
  if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1) {
    throw new Error("Interval must be a positive integer (minutes).");
  }
  const start = parseTimeToMinutes(firstTeeTime);
  const end = parseTimeToMinutes(lastTeeTime);
  if (end < start) {
    throw new Error("Last tee time must be on or after first tee time.");
  }
  const times: string[] = [];
  for (let t = start; t <= end; t += intervalMinutes) {
    times.push(minutesToTime(t));
  }
  if (times[times.length - 1] !== minutesToTime(end) && end !== start) {
    // If last does not land on interval, still require exact match to last
    // (do not silently add a short final slot).
    const lastGenerated = parseTimeToMinutes(times[times.length - 1]!);
    if (lastGenerated !== end) {
      throw new Error(
        `Last tee time ${lastTeeTime} is not aligned with interval ${intervalMinutes} from ${firstTeeTime}.`,
      );
    }
  }
  return times;
}

/** Combine a calendar date (UTC midnight or Date) with HH:MM in a timezone-aware wall clock stored as UTC Date. */
export function combineDateAndTimeUtc(
  date: Date,
  timeHhMm: string,
  timeZone: string,
): Date {
  const y = date.getUTCFullYear();
  const mo = date.getUTCMonth();
  const d = date.getUTCDate();
  const [hh, mm] = timeHhMm.split(":").map(Number) as [number, number];
  // Build an ISO-like local string and interpret in club timezone via offset lookup.
  const local = `${y}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`;
  return zonedLocalToUtc(local, timeZone);
}

function zonedLocalToUtc(localIsoWithoutZ: string, timeZone: string): Date {
  // Iterative offset correction for Africa/Johannesburg (no DST) and others.
  const asUtc = new Date(`${localIsoWithoutZ}Z`);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = (d: Date) => {
    const map: Record<string, string> = {};
    for (const p of formatter.formatToParts(d)) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    return map;
  };
  // Guess: treat local as UTC then adjust by difference of wall clocks.
  let guess = asUtc;
  for (let i = 0; i < 3; i++) {
    const p = parts(guess);
    const wallAsUtc = Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour),
      Number(p.minute),
      Number(p.second),
    );
    const desired = Date.UTC(
      Number(localIsoWithoutZ.slice(0, 4)),
      Number(localIsoWithoutZ.slice(5, 7)) - 1,
      Number(localIsoWithoutZ.slice(8, 10)),
      Number(localIsoWithoutZ.slice(11, 13)),
      Number(localIsoWithoutZ.slice(14, 16)),
      Number(localIsoWithoutZ.slice(17, 19)),
    );
    const diff = desired - wallAsUtc;
    guess = new Date(guess.getTime() + diff);
    if (diff === 0) break;
  }
  return guess;
}

export const CLUB_TZ = "Africa/Johannesburg";

export function formatClubDateTime(date: Date, timeZone = CLUB_TZ): string {
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatClubTime(date: Date, timeZone = CLUB_TZ): string {
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** HH:MM wall clock in club TZ (stable for cloning / combineDateAndTimeUtc). */
export function formatClubTimeHhMm(date: Date, timeZone = CLUB_TZ): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return `${map.hour}:${map.minute}`;
}

export function formatClubDate(date: Date, timeZone = CLUB_TZ): string {
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone,
    dateStyle: "full",
  }).format(date);
}

/**
 * Parse an HTML date input (YYYY-MM-DD) as a club calendar day.
 * Stored as noon UTC so formatClubDate in Africa/Johannesburg (and most zones)
 * always shows the same calendar day the admin picked — avoids "date didn't stick"
 * off-by-one from UTC-midnight + local TZ formatting.
 */
export function parseClubDateInput(yyyyMmDd: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd.trim());
  if (!match) {
    throw new Error(`Invalid date "${yyyyMmDd}". Use YYYY-MM-DD.`);
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const parsed = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  // Any weekday is a valid playing day. Reject only impossible calendar dates
  // (e.g. 2026-02-31) instead of letting Date.UTC roll them into the next month.
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    throw new Error(`Invalid date "${yyyyMmDd}". Use YYYY-MM-DD.`);
  }
  return parsed;
}

/** True when YYYY-MM-DD is a real calendar day (any weekday). */
export function isValidClubDateInput(yyyyMmDd: string): boolean {
  try {
    parseClubDateInput(yyyyMmDd);
    return true;
  } catch {
    return false;
  }
}

/** YYYY-MM-DD of a stored playing-day date in the club timezone. */
export function formatClubDateInput(date: Date, timeZone = CLUB_TZ): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

/** One shotgun row: a single (time, tee) group with 4 player places. */
export interface ShotgunSlotSpec {
  teeNumber: number;
  startTime: string;
}

/** Minutes between shotgun wave 1 and wave 2 (club default). */
export const SHOTGUN_WAVE_INTERVAL_MINUTES = 12;

/**
 * Classic shotgun from two waves:
 * - Wave 1: every tee (1–9) at wave-1 start
 * - Wave 2: every tee except Tee 6 and Tee 9 at wave-2 start (default wave1 + 12)
 * Rows ordered by tee, then time.
 */
export function shotgunWavesForTee(teeNumber: number): number {
  if (teeNumber === 6 || teeNumber === 9) return 1;
  return 2;
}

/** Add minutes to an HH:MM wall clock (may cross midnight). */
export function addMinutesToHhMm(timeHhMm: string, minutes: number): string {
  const total = parseTimeToMinutes(timeHhMm) + minutes;
  const normalized = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return minutesToTime(normalized);
}

export function generateDefaultShotgunSlots(
  wave1StartTime: string,
  wave2StartTime?: string,
): ShotgunSlotSpec[] {
  const wave1 = parseTimeToMinutes(wave1StartTime);
  const wave2Time =
    wave2StartTime?.trim() ||
    minutesToTime(wave1 + SHOTGUN_WAVE_INTERVAL_MINUTES);
  const wave2 = parseTimeToMinutes(wave2Time);
  if (wave2 <= wave1) {
    throw new Error("Wave 2 start must be after Wave 1 start.");
  }
  const slots: ShotgunSlotSpec[] = [];
  for (let tee = 1; tee <= 9; tee++) {
    slots.push({
      teeNumber: tee,
      startTime: minutesToTime(wave1),
    });
    if (shotgunWavesForTee(tee) >= 2) {
      slots.push({
        teeNumber: tee,
        startTime: minutesToTime(wave2),
      });
    }
  }
  return slots;
}

/**
 * Build shotgun slots from per-tee time lists (tees 1..9).
 * Kept for admin tools / tests; create form uses generateDefaultShotgunSlots.
 */
export function generateShotgunSlotsFromTeeTimes(
  timesByTee: Record<number, string[]>,
): ShotgunSlotSpec[] {
  const slots: ShotgunSlotSpec[] = [];
  for (let tee = 1; tee <= 9; tee++) {
    const times = timesByTee[tee] ?? [];
    const seen = new Set<string>();
    for (const raw of times) {
      const t = raw.trim();
      if (!t) continue;
      parseTimeToMinutes(t);
      if (seen.has(t)) {
        throw new Error(`Duplicate time ${t} on Tee ${tee}.`);
      }
      seen.add(t);
      slots.push({ teeNumber: tee, startTime: t });
    }
  }
  if (slots.length === 0) {
    throw new Error("Add at least one tee time on one of the 9 tees.");
  }
  // Tee then time — matches shotgun sheet display / create order.
  return slots.sort((a, b) => {
    if (a.teeNumber !== b.teeNumber) return a.teeNumber - b.teeNumber;
    return parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
  });
}

/** Parse a comma / newline / space separated list of HH:MM times. */
export function parseTimeList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Tee-times format: N slots from first start at 10-minute interval, all Tee 1. */
export function generateTeeTimeSlots(
  firstTeeTime: string,
  slotCount: number,
  intervalMinutes = 10,
): string[] {
  if (!Number.isInteger(slotCount) || slotCount < 1 || slotCount > 80) {
    throw new Error("Number of slots must be between 1 and 80.");
  }
  const start = parseTimeToMinutes(firstTeeTime);
  const times: string[] = [];
  for (let i = 0; i < slotCount; i++) {
    times.push(minutesToTime(start + i * intervalMinutes));
  }
  return times;
}
