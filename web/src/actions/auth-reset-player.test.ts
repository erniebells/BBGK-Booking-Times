import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { compare } from "bcryptjs";

vi.mock("next-auth", () => ({
  AuthError: class AuthError extends Error {
    type = "AuthError";
  },
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock("@/lib/audit", () => ({
  writeAudit: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  consumeRateLimit: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import {
  adminResetPlayerProfile,
  adminResetPlayerProfileAction,
} from "./auth";

const authMock = auth as ReturnType<typeof vi.fn>;
const findUnique = prisma.user.findUnique as ReturnType<typeof vi.fn>;
const update = prisma.user.update as ReturnType<typeof vi.fn>;
const auditMock = writeAudit as ReturnType<typeof vi.fn>;

describe("adminResetPlayerProfile", () => {
  const prevInitial = process.env.INITIAL_MEMBER_PASSWORD;

  beforeEach(() => {
    authMock.mockReset();
    findUnique.mockReset();
    update.mockReset();
    auditMock.mockReset();
    process.env.INITIAL_MEMBER_PASSWORD = "BBGK2026";
    authMock.mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN" },
    });
    findUnique.mockResolvedValue({
      id: "player-1",
      role: "MEMBER",
      email: "member@demo.golf",
      name: "Member",
    });
    update.mockImplementation(async ({ data }: { data: unknown }) => ({
      id: "player-1",
      ...(data as object),
    }));
  });

  afterEach(() => {
    if (prevInitial === undefined) delete process.env.INITIAL_MEMBER_PASSWORD;
    else process.env.INITIAL_MEMBER_PASSWORD = prevInitial;
  });

  it("rejects non-admin sessions", async () => {
    authMock.mockResolvedValue({ user: { id: "p1", role: "MEMBER" } });
    const result = await adminResetPlayerProfile("player-1");
    expect(result).toEqual({ ok: false, error: "Admin only." });
    expect(update).not.toHaveBeenCalled();
  });

  it("hashes normalizeEnvSecret club password (quoted .env)", async () => {
    process.env.INITIAL_MEMBER_PASSWORD = '"BBGK2026"';
    const result = await adminResetPlayerProfile("player-1");
    expect(result.ok).toBe(true);
    expect(update).toHaveBeenCalledOnce();
    const data = update.mock.calls[0][0].data as {
      passwordHash: string;
      profileComplete: boolean;
      idNumberHash: null;
      idLastFour: null;
    };
    expect(data.profileComplete).toBe(false);
    expect(data.idNumberHash).toBeNull();
    expect(data.idLastFour).toBeNull();
    expect(await compare("BBGK2026", data.passwordHash)).toBe(true);
    expect(await compare('"BBGK2026"', data.passwordHash)).toBe(false);
  });

  it("adminResetPlayerProfileAction reads userId from FormData", async () => {
    const fd = new FormData();
    fd.set("userId", "player-1");
    const result = await adminResetPlayerProfileAction(null, fd);
    expect(result.ok).toBe(true);
    expect(findUnique).toHaveBeenCalledWith({ where: { id: "player-1" } });
  });

  it("adminResetPlayerProfileAction requires userId", async () => {
    const result = await adminResetPlayerProfileAction(null, new FormData());
    expect(result).toEqual({ ok: false, error: "Missing player id." });
  });
});
