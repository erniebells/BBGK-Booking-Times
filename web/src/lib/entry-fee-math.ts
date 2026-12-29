/** Whole-rand fee, prize, ranking, and cash-up maths for competition days. */

export const DEFAULT_COMPETITION_FEE_RAND = 50;
export const DEFAULT_PREPAID_DISCOUNT_RAND = 110;
export const DEFAULT_MEAT_CONTRIBUTION_RAND = 80;
export const DEFAULT_PRIZE_PER_PLAYER_RAND = 22;
export const DEFAULT_MEAT_PRIZE_PER_PLAYER_RAND = 18;
export const DEFAULT_SPOG2_PER_PLAYER_RAND = 5;
export const DEFAULT_MAX_PRIZE_COUNT = 6;
export const DEFAULT_PRIZE_PERCENT = 20;
export const COURSE_PAR = 72;

export type FeeCategorySeed = {
  code: string;
  label: string;
  greenFeeRand: number;
  inSaturdayDropdown: boolean;
};

export const DEFAULT_FEE_CATEGORIES: FeeCategorySeed[] = [
  { code: "LID", label: "LId", greenFeeRand: 110, inSaturdayDropdown: true },
  { code: "GUEST", label: "Gas van Lid", greenFeeRand: 120, inSaturdayDropdown: true },
  { code: "AFFILIATED", label: "geaffilieer", greenFeeRand: 130, inSaturdayDropdown: true },
  { code: "VISITOR_SAGU", label: "Besoeker", greenFeeRand: 180, inSaturdayDropdown: true },
  { code: "VISITOR_NO_CARD", label: "geen Kaart", greenFeeRand: 250, inSaturdayDropdown: true },
  { code: "STUDENT", label: "Student+ere lid", greenFeeRand: 0, inSaturdayDropdown: true },
  { code: "NONE", label: "Geen", greenFeeRand: 0, inSaturdayDropdown: true },
  { code: "KOMPETISIE", label: "Kompetisie", greenFeeRand: 200, inSaturdayDropdown: false },
  { code: "BORG", label: "Borg", greenFeeRand: 0, inSaturdayDropdown: false },
  { code: "SAGES", label: "Sages", greenFeeRand: 220, inSaturdayDropdown: false },
];

export type EntryStatus = "PLAYING" | "SPONSORED" | "FREE" | "NO_SHOW";
export type PayMethod = "CASH" | "CARD" | "SNAPSCAN" | "EFT";
export type PayoutKind =
  | "PRIZE"
  | "MEAT_PRIZE"
  | "SPOG2"
  | "PETROL"
  | "REFUND"
  | "OTHER";

export type PrizeSettings = {
  prizePerPlayerRand?: number;
  meatPrizePerPlayerRand?: number;
  spog2PerPlayerRand?: number;
  maxPrizeCount?: number;
  prizePercent?: number;
};

export function floorToMultiple(value: number, significance: number): number {
  if (!Number.isFinite(value) || significance <= 0) return 0;
  return Math.floor(value / significance) * significance;
}

export function clampFeeRand(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.max(0, Math.round(amount));
}

/**
 * Saturday player fee: category green fee + competition fee when entered,
 * minus the prepaid green-fee discount. Never below R0.
 * Geen / sponsored / free / no-show charge R0 unless an override is set.
 */
export function computePlayerFeeRand(params: {
  categoryCode: string;
  greenFeeRand: number;
  inCompetition: boolean;
  competitionFeeRand: number;
  prepaid: boolean;
  prepaidDiscountRand?: number;
  status?: EntryStatus;
  overrideFeeRand?: number | null;
}): number {
  if (params.overrideFeeRand != null && Number.isFinite(params.overrideFeeRand)) {
    return clampFeeRand(params.overrideFeeRand);
  }

  const status = params.status ?? "PLAYING";
  if (status === "SPONSORED" || status === "FREE" || status === "NO_SHOW") {
    return 0;
  }

  const code = params.categoryCode.trim().toUpperCase();
  if (code === "NONE" || code === "GEEN") {
    return 0;
  }

  const green = Math.round(params.greenFeeRand);
  const competition = params.inCompetition
    ? Math.round(params.competitionFeeRand)
    : 0;
  const prepaidOff = params.prepaid
    ? Math.round(params.prepaidDiscountRand ?? DEFAULT_PREPAID_DISCOUNT_RAND)
    : 0;
  return clampFeeRand(green + competition - prepaidOff);
}

export function prizeCount(
  competitionPlayers: number,
  settings: PrizeSettings = {},
): number {
  const n = Math.max(0, Math.floor(competitionPlayers));
  if (n === 0) return 0;
  const percent = settings.prizePercent ?? DEFAULT_PRIZE_PERCENT;
  const max = settings.maxPrizeCount ?? DEFAULT_MAX_PRIZE_COUNT;
  return Math.min(max, Math.ceil((n * percent) / 100));
}

export function prizePoolRand(
  competitionPlayers: number,
  settings: PrizeSettings = {},
): number {
  const n = Math.max(0, Math.floor(competitionPlayers));
  const per = settings.prizePerPlayerRand ?? DEFAULT_PRIZE_PER_PLAYER_RAND;
  return floorToMultiple(n * per, 10);
}

export function meatPrizePoolRand(
  competitionPlayers: number,
  settings: PrizeSettings = {},
): number {
  const n = Math.max(0, Math.floor(competitionPlayers));
  const per = settings.meatPrizePerPlayerRand ?? DEFAULT_MEAT_PRIZE_PER_PLAYER_RAND;
  return floorToMultiple(n * per, 10);
}

export function spog2PoolRand(
  competitionPlayers: number,
  settings: PrizeSettings = {},
): number {
  const n = Math.max(0, Math.floor(competitionPlayers));
  const per = settings.spog2PerPlayerRand ?? DEFAULT_SPOG2_PER_PLAYER_RAND;
  return n * per;
}

/** Linear weights P..1, each award rounded down to R10. */
export function prizeAwardRand(
  place: number,
  prizeCountValue: number,
  poolRand: number,
): number {
  if (place < 1 || prizeCountValue < 1 || place > prizeCountValue) return 0;
  const weight = prizeCountValue - place + 1;
  return floorToMultiple(
    (2 * poolRand * weight) / (prizeCountValue * (prizeCountValue + 1)),
    10,
  );
}

export function prizeAwardsRand(
  competitionPlayers: number,
  settings: PrizeSettings = {},
): number[] {
  const count = prizeCount(competitionPlayers, settings);
  const pool = prizePoolRand(competitionPlayers, settings);
  return Array.from({ length: count }, (_, i) =>
    prizeAwardRand(i + 1, count, pool),
  );
}

export function competitionSplit(competitionPlayers: number, settings: PrizeSettings = {}) {
  const n = Math.max(0, Math.floor(competitionPlayers));
  const prizes = prizePoolRand(n, settings);
  const meatPrizes = meatPrizePoolRand(n, settings);
  const spog2 = spog2PoolRand(n, settings);
  const count = prizeCount(n, settings);
  const awards = prizeAwardsRand(n, settings);
  const awarded = awards.reduce((sum, amount) => sum + amount, 0);
  return {
    competitionPlayers: n,
    prizePoolRand: prizes,
    meatPrizePoolRand: meatPrizes,
    spog2Rand: spog2,
    prizeCount: count,
    awards,
    undistributedPrizeRand: prizes - awarded,
  };
}

export function expectedNetPoints(
  handicap: number,
  grossStrokes: number,
  par = COURSE_PAR,
): number {
  return handicap - (grossStrokes - par) + 36;
}

export function scoreCheckLabel(params: {
  handicap: number | null | undefined;
  grossStrokes: number | null | undefined;
  netPoints: number | null | undefined;
}): "OK" | "CHECK" | "—" {
  if (
    params.handicap == null ||
    params.grossStrokes == null ||
    params.netPoints == null
  ) {
    return "—";
  }
  return expectedNetPoints(params.handicap, params.grossStrokes) === params.netPoints
    ? "OK"
    : "CHECK";
}

export type RankablePlayer = {
  id: string;
  playerName: string;
  partnerName?: string | null;
  handicap: number | null;
  netPoints: number | null;
};

/** Net points descending, then handicap ascending. Missing scores sort last. */
export function rankIndividuals<T extends RankablePlayer>(players: T[]): T[] {
  return [...players].sort((a, b) => {
    const aScore = a.netPoints;
    const bScore = b.netPoints;
    if (aScore == null && bScore == null) {
      return (a.handicap ?? 99) - (b.handicap ?? 99);
    }
    if (aScore == null) return 1;
    if (bScore == null) return -1;
    if (bScore !== aScore) return bScore - aScore;
    return (a.handicap ?? 99) - (b.handicap ?? 99);
  });
}

export type RankablePair = {
  id: string;
  playerNames: string;
  handicap: number | null;
  score: number | null;
};

export function rankPairs<T extends RankablePair>(pairs: T[]): T[] {
  return [...pairs].sort((a, b) => {
    if (a.score == null && b.score == null) {
      return (a.handicap ?? 99) - (b.handicap ?? 99);
    }
    if (a.score == null) return 1;
    if (b.score == null) return -1;
    if (b.score !== a.score) return b.score - a.score;
    return (a.handicap ?? 99) - (b.handicap ?? 99);
  });
}

export function cashCountTotalRand(count: {
  r200: number;
  r100: number;
  r50: number;
  r20: number;
  r10: number;
  coinsRand: number;
}): number {
  return (
    count.r200 * 200 +
    count.r100 * 100 +
    count.r50 * 50 +
    count.r20 * 20 +
    count.r10 * 10 +
    count.coinsRand
  );
}

export type CashUpInput = {
  feesChargedRand: number;
  cashReceivedRand: number;
  cardReceivedRand: number;
  snapscanReceivedRand: number;
  eftReceivedRand: number;
  payoutsRand: number;
  refundsRand: number;
  countedCashRand: number;
};

export type CashUpResult = CashUpInput & {
  receivedRand: number;
  outstandingRand: number;
  expectedCashRand: number;
  differenceRand: number;
};

/**
 * Expected cash = cash received − cash payouts − cash refunds.
 * Meat-day (vleisdag) is a bookkeeping figure only and does not change cash.
 * Unpaid fees stay outstanding and are not treated as cash.
 */
export function computeCashUp(input: CashUpInput): CashUpResult {
  const receivedRand =
    input.cashReceivedRand +
    input.cardReceivedRand +
    input.snapscanReceivedRand +
    input.eftReceivedRand;
  const expectedCashRand =
    input.cashReceivedRand - input.payoutsRand - input.refundsRand;
  return {
    ...input,
    receivedRand,
    outstandingRand: input.feesChargedRand - receivedRand,
    expectedCashRand,
    differenceRand: input.countedCashRand - expectedCashRand,
  };
}

/**
 * Sheet-style cash-up used by the 26 Dec sponsored-day example:
 * expected cash = fees − payouts − card, when every fee was recorded as received.
 */
export function sheetStyleExpectedCashRand(params: {
  feesRand: number;
  payoutsRand: number;
  cardRand: number;
}): number {
  return params.feesRand - params.payoutsRand - params.cardRand;
}

/** Bookkeeping amount to record when the meat-day toggle is on. Does not affect cash. */
export function meatBookkeepingRand(params: {
  meatDayEnabled: boolean;
  payingCompetitionPlayers: number;
  meatContributionRand: number;
}): number {
  if (!params.meatDayEnabled) return 0;
  return (
    Math.max(0, Math.floor(params.payingCompetitionPlayers)) *
    Math.max(0, Math.round(params.meatContributionRand))
  );
}

/** @deprecated Use meatBookkeepingRand. Kept so older imports still resolve. */
export const meatDeductionRand = meatBookkeepingRand;

/**
 * Default Saturday fee category for a booked place.
 * Unmatched visitors default to member's guest; admin can still change it.
 */
export function defaultSaturdayCategory(params: {
  isJunior?: boolean | null;
  isMember?: boolean | null;
  visitorFromOtherClub?: boolean | null;
  matchedClubPlayer?: boolean | null;
}): string {
  if (params.isJunior) return "STUDENT";
  if (params.isMember || params.matchedClubPlayer) return "LID";
  if (params.visitorFromOtherClub) return "AFFILIATED";
  return "GUEST";
}

export function formatRand(amount: number): string {
  const n = Math.round(amount);
  const sign = n < 0 ? "-" : "";
  return `${sign}R${Math.abs(n).toLocaleString("en-ZA")}`;
}

export function isSaturdayInClubTz(
  date: Date,
  timeZone = "Africa/Johannesburg",
): boolean {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(date);
  return weekday === "Sat";
}

export function isNormalSaturdayDay(params: {
  date: Date;
  sponsor?: string | null;
  timeZone?: string;
}): boolean {
  return (
    isSaturdayInClubTz(params.date, params.timeZone) &&
    !params.sponsor?.trim()
  );
}
