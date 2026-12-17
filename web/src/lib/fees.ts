import type { PlayingDayType } from "@prisma/client";
import { normalizePlayerNameKey } from "./player-name";

/** Default prepaid names (competition fee only on Saturdays). */
export const DEFAULT_PREPAID_MEMBER_NAMES = [
  "Jarno",
  "Irma Dell",
  "Olof",
  "Heinie",
] as const;

/** Club green / competition fee amounts (ZAR). */
export const FEE_AMOUNTS = {
  /** Normal club day — member (R110 green + R50 competition). */
  normalClubMember: 160,
  /** Guest surcharge vs member for the same day type. */
  guestSurcharge: 10,
  /** Competition / sponsor Saturday — full rate for non-prepaid. */
  competitionOrSponsor: 180,
  /** Prepaid — normal Saturday competition only. */
  prepaidNormalSaturday: 50,
  /** Prepaid — sponsor Saturday competition only. */
  prepaidSponsorSaturday: 70,
  /** Juniors — competition only. */
  junior: 50,
} as const;

export const PLAYING_DAY_TYPE_OPTIONS: {
  value: PlayingDayType;
  label: string;
}[] = [
  { value: "NORMAL", label: "Normal club day" },
  { value: "NORMAL_SATURDAY", label: "Normal Saturday" },
  { value: "SPONSOR_SATURDAY", label: "Sponsor Saturday" },
  { value: "TOURNAMENT", label: "Competition" },
];

export function playingDayTypeLabel(type: PlayingDayType): string {
  return (
    PLAYING_DAY_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type
  );
}

/** Parse ClubSettings.prepaidMemberNames (comma / newline separated). */
export function parsePrepaidMemberNames(
  raw: string | null | undefined,
): string[] {
  if (!raw?.trim()) return [...DEFAULT_PREPAID_MEMBER_NAMES];
  const parts = raw
    .split(/[,;\n]+/)
    .map((s) => s.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  return parts.length > 0 ? parts : [...DEFAULT_PREPAID_MEMBER_NAMES];
}

/** Case/spacing-flexible match against the prepaid list. */
export function isPrepaidPlayerName(
  playerName: string,
  prepaidNames: string[],
): boolean {
  const key = normalizePlayerNameKey(playerName);
  if (!key) return false;
  return prepaidNames.some((n) => normalizePlayerNameKey(n) === key);
}

export type FeeCategory = "member" | "guest" | "junior" | "prepaid";

export type DayFeeRates = {
  dayType: PlayingDayType;
  dayTypeLabel: string;
  member: number;
  guest: number;
  junior: number;
  /** Present on Saturdays when prepaid pay competition only. */
  prepaid: number | null;
  prepaidNames: string[];
};

export function ratesForDayType(
  dayType: PlayingDayType,
  prepaidNames: string[] = [...DEFAULT_PREPAID_MEMBER_NAMES],
): DayFeeRates {
  const junior = FEE_AMOUNTS.junior;
  const names = prepaidNames.length
    ? prepaidNames
    : [...DEFAULT_PREPAID_MEMBER_NAMES];

  if (dayType === "NORMAL_SATURDAY") {
    const member = FEE_AMOUNTS.normalClubMember;
    return {
      dayType,
      dayTypeLabel: playingDayTypeLabel(dayType),
      member,
      guest: member + FEE_AMOUNTS.guestSurcharge,
      junior,
      prepaid: FEE_AMOUNTS.prepaidNormalSaturday,
      prepaidNames: names,
    };
  }

  if (dayType === "SPONSOR_SATURDAY") {
    const member = FEE_AMOUNTS.competitionOrSponsor;
    return {
      dayType,
      dayTypeLabel: playingDayTypeLabel(dayType),
      member,
      guest: member + FEE_AMOUNTS.guestSurcharge,
      junior,
      prepaid: FEE_AMOUNTS.prepaidSponsorSaturday,
      prepaidNames: names,
    };
  }

  if (dayType === "TOURNAMENT") {
    const member = FEE_AMOUNTS.competitionOrSponsor;
    return {
      dayType,
      dayTypeLabel: playingDayTypeLabel(dayType),
      member,
      guest: member + FEE_AMOUNTS.guestSurcharge,
      junior,
      prepaid: null,
      prepaidNames: names,
    };
  }

  // NORMAL — normal club day
  const member = FEE_AMOUNTS.normalClubMember;
  return {
    dayType,
    dayTypeLabel: playingDayTypeLabel(dayType),
    member,
    guest: member + FEE_AMOUNTS.guestSurcharge,
    junior,
    prepaid: null,
    prepaidNames: names,
  };
}

export function feeForPlayer(opts: {
  dayType: PlayingDayType;
  playerName: string;
  category?: FeeCategory;
  prepaidNames?: string[];
}): number {
  const prepaidNames = opts.prepaidNames ?? [...DEFAULT_PREPAID_MEMBER_NAMES];
  const rates = ratesForDayType(opts.dayType, prepaidNames);
  const category =
    opts.category ??
    (rates.prepaid != null &&
    isPrepaidPlayerName(opts.playerName, prepaidNames)
      ? "prepaid"
      : "member");

  switch (category) {
    case "junior":
      return rates.junior;
    case "guest":
      return rates.guest;
    case "prepaid":
      return rates.prepaid ?? rates.member;
    default:
      return rates.member;
  }
}

/** Short lines for the tee-sheet header / yellow bar. */
export function formatFeeDisplayLines(rates: DayFeeRates): string[] {
  const lines: string[] = [];

  if (rates.dayType === "TOURNAMENT") {
    lines.push(
      `Fees (${rates.dayTypeLabel}): Members R${rates.member} · Guests R${rates.guest} · Juniors R${rates.junior}`,
    );
    return lines;
  }

  if (rates.prepaid != null) {
    lines.push(
      `Fees (${rates.dayTypeLabel}): Members R${rates.member} · Guests R${rates.guest} · Juniors R${rates.junior}`,
    );
    lines.push(
      `Prepaid (comp only) R${rates.prepaid}: ${rates.prepaidNames.join(", ")}`,
    );
    return lines;
  }

  lines.push(
    `Fees (${rates.dayTypeLabel}): Members R${rates.member} (= R110 + R50 comp) · Guests R${rates.guest} · Juniors R${rates.junior}`,
  );
  return lines;
}
