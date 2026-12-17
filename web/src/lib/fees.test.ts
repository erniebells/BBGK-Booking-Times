import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREPAID_MEMBER_NAMES,
  FEE_AMOUNTS,
  feeForPlayer,
  formatFeeDisplayLines,
  isPrepaidPlayerName,
  parsePrepaidMemberNames,
  ratesForDayType,
} from "./fees";

describe("parsePrepaidMemberNames", () => {
  it("defaults when blank", () => {
    expect(parsePrepaidMemberNames("")).toEqual([
      ...DEFAULT_PREPAID_MEMBER_NAMES,
    ]);
    expect(parsePrepaidMemberNames(null)).toEqual([
      ...DEFAULT_PREPAID_MEMBER_NAMES,
    ]);
  });

  it("splits on commas and trims spacing", () => {
    expect(parsePrepaidMemberNames("  Jarno ,  Irmadel ,Oeloff")).toEqual([
      "Jarno",
      "Irmadel",
      "Oeloff",
    ]);
  });
});

describe("isPrepaidPlayerName", () => {
  const list = [...DEFAULT_PREPAID_MEMBER_NAMES];

  it("matches case and spacing flexibly", () => {
    expect(isPrepaidPlayerName("jarno", list)).toBe(true);
    expect(isPrepaidPlayerName("  IRMADEL ", list)).toBe(true);
    expect(isPrepaidPlayerName(" oeloff ", list)).toBe(true);
    expect(isPrepaidPlayerName("Heinie", list)).toBe(true);
    expect(isPrepaidPlayerName("Someone Else", list)).toBe(false);
  });
});

describe("ratesForDayType", () => {
  it("normal club day", () => {
    const r = ratesForDayType("NORMAL");
    expect(r.member).toBe(160);
    expect(r.guest).toBe(170);
    expect(r.junior).toBe(50);
    expect(r.prepaid).toBeNull();
  });

  it("normal Saturday prepaid R50", () => {
    const r = ratesForDayType("NORMAL_SATURDAY");
    expect(r.member).toBe(160);
    expect(r.guest).toBe(170);
    expect(r.prepaid).toBe(FEE_AMOUNTS.prepaidNormalSaturday);
  });

  it("sponsor Saturday prepaid R70 / others R180", () => {
    const r = ratesForDayType("SPONSOR_SATURDAY");
    expect(r.member).toBe(180);
    expect(r.guest).toBe(190);
    expect(r.prepaid).toBe(FEE_AMOUNTS.prepaidSponsorSaturday);
  });

  it("competition everyone R180", () => {
    const r = ratesForDayType("TOURNAMENT");
    expect(r.member).toBe(180);
    expect(r.guest).toBe(190);
    expect(r.prepaid).toBeNull();
  });
});

describe("feeForPlayer", () => {
  it("prepaid on normal Saturday", () => {
    expect(
      feeForPlayer({ dayType: "NORMAL_SATURDAY", playerName: "Jarno" }),
    ).toBe(50);
    expect(
      feeForPlayer({ dayType: "SPONSOR_SATURDAY", playerName: " oeloff " }),
    ).toBe(70);
  });

  it("guests and juniors", () => {
    expect(
      feeForPlayer({
        dayType: "NORMAL",
        playerName: "Guest",
        category: "guest",
      }),
    ).toBe(170);
    expect(
      feeForPlayer({
        dayType: "TOURNAMENT",
        playerName: "Kid",
        category: "junior",
      }),
    ).toBe(50);
  });
});

describe("formatFeeDisplayLines", () => {
  it("includes prepaid line on Saturdays", () => {
    const lines = formatFeeDisplayLines(ratesForDayType("NORMAL_SATURDAY"));
    expect(lines[0]).toMatch(/Normal Saturday/);
    expect(lines[0]).toMatch(/R160/);
    expect(lines[1]).toMatch(/Prepaid.*R50/);
    expect(lines[1]).toMatch(/Jarno/);
  });

  it("competition has no prepaid line", () => {
    const lines = formatFeeDisplayLines(ratesForDayType("TOURNAMENT"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/Competition/);
    expect(lines[0]).toMatch(/R180/);
  });
});
