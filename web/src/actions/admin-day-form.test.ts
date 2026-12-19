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
});
