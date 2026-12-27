import { describe, expect, it } from "vitest";
import {
  HANDICAP_ALLOWANCE_PERCENTS,
  MAX_HANDICAP_ALLOWANCE_PERCENT,
  MIN_HANDICAP_ALLOWANCE_PERCENT,
  csvPlayingHandicapValue,
  defaultEntryFeeRand,
  entryFeeDisplayLines,
  prepaidFeeRand,
  parseEntryFeeRand,
  parseHandicapAllowance,
  parseShowPlayingHandicapsFlag,
  parseTeamPlayerCount,
  saturdayCompetitionFeeLines,
  sheetNameIsCustom,
  sheetShowsPlayingHandicaps,
} from "./playing-day-settings";

describe("playing day settings", () => {
  it("allows team sizes 1, 2, and 4 only", () => {
    expect(parseTeamPlayerCount("1")).toBe(1);
    expect(parseTeamPlayerCount("2")).toBe(2);
    expect(parseTeamPlayerCount("4")).toBe(4);
    expect(parseTeamPlayerCount("3")).toBeNull();
  });

  it("accepts handicap allowance in 5% steps", () => {
    expect(HANDICAP_ALLOWANCE_PERCENTS).toContain(85);
    expect(parseHandicapAllowance("85")).toBe(85);
    expect(parseHandicapAllowance("87")).toBeNull();
  });

  it("allows handicap allowance down to 10% and rejects values below that", () => {
    expect(MIN_HANDICAP_ALLOWANCE_PERCENT).toBe(10);
    expect(MAX_HANDICAP_ALLOWANCE_PERCENT).toBe(100);
    expect(HANDICAP_ALLOWANCE_PERCENTS.at(-1)).toBe(10);
    expect(parseHandicapAllowance("10")).toBe(10);
    expect(parseHandicapAllowance("15")).toBe(15);
    expect(parseHandicapAllowance("100")).toBe(100);
    expect(parseHandicapAllowance("5")).toBeNull();
    expect(parseHandicapAllowance("9")).toBeNull();
    expect(parseHandicapAllowance("0")).toBeNull();
    expect(parseHandicapAllowance("105")).toBeNull();
  });

  it("defaults red/yellow playing handicaps on and can turn them off", () => {
    expect(sheetShowsPlayingHandicaps(undefined)).toBe(true);
    expect(sheetShowsPlayingHandicaps(true)).toBe(true);
    expect(sheetShowsPlayingHandicaps(false)).toBe(false);
    expect(parseShowPlayingHandicapsFlag("true")).toBe(true);
    expect(parseShowPlayingHandicapsFlag("false")).toBe(false);
    expect(parseShowPlayingHandicapsFlag("maybe")).toBeNull();
    expect(csvPlayingHandicapValue(true, 14)).toBe("14");
    expect(csvPlayingHandicapValue(true, null)).toBe("");
    expect(csvPlayingHandicapValue(false, 14)).toBe("");
    expect(csvPlayingHandicapValue(false, 8)).toBe("");
  });

  it("accepts whole-rand entry fees and rejects decimals", () => {
    expect(parseEntryFeeRand("160")).toBe(160);
    expect(parseEntryFeeRand("160.5")).toBeNull();
    expect(defaultEntryFeeRand(false)).toBe(160);
    expect(defaultEntryFeeRand(true)).toBe(160);
  });

  it("groups normal Saturday competition fees and keeps a sponsor amount", () => {
    expect(saturdayCompetitionFeeLines()).toEqual([
      "Members: R160",
      "Guest of a member: R170",
      "Student: R50",
      "Prepaid: R50",
      "South Cape affiliated: R180",
      "Visitor SAGU: R230",
      "Visitor Non-SAGU: R300",
    ]);
    expect(entryFeeDisplayLines(null, 160)).toEqual([
      "Normal Saturday competition",
      "Members: R160",
      "Guest of a member: R170",
      "Student: R50",
      "Prepaid: R50",
      "South Cape affiliated: R180",
      "Visitor SAGU: R230",
      "Visitor Non-SAGU: R300",
    ]);
    expect(prepaidFeeRand(180)).toBe(70);
    expect(entryFeeDisplayLines("Julyan", 180)).toEqual([
      "Entry fee: R180",
      "Prepaid: R70",
    ]);
  });

  it("treats a sheet name as custom only when it differs from the date", () => {
    expect(sheetNameIsCustom("Saturday IPS", "Sat 20 Dec 2026")).toBe(true);
    expect(sheetNameIsCustom("Sat 20 Dec 2026", "Sat 20 Dec 2026")).toBe(false);
    expect(sheetNameIsCustom("  ", "Sat 20 Dec 2026")).toBe(false);
  });
});
