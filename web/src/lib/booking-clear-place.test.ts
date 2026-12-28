import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountStatus, PlayingDayStatus, Role } from "@prisma/client";
import { parseClubDateInput } from "./slots";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  deletePlace: vi.fn(),
  countPlaces: vi.fn(),
  bookingUpdate: vi.fn(),
  userFindUnique: vi.fn(),
  userFindMany: vi.fn(),
  getClubSettings: vi.fn(),
  writeAudit: vi.fn(),
}));

vi.mock("./prisma", () => ({
  prisma: {
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        bookingPlace: {
          findUnique: mocks.findUnique,
          delete: mocks.deletePlace,
          count: mocks.countPlaces,
        },
        booking: { update: mocks.bookingUpdate },
        user: {
          findUnique: mocks.userFindUnique,
          findMany: mocks.userFindMany,
        },
      }),
  },
}));

vi.mock("./audit", () => ({
  writeAudit: mocks.writeAudit,
}));

vi.mock("./notify", () => ({
  notifyAdminBookingAlert: vi.fn(),
}));

vi.mock("./club", () => ({
  getClubSettings: mocks.getClubSettings,
}));

vi.mock("./handicap-place", () => ({
  snapshotHandicapsForPlace: vi.fn(),
}));

import { BookingError, clearBookingPlace } from "./booking";

const openSheetDate = parseClubDateInput("2027-06-15");
const cutoffClosedDate = parseClubDateInput("2026-12-26");

const alex = {
  id: "user-alex",
  name: "Alex Example",
  bookingName: "Alex Example",
};
const sam = {
  id: "user-sam",
  name: "Sam Sample",
  bookingName: "Sam Sample",
};
const riley = {
  id: "user-riley",
  name: "Riley Regular",
  bookingName: "Riley Regular",
};

function placeFixture(overrides: {
  id: string;
  playerName: string;
  playerUserId: string | null;
  ownerId?: string;
  status?: PlayingDayStatus;
  date?: Date;
}) {
  return {
    id: overrides.id,
    bookingId: "booking-fourball",
    slotId: "slot-1",
    playerName: overrides.playerName,
    playerUserId: overrides.playerUserId,
    position: overrides.id === "place-alex" ? 1 : 2,
    booking: {
      id: "booking-fourball",
      ownerId: overrides.ownerId ?? riley.id,
      cancelledAt: null,
      reference: "TB-TEST01",
    },
    slot: {
      dayId: "day-1",
      startsAt: new Date("2027-06-15T06:00:00.000Z"),
      teeNumber: 1,
      day: {
        date: overrides.date ?? openSheetDate,
        status: overrides.status ?? PlayingDayStatus.PUBLISHED,
      },
    },
  };
}

describe("clearBookingPlace self-removal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getClubSettings.mockResolvedValue({ timezone: "Africa/Johannesburg" });
    mocks.userFindMany.mockResolvedValue([alex, sam, riley]);
    mocks.deletePlace.mockResolvedValue({});
    mocks.countPlaces.mockResolvedValue(3);
    mocks.bookingUpdate.mockResolvedValue({});
    mocks.writeAudit.mockResolvedValue(undefined);
  });

  it("lets a member remove only their own place when somebody else booked it", async () => {
    mocks.findUnique.mockResolvedValue(
      placeFixture({
        id: "place-alex",
        playerName: "Alex Example",
        playerUserId: alex.id,
      }),
    );
    mocks.userFindUnique.mockResolvedValue(alex);

    const result = await clearBookingPlace({
      placeId: "place-alex",
      actorId: alex.id,
      asAdmin: false,
    });

    expect(result.placeId).toBe("place-alex");
    expect(mocks.deletePlace).toHaveBeenCalledTimes(1);
    expect(mocks.deletePlace).toHaveBeenCalledWith({
      where: { id: "place-alex" },
    });
    expect(mocks.bookingUpdate).not.toHaveBeenCalled();
  });

  it("denies a member removing a teammate from the same four-ball", async () => {
    mocks.findUnique.mockResolvedValue(
      placeFixture({
        id: "place-sam",
        playerName: "Sam Sample",
        playerUserId: sam.id,
      }),
    );
    mocks.userFindUnique.mockResolvedValue(alex);

    await expect(
      clearBookingPlace({
        placeId: "place-sam",
        actorId: alex.id,
        asAdmin: false,
      }),
    ).rejects.toBeInstanceOf(BookingError);
    expect(mocks.deletePlace).not.toHaveBeenCalled();
  });

  it("keeps booking-owner permission to clear a teammate place", async () => {
    mocks.findUnique.mockResolvedValue(
      placeFixture({
        id: "place-sam",
        playerName: "Sam Sample",
        playerUserId: sam.id,
        ownerId: riley.id,
      }),
    );

    await clearBookingPlace({
      placeId: "place-sam",
      actorId: riley.id,
      asAdmin: false,
    });

    expect(mocks.deletePlace).toHaveBeenCalledWith({
      where: { id: "place-sam" },
    });
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
  });

  it("keeps admin permission to clear any place", async () => {
    mocks.findUnique.mockResolvedValue(
      placeFixture({
        id: "place-sam",
        playerName: "Sam Sample",
        playerUserId: sam.id,
        status: PlayingDayStatus.CLOSED,
        date: cutoffClosedDate,
      }),
    );

    await clearBookingPlace({
      placeId: "place-sam",
      actorId: "user-admin",
      asAdmin: true,
    });

    expect(mocks.deletePlace).toHaveBeenCalledWith({
      where: { id: "place-sam" },
    });
  });

  it("denies self-removal on a closed sheet", async () => {
    mocks.findUnique.mockResolvedValue(
      placeFixture({
        id: "place-alex",
        playerName: "Alex Example",
        playerUserId: alex.id,
        status: PlayingDayStatus.CLOSED,
      }),
    );
    mocks.userFindUnique.mockResolvedValue(alex);

    await expect(
      clearBookingPlace({
        placeId: "place-alex",
        actorId: alex.id,
        asAdmin: false,
      }),
    ).rejects.toThrow(/not open/i);
    expect(mocks.deletePlace).not.toHaveBeenCalled();
  });

  it("denies self-removal after the member change cutoff", async () => {
    mocks.findUnique.mockResolvedValue(
      placeFixture({
        id: "place-alex",
        playerName: "Alex Example",
        playerUserId: alex.id,
        date: cutoffClosedDate,
      }),
    );
    mocks.userFindUnique.mockResolvedValue(alex);

    await expect(
      clearBookingPlace({
        placeId: "place-alex",
        actorId: alex.id,
        asAdmin: false,
      }),
    ).rejects.toThrow(/17:00/);
    expect(mocks.deletePlace).not.toHaveBeenCalled();
  });

  it("allows exact full-name self-removal when playerUserId is missing", async () => {
    mocks.findUnique.mockResolvedValue(
      placeFixture({
        id: "place-alex",
        playerName: "Alex Example",
        playerUserId: null,
      }),
    );
    mocks.userFindUnique.mockResolvedValue(alex);

    await clearBookingPlace({
      placeId: "place-alex",
      actorId: alex.id,
      asAdmin: false,
    });

    expect(mocks.deletePlace).toHaveBeenCalledWith({
      where: { id: "place-alex" },
    });
    expect(mocks.userFindMany).toHaveBeenCalledWith({
      where: { role: { not: Role.ADMIN }, status: AccountStatus.ACTIVE },
      select: { id: true, name: true, bookingName: true },
    });
  });
});
