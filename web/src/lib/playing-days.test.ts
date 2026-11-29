import { describe, expect, it } from "vitest";
import { clubTodayDate, isPlayingDayPast } from "./playing-days";
import { parseClubDateInput } from "./slots";

describe("clubTodayDate / isPlayingDayPast", () => {
  it("treats noon-UTC club today as not past", () => {
    const now = new Date("2026-11-29T10:00:00.000Z"); // 12:00 SAST
    const today = clubTodayDate(now, "Africa/Johannesburg");
    expect(isPlayingDayPast(today, now, "Africa/Johannesburg")).toBe(false);
  });

  it("marks yesterday as past", () => {
    const now = new Date("2026-11-29T10:00:00.000Z");
    const yesterday = parseClubDateInput("2026-11-28");
    expect(isPlayingDayPast(yesterday, now, "Africa/Johannesburg")).toBe(true);
  });

  it("marks tomorrow as not past", () => {
    const now = new Date("2026-11-29T10:00:00.000Z");
    const tomorrow = parseClubDateInput("2026-11-30");
    expect(isPlayingDayPast(tomorrow, now, "Africa/Johannesburg")).toBe(false);
  });
});
