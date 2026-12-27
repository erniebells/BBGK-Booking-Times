import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
const findUnique = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireAdmin: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    playingDay: {
      create: (...args: unknown[]) => create(...args),
      findUnique: (...args: unknown[]) => findUnique(...args),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/audit", () => ({
  writeAudit: vi.fn(),
}));

vi.mock("@/lib/club", () => ({
  getClubSettings: vi.fn(async () => ({
    timezone: "Africa/Johannesburg",
  })),
}));

vi.mock("@/lib/booking", () => ({
  BookingError: class BookingError extends Error {},
  cancelBooking: vi.fn(),
  createBooking: vi.fn(),
}));

function dayForm(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("createPlayingDay date + error round-trip", () => {
  beforeEach(() => {
    create.mockReset();
    findUnique.mockReset();
    create.mockResolvedValue({
      id: "day-wed",
      title: "Wednesday sheet",
    });
  });

  it("creates a sheet on a Wednesday (any calendar date)", async () => {
    const { createPlayingDay } = await import("./admin");
    await expect(
      createPlayingDay(
        null,
        dayForm({
          title: "Wednesday sheet",
          date: "2026-12-23",
          sheetFormat: "TEE_TIMES",
          formatLabel: "Tee Times",
          firstTeeTime: "07:00",
          slotCount: "12",
        }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/days/day-wed");
    expect(create).toHaveBeenCalledTimes(1);
    const arg = create.mock.calls[0]![0] as {
      data: { date: Date };
    };
    expect(arg.data.date.toISOString()).toBe("2026-12-23T12:00:00.000Z");
  });

  it("returns field errors and keeps submitted values when the date is impossible", async () => {
    const { createPlayingDay } = await import("./admin");
    const result = await createPlayingDay(
      null,
      dayForm({
        title: "Keep me",
        date: "2026-02-31",
        sponsor: "Local sponsor",
        sheetFormat: "TEE_TIMES",
        formatLabel: "Stableford",
        notes: "Do not wipe",
        firstTeeTime: "07:00",
        slotCount: "12",
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.date).toMatch(/valid calendar date/i);
    expect(result.values).toMatchObject({
      title: "Keep me",
      date: "2026-02-31",
      sponsor: "Local sponsor",
      formatLabel: "Stableford",
      notes: "Do not wipe",
      firstTeeTime: "07:00",
      slotCount: "12",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("accepts a 10% handicap allowance on create", async () => {
    const { createPlayingDay } = await import("./admin");
    await expect(
      createPlayingDay(
        null,
        dayForm({
          title: "Low allowance sheet",
          date: "2026-12-23",
          sheetFormat: "TEE_TIMES",
          formatLabel: "Tee Times",
          firstTeeTime: "07:00",
          slotCount: "12",
          playerCount: "4",
          handicapAllowance: "10",
          handicapAllowance_1: "10",
          handicapAllowance_2: "15",
          handicapAllowance_3: "85",
          handicapAllowance_4: "100",
        }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/days/day-wed");
    expect(create).toHaveBeenCalledTimes(1);
    const arg = create.mock.calls[0]![0] as {
      data: {
        handicapAllowance: number;
        handicapAllowances: number[];
        showPlayingHandicaps: boolean;
      };
    };
    expect(arg.data.handicapAllowance).toBe(10);
    expect(arg.data.handicapAllowances).toEqual([10, 15, 85, 100]);
    expect(arg.data.showPlayingHandicaps).toBe(true);
  });

  it("rejects a handicap allowance below 10%", async () => {
    const { createPlayingDay } = await import("./admin");
    const result = await createPlayingDay(
      null,
      dayForm({
        title: "Too low",
        date: "2026-12-23",
        sheetFormat: "TEE_TIMES",
        formatLabel: "Tee Times",
        firstTeeTime: "07:00",
        slotCount: "12",
        handicapAllowance: "5",
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.handicapAllowance).toMatch(/5% steps/);
    expect(create).not.toHaveBeenCalled();
  });

  it("stores the red/yellow playing handicap toggle as off", async () => {
    const { createPlayingDay } = await import("./admin");
    await expect(
      createPlayingDay(
        null,
        dayForm({
          title: "Hide playing handicaps",
          date: "2026-12-23",
          sheetFormat: "TEE_TIMES",
          formatLabel: "Tee Times",
          firstTeeTime: "07:00",
          slotCount: "12",
          showPlayingHandicaps: "false",
        }),
      ),
    ).rejects.toThrow("REDIRECT:/admin/days/day-wed");
    const arg = create.mock.calls[0]![0] as {
      data: { showPlayingHandicaps: boolean };
    };
    expect(arg.data.showPlayingHandicaps).toBe(false);
  });
});
