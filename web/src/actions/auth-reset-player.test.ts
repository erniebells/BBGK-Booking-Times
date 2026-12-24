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
  adminBanPlayer,
  adminResetPlayerProfile,
  adminResetPlayerProfileAction,
  adminUnbanPlayer,
  adminUpdatePlayerProfileAction,
} from "./auth";
import { AccountStatus } from "@prisma/client";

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

describe("adminUpdatePlayerProfileAction", () => {
  beforeEach(() => {
    authMock.mockReset();
    findUnique.mockReset();
    update.mockReset();
    auditMock.mockReset();
    authMock.mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN" },
    });
    findUnique.mockImplementation(
      async ({ where }: { where: { id?: string; email?: string } }) => {
        if (where.id === "player-1") {
          return {
            id: "player-1",
            role: "MEMBER",
            email: "member@demo.golf",
            name: "Member",
            emailVerifiedAt: null,
          };
        }
        if (where.email === "member@demo.golf") {
          return {
            id: "player-1",
            role: "MEMBER",
            email: "member@demo.golf",
          };
        }
        if (where.email === "taken@demo.golf") {
          return {
            id: "other-1",
            role: "MEMBER",
            email: "taken@demo.golf",
          };
        }
        return null;
      },
    );
    update.mockImplementation(async ({ data }: { data: unknown }) => ({
      id: "player-1",
      ...(data as object),
    }));
  });

  function baseForm(overrides: Record<string, string> = {}) {
    const fd = new FormData();
    fd.set("userId", "player-1");
    fd.set("name", "Updated Name");
    fd.set("email", "member@demo.golf");
    fd.set("whatsapp", "+27821234567");
    for (const [k, v] of Object.entries(overrides)) fd.set(k, v);
    return fd;
  }

  it("rejects non-admin", async () => {
    authMock.mockResolvedValue({ user: { id: "p1", role: "MEMBER" } });
    const result = await adminUpdatePlayerProfileAction(null, baseForm());
    expect(result).toEqual({ ok: false, error: "Admin only." });
  });

  it("rejects local WhatsApp without +", async () => {
    const result = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ whatsapp: "0821234567" }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/\+/);
  });

  it("saves name/email/whatsapp without touching password when ID blank", async () => {
    const result = await adminUpdatePlayerProfileAction(null, baseForm());
    expect(result).toEqual({ ok: true, message: "Player details saved." });
    const data = update.mock.calls[0][0].data as Record<string, unknown>;
    expect(data.name).toBe("Updated Name");
    expect(data.email).toBe("member@demo.golf");
    expect(data.whatsapp).toBe("+27821234567");
    expect(data.phone).toBe("+27821234567");
    expect(data.hnaMembershipNumber).toBeNull();
    expect(data.homeClub).toBeNull();
    expect(data.passwordHash).toBeUndefined();
    expect(data.idNumberHash).toBeUndefined();
  });

  it("trims optional home club and accepts blank or no-home-club", async () => {
    const withClub = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ homeClub: "  Royal Cape  " }),
    );
    expect(withClub.ok).toBe(true);
    expect(update.mock.calls[0][0].data.homeClub).toBe("Royal Cape");

    update.mockClear();
    const blank = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ homeClub: "   " }),
    );
    expect(blank.ok).toBe(true);
    expect(update.mock.calls[0][0].data.homeClub).toBeNull();

    update.mockClear();
    const none = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ homeClub: "", noHomeClub: "on" }),
    );
    expect(none.ok).toBe(true);
    expect(update.mock.calls[0][0].data.homeClub).toBeNull();
  });

  it("trims optional HNA membership number and accepts blank", async () => {
    const withNumber = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ hnaMembershipNumber: "  HNA-12345  " }),
    );
    expect(withNumber.ok).toBe(true);
    expect(update.mock.calls[0][0].data.hnaMembershipNumber).toBe("HNA-12345");

    update.mockClear();
    const blank = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ hnaMembershipNumber: "   " }),
    );
    expect(blank.ok).toBe(true);
    expect(update.mock.calls[0][0].data.hnaMembershipNumber).toBeNull();
  });

  it("rejects email owned by another player", async () => {
    const result = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ email: "taken@demo.golf" }),
    );
    expect(result).toEqual({
      ok: false,
      error: "An account with that email already exists.",
    });
  });

  it("sets last-4 password when valid SA ID provided", async () => {
    const result = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ idNumber: "8001015009087" }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.message).toMatch(/last 4/i);
    }
    const data = update.mock.calls[0][0].data as {
      passwordHash: string;
      idLastFour: string;
      profileComplete: boolean;
    };
    expect(data.idLastFour).toBe("9087");
    expect(data.profileComplete).toBe(true);
    expect(await compare("9087", data.passwordHash)).toBe(true);
  });

  it("rejects invalid SA ID checksum", async () => {
    const result = await adminUpdatePlayerProfileAction(
      null,
      baseForm({ idNumber: "8001015009088" }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/checksum/i);
  });
});

describe("adminBanPlayer / adminUnbanPlayer", () => {
  beforeEach(() => {
    authMock.mockReset();
    findUnique.mockReset();
    update.mockReset();
    auditMock.mockReset();
    authMock.mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN" },
    });
  });

  it("bans an active member", async () => {
    findUnique.mockResolvedValue({
      id: "player-1",
      role: "MEMBER",
      email: "member@demo.golf",
      name: "Member",
      status: AccountStatus.ACTIVE,
    });
    update.mockResolvedValue({});
    const result = await adminBanPlayer("player-1");
    expect(result.ok).toBe(true);
    expect(update).toHaveBeenCalledWith({
      where: { id: "player-1" },
      data: { status: AccountStatus.DISABLED },
    });
    expect(auditMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: "player.ban" }),
    );
  });

  it("unbans a disabled member", async () => {
    findUnique.mockResolvedValue({
      id: "player-1",
      role: "MEMBER",
      email: "member@demo.golf",
      name: "Member",
      status: AccountStatus.DISABLED,
    });
    update.mockResolvedValue({});
    const result = await adminUnbanPlayer("player-1");
    expect(result.ok).toBe(true);
    expect(update).toHaveBeenCalledWith({
      where: { id: "player-1" },
      data: { status: AccountStatus.ACTIVE },
    });
  });

  it("rejects banning admin", async () => {
    findUnique.mockResolvedValue({
      id: "admin-1",
      role: "ADMIN",
      status: AccountStatus.ACTIVE,
    });
    const result = await adminBanPlayer("admin-1");
    expect(result).toEqual({ ok: false, error: "Player not found." });
  });
});
