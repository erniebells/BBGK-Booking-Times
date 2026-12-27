import { describe, expect, it } from "vitest";
import {
  clubRatingsFromSettings,
  computePlayingHandicaps,
  courseHandicap,
  formatHandicapIndex,
  handicapIndexFromPlayingHandicap,
  parseHandicapIndexInput,
  playingHandicap,
  roundHandicap,
} from "./handicap";

const club = clubRatingsFromSettings({
  yellowCourseRating: 71.2,
  yellowSlopeRating: 134,
  yellowPar: 72,
  redCourseRating: 67.4,
  redSlopeRating: 115,
  redPar: 72,
  womenYellowCourseRating: 78.0,
  womenYellowSlopeRating: 146,
  womenYellowPar: 72,
  womenRedCourseRating: 72.7,
  womenRedSlopeRating: 127,
  womenRedPar: 72,
});

describe("roundHandicap", () => {
  it("rounds .5 away from zero", () => {
    expect(roundHandicap(1.5)).toBe(2);
    expect(roundHandicap(-1.5)).toBe(-2);
    expect(roundHandicap(1.4)).toBe(1);
  });
});

describe("WHS playing handicaps", () => {
  it("matches stored Boggoms yellow and red figures at 85%", () => {
    expect(
      computePlayingHandicaps({
        handicapIndex: 20.5,
        allowancePercent: 85,
        ratings: club,
        gender: "MALE",
      }),
    ).toEqual({ yellow: 20, red: 14 });
    expect(
      computePlayingHandicaps({
        handicapIndex: 2.7,
        allowancePercent: 85,
        ratings: club,
        gender: "MALE",
      }),
    ).toEqual({ yellow: 2, red: -2 });
    expect(
      computePlayingHandicaps({
        handicapIndex: 26.0,
        allowancePercent: 85,
        ratings: club,
        gender: "MALE",
      }),
    ).toEqual({ yellow: 26, red: 19 });
  });

  it("uses Course Handicap times the allowance", () => {
    const ch = courseHandicap(12.6, club.menYellow);
    expect(playingHandicap(12.6, club.menYellow, 100)).toBe(roundHandicap(ch));
  });

  it("calculates yellow and red playing handicaps cleanly at 10%", () => {
    const hi = 20.5;
    const yellow = playingHandicap(hi, club.menYellow, 10);
    const red = playingHandicap(hi, club.menRed, 10);
    expect(yellow).toBe(roundHandicap(courseHandicap(hi, club.menYellow) * 0.1));
    expect(red).toBe(roundHandicap(courseHandicap(hi, club.menRed) * 0.1));
    expect(
      computePlayingHandicaps({
        handicapIndex: hi,
        allowancePercent: 10,
        ratings: club,
        gender: "MALE",
      }),
    ).toEqual({ yellow, red });
    expect(yellow).toBeGreaterThanOrEqual(0);
    expect(red).toBeGreaterThanOrEqual(0);
  });

  it("reverses a yellow playing handicap back to an index", () => {
    const hi = handicapIndexFromPlayingHandicap({
      playingHandicap: 20,
      allowancePercent: 85,
      ratings: club.menYellow,
    });
    expect(hi).toBeGreaterThan(19);
    expect(hi).toBeLessThan(22);
  });
});

describe("parseHandicapIndexInput", () => {
  it("accepts one decimal and rejects junk", () => {
    expect(parseHandicapIndexInput("12.6")).toBe(12.6);
    expect(parseHandicapIndexInput("12,6")).toBe(12.6);
    expect(parseHandicapIndexInput("")).toBeNull();
    expect(parseHandicapIndexInput("12.66")).toBeNull();
    expect(formatHandicapIndex(12.6)).toBe("12.6");
  });
});
