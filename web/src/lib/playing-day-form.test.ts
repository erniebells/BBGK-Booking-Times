import { describe, expect, it } from "vitest";
import {
  clubDateFieldError,
  slotCountFieldError,
  teeTimeFieldError,
} from "./playing-day-form";

describe("clubDateFieldError", () => {
  it("allows any real calendar date, not only Saturdays", () => {
    expect(clubDateFieldError("2026-12-19")).toBeNull(); // Saturday
    expect(clubDateFieldError("2026-12-23")).toBeNull(); // Wednesday
    expect(clubDateFieldError("2026-12-25")).toBeNull(); // Friday
  });

  it("asks for a date when empty and a valid calendar date when bad", () => {
    expect(clubDateFieldError("")).toBe("Enter a date.");
    expect(clubDateFieldError("2026-02-31")).toBe("Enter a valid calendar date.");
    expect(clubDateFieldError("not-a-date")).toBe("Enter a valid calendar date.");
  });
});

describe("teeTimeFieldError / slotCountFieldError", () => {
  it("keeps existing HH:MM and slot-count rules", () => {
    expect(teeTimeFieldError("07:00", "First start time")).toBeNull();
    expect(teeTimeFieldError("7am", "First start time")).toMatch(/HH:MM/);
    expect(slotCountFieldError("12")).toBeNull();
    expect(slotCountFieldError("0")).toMatch(/1 and 80/);
  });
});
