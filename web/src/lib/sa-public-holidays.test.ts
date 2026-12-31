import { describe, expect, it } from "vitest";
import {
  easterSundayIso,
  formatDateWithHoliday,
  publicHolidayLabel,
  southAfricanPublicHolidays,
} from "./sa-public-holidays";

describe("South African public holidays", () => {
  it("computes Easter for 2026 and 2027", () => {
    expect(easterSundayIso(2026)).toBe("2026-04-05");
    expect(easterSundayIso(2027)).toBe("2027-03-28");
  });

  it("lists 2026 holidays, including the Women's Day Monday observance", () => {
    const holidays = southAfricanPublicHolidays(2026);
    expect(holidays).toEqual(
      expect.arrayContaining([
        { date: "2026-01-01", name: "New Year's Day", observed: false },
        { date: "2026-04-03", name: "Good Friday", observed: false },
        { date: "2026-04-06", name: "Family Day", observed: false },
        { date: "2026-08-09", name: "National Women's Day", observed: false },
        { date: "2026-08-10", name: "National Women's Day", observed: true },
        { date: "2026-12-25", name: "Christmas Day", observed: false },
      ]),
    );
    expect(publicHolidayLabel("2026-08-10")).toBe(
      "National Women's Day (observed)",
    );
  });

  it("lists 2027 holidays, including Sunday observances", () => {
    expect(publicHolidayLabel("2027-01-01")).toBe("New Year's Day");
    expect(publicHolidayLabel("2027-03-21")).toBe("Human Rights Day");
    expect(publicHolidayLabel("2027-03-22")).toBe(
      "Human Rights Day (observed)",
    );
    expect(publicHolidayLabel("2027-03-26")).toBe("Good Friday");
    expect(publicHolidayLabel("2027-03-29")).toBe("Family Day");
    expect(publicHolidayLabel("2027-12-26")).toBe("Day of Goodwill");
    expect(publicHolidayLabel("2027-12-27")).toBe("Day of Goodwill (observed)");
    expect(publicHolidayLabel("2027-01-02")).toBeNull();
  });

  it("appends the holiday name to a formatted date", () => {
    expect(
      formatDateWithHoliday("Friday, 1 January 2027", "2027-01-01"),
    ).toBe("Friday, 1 January 2027 — New Year's Day");
    expect(formatDateWithHoliday("Saturday, 2 January 2027", "2027-01-02")).toBe(
      "Saturday, 2 January 2027",
    );
  });
});
