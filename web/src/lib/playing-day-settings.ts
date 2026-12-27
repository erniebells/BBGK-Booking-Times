/** Club green fee on a normal day, before the competition fee. */
export const NORMAL_GREEN_FEE_RAND = 110;
/** Competition fee added on top of the green fee. */
export const COMPETITION_FEE_RAND = 50;
/** Normal club day: green fee + competition fee. */
export const NORMAL_DAY_ENTRY_FEE_RAND =
  NORMAL_GREEN_FEE_RAND + COMPETITION_FEE_RAND;
/**
 * Sponsor / competition day default: normal green fee + competition fee of R50.
 * Admin can still type a different whole-rand amount.
 */
export const SPONSOR_DAY_ENTRY_FEE_RAND =
  NORMAL_GREEN_FEE_RAND + COMPETITION_FEE_RAND;

export const TEAM_PLAYER_COUNTS = [1, 2, 4] as const;
export type TeamPlayerCount = (typeof TEAM_PLAYER_COUNTS)[number];

/** Lowest handicap allowance an admin may set on a tee sheet. */
export const MIN_HANDICAP_ALLOWANCE_PERCENT = 10;
/** Highest handicap allowance an admin may set on a tee sheet. */
export const MAX_HANDICAP_ALLOWANCE_PERCENT = 100;

/** Handicap allowance choices in 5% steps, from 100% down to 10%. */
export const HANDICAP_ALLOWANCE_PERCENTS = [
  100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 35, 30, 25, 20, 15, 10,
] as const;

export function isTeamPlayerCount(value: number): value is TeamPlayerCount {
  return (TEAM_PLAYER_COUNTS as readonly number[]).includes(value);
}

export function isHandicapAllowancePercent(value: number): boolean {
  return (HANDICAP_ALLOWANCE_PERCENTS as readonly number[]).includes(value);
}

export function defaultEntryFeeRand(hasSponsor: boolean): number {
  return hasSponsor ? SPONSOR_DAY_ENTRY_FEE_RAND : NORMAL_DAY_ENTRY_FEE_RAND;
}

export function parseTeamPlayerCount(raw: string): TeamPlayerCount | null {
  const n = Number(raw);
  return isTeamPlayerCount(n) ? n : null;
}

export function parseHandicapAllowance(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || !isHandicapAllowancePercent(n)) return null;
  return n;
}

/** Whole rand only — no cents. */
export function parseEntryFeeRand(raw: string): number | null {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 10000) return null;
  return n;
}

export function parseSnapscanFlag(raw: string): boolean | null {
  if (raw === "true" || raw === "yes" || raw === "1") return true;
  if (raw === "false" || raw === "no" || raw === "0") return false;
  return null;
}

/** Same Yes/No parsing as SnapScan; used for the red/yellow playing-handicap toggle. */
export function parseShowPlayingHandicapsFlag(raw: string): boolean | null {
  return parseSnapscanFlag(raw);
}

/**
 * Existing sheets default to showing yellow/red playing handicaps.
 * Missing values stay on so older rows keep today's display.
 */
export function sheetShowsPlayingHandicaps(
  value: boolean | null | undefined,
): boolean {
  return value !== false;
}

/** CSV cell for a playing handicap; blank when the sheet hides Y/R values. */
export function csvPlayingHandicapValue(
  showPlayingHandicaps: boolean,
  value: number | null | undefined,
): string {
  if (!sheetShowsPlayingHandicaps(showPlayingHandicaps)) return "";
  return value == null ? "" : String(value);
}

export function normalizeHandicapAllowances(
  values: Array<number | string | null | undefined>,
  fallback: number,
): number[] {
  return [0, 1, 2, 3].map((i) => {
    const parsed = parseHandicapAllowance(String(values[i] ?? ""));
    return parsed ?? fallback;
  });
}

export function decimalToNumber(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  if (typeof value === "object" && value !== null && "toNumber" in value) {
    return (value as { toNumber: () => number }).toNumber();
  }
  return Number(value);
}

export function formatEntryFeeRand(amount: number): string {
  return `R${Math.round(amount)}`;
}

/** Member guest green fee is R10 above the member green fee. */
export const MEMBER_GUEST_GREEN_FEE_RAND = NORMAL_GREEN_FEE_RAND + 10;
/** Club site 2026/2027 visitor 18-hole green fees. */
export const VISITOR_SAGU_GREEN_FEE_RAND = 180;
export const VISITOR_NON_SAGU_GREEN_FEE_RAND = 250;
export const SOUTH_CAPE_AFFILIATED_GREEN_FEE_RAND = 130;

/**
 * Normal Saturday competition fees: green fee (or free student golf) plus the
 * R50 competition fee. Prepaid members have already paid the green fee.
 */
export const SATURDAY_COMPETITION_FEES = [
  {
    label: "Members",
    amount: NORMAL_GREEN_FEE_RAND + COMPETITION_FEE_RAND,
  },
  {
    label: "Guest of a member",
    amount: MEMBER_GUEST_GREEN_FEE_RAND + COMPETITION_FEE_RAND,
  },
  { label: "Student", amount: COMPETITION_FEE_RAND },
  { label: "Prepaid", amount: COMPETITION_FEE_RAND },
  {
    label: "South Cape affiliated",
    amount: SOUTH_CAPE_AFFILIATED_GREEN_FEE_RAND + COMPETITION_FEE_RAND,
  },
  {
    label: "Visitor SAGU",
    amount: VISITOR_SAGU_GREEN_FEE_RAND + COMPETITION_FEE_RAND,
  },
  {
    label: "Visitor Non-SAGU",
    amount: VISITOR_NON_SAGU_GREEN_FEE_RAND + COMPETITION_FEE_RAND,
  },
] as const;

export function isSponsorDay(sponsor: string | null | undefined): boolean {
  return Boolean(sponsor?.trim());
}

export function saturdayCompetitionFeeLines(): string[] {
  return SATURDAY_COMPETITION_FEES.map(
    (fee) => `${fee.label}: ${formatEntryFeeRand(fee.amount)}`,
  );
}

/** Prepaid members have already paid the R110 green fee. */
export function prepaidFeeRand(dayFee: number): number {
  return Math.max(0, Math.round(dayFee) - NORMAL_GREEN_FEE_RAND);
}

/** Sheet / JPEG / summary lines for the day's entry fee. */
export function entryFeeDisplayLines(
  sponsor: string | null | undefined,
  entryFee: number,
): string[] {
  if (!isSponsorDay(sponsor)) {
    return ["Normal Saturday competition", ...saturdayCompetitionFeeLines()];
  }
  if (entryFee > 0) {
    return [
      `Entry fee: ${formatEntryFeeRand(entryFee)}`,
      `Prepaid: ${formatEntryFeeRand(prepaidFeeRand(entryFee))}`,
    ];
  }
  return [];
}

export function sheetNameIsCustom(title: string, dateLabel: string): boolean {
  const name = title.trim();
  return Boolean(name) && name !== dateLabel.trim();
}
