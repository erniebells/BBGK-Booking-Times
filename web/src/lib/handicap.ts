import { decimalToNumber } from "./playing-day-settings";

export type CourseRatings = {
  courseRating: number;
  slopeRating: number;
  par: number;
};

export type ClubCourseRatings = {
  menYellow: CourseRatings;
  menRed: CourseRatings;
  womenYellow: CourseRatings;
  womenRed: CourseRatings;
};

export type GenderCode = "MALE" | "FEMALE" | null | undefined;

/** WHS: nearest whole number; .5 rounds away from zero. */
export function roundHandicap(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

export function toHandicapNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = decimalToNumber(value);
  return Number.isFinite(n) ? n : null;
}

export function formatHandicapIndex(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toFixed(1);
}

export function formatHiLabel(value: number | null | undefined): string {
  return `HI ${formatHandicapIndex(value)}`;
}

export function formatPhLabel(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return String(value);
}

/**
 * Course Handicap = HI × (Slope / 113) + (CR − Par).
 * 9-hole ratings stay on the stored 9-hole scale; this club stores 18-hole figures.
 */
export function courseHandicap(
  handicapIndex: number,
  ratings: CourseRatings,
): number {
  return (
    handicapIndex * (ratings.slopeRating / 113) +
    (ratings.courseRating - ratings.par)
  );
}

export function playingHandicap(
  handicapIndex: number,
  ratings: CourseRatings,
  allowancePercent: number,
): number {
  return roundHandicap(
    courseHandicap(handicapIndex, ratings) * (allowancePercent / 100),
  );
}

export function ratingsForTee(
  club: ClubCourseRatings,
  tee: "yellow" | "red",
  gender: GenderCode,
): CourseRatings {
  if (gender === "FEMALE") {
    return tee === "yellow" ? club.womenYellow : club.womenRed;
  }
  return tee === "yellow" ? club.menYellow : club.menRed;
}

export function computePlayingHandicaps(params: {
  handicapIndex: number;
  allowancePercent: number;
  ratings: ClubCourseRatings;
  gender?: GenderCode;
}): { yellow: number; red: number } {
  return {
    yellow: playingHandicap(
      params.handicapIndex,
      ratingsForTee(params.ratings, "yellow", params.gender),
      params.allowancePercent,
    ),
    red: playingHandicap(
      params.handicapIndex,
      ratingsForTee(params.ratings, "red", params.gender),
      params.allowancePercent,
    ),
  };
}

/** Reverse a playing handicap on this course back to a Handicap Index. */
export function handicapIndexFromPlayingHandicap(params: {
  playingHandicap: number;
  allowancePercent: number;
  ratings: CourseRatings;
}): number {
  const allowance = params.allowancePercent / 100;
  const courseH =
    allowance === 0 ? params.playingHandicap : params.playingHandicap / allowance;
  const hi =
    ((courseH - (params.ratings.courseRating - params.ratings.par)) * 113) /
    params.ratings.slopeRating;
  return Math.round(hi * 10) / 10;
}

export function clubRatingsFromSettings(settings: {
  yellowCourseRating?: unknown;
  yellowSlopeRating?: number | null;
  yellowPar?: number | null;
  redCourseRating?: unknown;
  redSlopeRating?: number | null;
  redPar?: number | null;
  womenYellowCourseRating?: unknown;
  womenYellowSlopeRating?: number | null;
  womenYellowPar?: number | null;
  womenRedCourseRating?: unknown;
  womenRedSlopeRating?: number | null;
  womenRedPar?: number | null;
}): ClubCourseRatings {
  return {
    menYellow: {
      courseRating: toHandicapNumber(settings.yellowCourseRating) ?? 71.2,
      slopeRating: settings.yellowSlopeRating ?? 134,
      par: settings.yellowPar ?? 72,
    },
    menRed: {
      courseRating: toHandicapNumber(settings.redCourseRating) ?? 67.4,
      slopeRating: settings.redSlopeRating ?? 115,
      par: settings.redPar ?? 72,
    },
    womenYellow: {
      courseRating: toHandicapNumber(settings.womenYellowCourseRating) ?? 78.0,
      slopeRating: settings.womenYellowSlopeRating ?? 146,
      par: settings.womenYellowPar ?? 72,
    },
    womenRed: {
      courseRating: toHandicapNumber(settings.womenRedCourseRating) ?? 72.7,
      slopeRating: settings.womenRedSlopeRating ?? 127,
      par: settings.womenRedPar ?? 72,
    },
  };
}

export function parseHandicapIndexInput(raw: string): number | null {
  const value = raw.trim().replace(",", ".");
  if (!value) return null;
  if (!/^[+-]?\d+(\.\d)?$/.test(value)) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < -10 || n > 54) return null;
  return Math.round(n * 10) / 10;
}
