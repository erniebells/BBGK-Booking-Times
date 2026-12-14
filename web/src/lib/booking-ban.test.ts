import { describe, expect, it, vi, beforeEach } from "vitest";
import { AccountStatus, Role } from "@prisma/client";

vi.mock("./prisma", () => ({
  prisma: {
    user: {
      findMany: vi.fn(),
    },
  },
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

import { prisma } from "./prisma";
import { assertPlayerNameNotBanned, BookingError } from "./booking";

const findMany = prisma.user.findMany as ReturnType<typeof vi.fn>;

describe("assertPlayerNameNotBanned", () => {
  beforeEach(() => {
    findMany.mockReset();
  });

  it("allows names that are not banned", async () => {
    findMany.mockResolvedValue([{ name: "Other Person" }]);
    await expect(assertPlayerNameNotBanned("Ernest Roux")).resolves.toBeUndefined();
  });

  it("blocks normalized match to a DISABLED playing name", async () => {
    findMany.mockResolvedValue([{ name: "Ernest  Roux" }]);
    await expect(assertPlayerNameNotBanned("ernest roux")).rejects.toBeInstanceOf(
      BookingError,
    );
    await expect(assertPlayerNameNotBanned("ernest roux")).rejects.toThrow(
      /banned/i,
    );
    expect(findMany).toHaveBeenCalledWith({
      where: { status: AccountStatus.DISABLED, role: { not: Role.ADMIN } },
      select: { name: true },
    });
  });
});
