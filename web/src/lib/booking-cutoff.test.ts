import { describe, expect, it, vi } from "vitest";

vi.mock("./prisma", () => ({
  prisma: {},
}));

vi.mock("./audit", () => ({
  writeAudit: vi.fn(),
}));

vi.mock("./notify", () => ({
  notifyAdminBookingAlert: vi.fn(),
}));

vi.mock("./club", () => ({
  getClubSettings: vi.fn(),
}));

import {
  MEMBER_MAX_PLAYERS_PER_DAY,
  memberChangeCutoffAt,
  memberMayChangeUntilCutoff,
} from "./booking";
import { parseClubDateInput } from "./slots";

describe("memberMayChangeUntilCutoff", () => {
  // Playing days are stored as noon UTC of the sheet calendar date.
  const sheetDate = parseClubDateInput("2026-12-26");
  // 17:00 Africa/Johannesburg on 25 Dec 2026 = 15:00 UTC.
  const cutoff = new Date("2026-12-25T15:00:00.000Z");

  it("uses 17:00 SAST on the calendar day before the tee-sheet date", () => {
    expect(memberChangeCutoffAt(sheetDate).toISOString()).toBe(
      cutoff.toISOString(),
    );
  });

  it("allows a member change or delete before 17:00 the day before", () => {
    expect(
      memberMayChangeUntilCutoff(
        sheetDate,
        new Date("2026-12-25T14:59:59.000Z"),
      ),
    ).toBe(true);
    expect(
      memberMayChangeUntilCutoff(
        sheetDate,
        new Date("2026-12-24T10:00:00.000Z"),
      ),
    ).toBe(true);
  });

  it("closes the window at 17:00 the day before, including on tee-sheet morning", () => {
    expect(memberMayChangeUntilCutoff(sheetDate, cutoff)).toBe(false);
    expect(
      memberMayChangeUntilCutoff(
        sheetDate,
        new Date("2026-12-26T05:00:00.000Z"),
      ),
    ).toBe(false);
  });

  it("keeps the eight-player day cap", () => {
    expect(MEMBER_MAX_PLAYERS_PER_DAY).toBe(8);
  });
});
