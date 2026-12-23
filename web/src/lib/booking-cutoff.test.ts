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
  memberMayChangeUntilTeeOff,
} from "./booking";

describe("memberMayChangeUntilTeeOff", () => {
  const teeOff = new Date("2026-12-26T07:30:00.000Z");

  it("allows a member change before that slot's tee-off", () => {
    const twelveHoursBefore = new Date(teeOff.getTime() - 12 * 60 * 60 * 1000);
    expect(memberMayChangeUntilTeeOff(teeOff, twelveHoursBefore)).toBe(true);
    expect(
      memberMayChangeUntilTeeOff(teeOff, new Date(teeOff.getTime() - 1)),
    ).toBe(true);
  });

  it("closes the member change window at tee-off", () => {
    expect(memberMayChangeUntilTeeOff(teeOff, teeOff)).toBe(false);
    expect(
      memberMayChangeUntilTeeOff(teeOff, new Date(teeOff.getTime() + 1)),
    ).toBe(false);
  });

  it("keeps the eight-player day cap", () => {
    expect(MEMBER_MAX_PLAYERS_PER_DAY).toBe(8);
  });
});
