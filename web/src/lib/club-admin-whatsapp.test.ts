import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlayingDayStatus, Role } from "@prisma/client";
import { shouldSendClubAdminBookingWhatsApp } from "./club-admin-whatsapp";

const mocks = vi.hoisted(() => ({
  notifyAdminBookingAlert: vi.fn(),
  userFindUnique: vi.fn(),
  userFindUniqueOrThrow: vi.fn(),
  userFindMany: vi.fn(),
  slotFindUnique: vi.fn(),
  placeFindFirst: vi.fn(),
  placeCount: vi.fn(),
  placeFindMany: vi.fn(),
  bookingCreate: vi.fn(),
  bookingFindUnique: vi.fn(),
  bookingUpdate: vi.fn(),
  placeDelete: vi.fn(),
  placeDeleteMany: vi.fn(),
  placeFindUnique: vi.fn(),
  getClubSettings: vi.fn(),
  writeAudit: vi.fn(),
}));

vi.mock("./notify", () => ({
  notifyAdminBookingAlert: mocks.notifyAdminBookingAlert,
}));

vi.mock("./audit", () => ({
  writeAudit: mocks.writeAudit,
}));

vi.mock("./club", () => ({
  getClubSettings: mocks.getClubSettings,
}));

vi.mock("./handicap-place", () => ({
  snapshotHandicapsForPlace: vi.fn(),
  matchPlayerHandicap: vi.fn(async () => ({
    playerUserId: null,
    handicapIndex: null,
    gender: null,
    isVisitor: true,
    homeClub: null,
    nonHandicapped: false,
    canFlagVisitor: true,
  })),
}));

vi.mock("./entry-fee-day", () => ({
  ensureFeeCatalog: vi.fn(async () => ({
    competitionFeeRand: 50,
    prepaidDiscountRand: 110,
    categories: [
      { code: "LID", greenFeeRand: 110 },
      { code: "GUEST", greenFeeRand: 120 },
      { code: "STUDENT", greenFeeRand: 0 },
    ],
  })),
}));

vi.mock("./prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.userFindUnique,
      findUniqueOrThrow: mocks.userFindUniqueOrThrow,
      findMany: mocks.userFindMany,
    },
    teeSlot: { findUnique: mocks.slotFindUnique },
    bookingPlace: {
      findFirst: mocks.placeFindFirst,
      count: mocks.placeCount,
      findMany: mocks.placeFindMany,
      findUnique: mocks.placeFindUnique,
      delete: mocks.placeDelete,
    },
    booking: {
      create: mocks.bookingCreate,
      findUnique: mocks.bookingFindUnique,
      update: mocks.bookingUpdate,
    },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        teeSlot: { findUnique: mocks.slotFindUnique },
        bookingPlace: {
          findFirst: mocks.placeFindFirst,
          count: mocks.placeCount,
          findMany: mocks.placeFindMany,
          findUnique: mocks.placeFindUnique,
          delete: mocks.placeDelete,
          deleteMany: mocks.placeDeleteMany,
        },
        booking: {
          create: mocks.bookingCreate,
          findUnique: mocks.bookingFindUnique,
          update: mocks.bookingUpdate,
        },
        user: {
          findUnique: mocks.userFindUnique,
          findMany: mocks.userFindMany,
        },
      }),
  },
}));

import {
  bookEmptyPlace,
  cancelBooking,
  clearBookingPlace,
  updateBookingPlaceName,
} from "./booking";

const sheetDate = new Date("2027-06-15T12:00:00.000Z");
const futureTee = new Date("2027-06-15T08:00:00.000Z");

function slotFixture() {
  return {
    id: "slot-1",
    dayId: "day-1",
    startsAt: futureTee,
    capacity: 4,
    teeNumber: 1,
    day: {
      id: "day-1",
      date: sheetDate,
      status: PlayingDayStatus.PUBLISHED,
      format: "TEE_TIMES",
    },
    places: [],
  };
}

describe("club admin WhatsApp gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getClubSettings.mockResolvedValue({
      timezone: "Africa/Johannesburg",
    });
    mocks.userFindMany.mockResolvedValue([]);
    mocks.notifyAdminBookingAlert.mockResolvedValue({
      channel: "whatsapp",
      mode: "skipped",
      detail: "test",
    });
  });

  it("sends only when the acting user is not an admin", () => {
    expect(shouldSendClubAdminBookingWhatsApp("ADMIN")).toBe(false);
    expect(shouldSendClubAdminBookingWhatsApp("MEMBER")).toBe(true);
    expect(shouldSendClubAdminBookingWhatsApp("GUEST")).toBe(true);
  });

  it("does not WhatsApp the club admin when an admin creates a booking", async () => {
    mocks.userFindUniqueOrThrow.mockResolvedValue({
      id: "admin-1",
      role: Role.ADMIN,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      profileComplete: true,
    });
    mocks.slotFindUnique.mockResolvedValue(slotFixture());
    mocks.placeFindFirst.mockResolvedValue(null);
    mocks.bookingCreate.mockResolvedValue({
      id: "booking-1",
      reference: "TB-ADMIN",
      payCover: null,
      payMethod: null,
      places: [{ id: "place-1", playerName: "Pat Guest" }],
    });
    mocks.userFindUnique.mockResolvedValue({
      name: "Club Admin",
      email: "admin@demo.golf",
      role: Role.ADMIN,
    });

    await bookEmptyPlace({
      ownerId: "admin-1",
      slotId: "slot-1",
      position: 1,
      playerName: "Pat Guest",
      actorId: "admin-1",
      actorRole: Role.ADMIN,
      asAdmin: true,
    });

    expect(mocks.notifyAdminBookingAlert).not.toHaveBeenCalled();
  });

  it("still WhatsApps the club admin when a member creates a booking", async () => {
    mocks.userFindUniqueOrThrow.mockResolvedValue({
      id: "member-1",
      role: Role.MEMBER,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      profileComplete: true,
    });
    mocks.slotFindUnique.mockResolvedValue(slotFixture());
    mocks.placeFindFirst.mockResolvedValue(null);
    mocks.placeCount.mockResolvedValue(0);
    mocks.placeFindMany.mockResolvedValue([]);
    mocks.bookingCreate.mockResolvedValue({
      id: "booking-2",
      reference: "TB-MEMBER",
      payCover: null,
      payMethod: null,
      places: [{ id: "place-2", playerName: "Alex Example" }],
    });
    mocks.userFindUnique.mockResolvedValue({
      name: "Alex Example",
      email: "alex@example.test",
      role: Role.MEMBER,
    });

    await bookEmptyPlace({
      ownerId: "member-1",
      slotId: "slot-1",
      position: 1,
      playerName: "Alex Example",
      actorId: "member-1",
      actorRole: Role.MEMBER,
      asAdmin: false,
    });

    expect(mocks.notifyAdminBookingAlert).toHaveBeenCalledTimes(1);
  });

  it("does not WhatsApp the club admin when an admin cancels, clears, or renames", async () => {
    mocks.bookingFindUnique.mockResolvedValue({
      id: "booking-3",
      ownerId: "member-1",
      cancelledAt: null,
      reference: "TB-CANCEL",
      places: [
        {
          slotId: "slot-1",
          playerName: "Alex Example",
          slot: { dayId: "day-1", day: { date: sheetDate } },
        },
      ],
    });
    mocks.bookingUpdate.mockResolvedValue({ id: "booking-3" });
    mocks.placeFindUnique.mockResolvedValue({
      id: "place-3",
      bookingId: "booking-3",
      playerName: "Alex Example",
      playerUserId: "member-1",
      position: 1,
      slotId: "slot-1",
      booking: {
        id: "booking-3",
        ownerId: "member-1",
        cancelledAt: null,
        reference: "TB-CANCEL",
      },
      slot: {
        dayId: "day-1",
        startsAt: futureTee,
        teeNumber: 1,
        day: { date: sheetDate, status: PlayingDayStatus.PUBLISHED },
      },
    });
    mocks.placeDelete.mockResolvedValue({});
    mocks.placeDeleteMany.mockResolvedValue({ count: 1 });
    mocks.placeCount.mockResolvedValue(1);
    mocks.placeFindMany.mockResolvedValue([]);

    await cancelBooking({
      bookingId: "booking-3",
      actorId: "admin-1",
      actorRole: Role.ADMIN,
      asAdmin: true,
    });
    await clearBookingPlace({
      placeId: "place-3",
      actorId: "admin-1",
      actorRole: Role.ADMIN,
      asAdmin: true,
    });
    await updateBookingPlaceName({
      placeId: "place-3",
      playerName: "Alex Example",
      actorId: "admin-1",
      actorRole: Role.ADMIN,
      asAdmin: true,
    });

    expect(mocks.notifyAdminBookingAlert).not.toHaveBeenCalled();
  });

  it("keeps member cancel, clear, and rename from adding a new club-admin WhatsApp", async () => {
    mocks.bookingFindUnique.mockResolvedValue({
      id: "booking-4",
      ownerId: "member-1",
      cancelledAt: null,
      reference: "TB-MEMBER-CANCEL",
      places: [
        {
          slotId: "slot-1",
          playerName: "Alex Example",
          slot: { dayId: "day-1", day: { date: sheetDate } },
        },
      ],
    });
    mocks.bookingUpdate.mockResolvedValue({ id: "booking-4" });
    mocks.placeFindUnique.mockResolvedValue({
      id: "place-4",
      bookingId: "booking-4",
      playerName: "Alex Example",
      playerUserId: "member-1",
      position: 1,
      slotId: "slot-1",
      booking: {
        id: "booking-4",
        ownerId: "member-1",
        cancelledAt: null,
        reference: "TB-MEMBER-CANCEL",
      },
      slot: {
        dayId: "day-1",
        startsAt: futureTee,
        teeNumber: 1,
        day: { date: sheetDate, status: PlayingDayStatus.PUBLISHED },
      },
    });
    mocks.placeDelete.mockResolvedValue({});
    mocks.placeCount.mockResolvedValue(1);
    mocks.userFindUnique.mockResolvedValue({
      id: "member-1",
      name: "Alex Example",
      bookingName: "Alex Example",
      role: Role.MEMBER,
    });
    mocks.userFindMany.mockResolvedValue([]);
    mocks.placeFindMany.mockResolvedValue([]);

    await cancelBooking({
      bookingId: "booking-4",
      actorId: "member-1",
      actorRole: Role.MEMBER,
      asAdmin: false,
    });
    await clearBookingPlace({
      placeId: "place-4",
      actorId: "member-1",
      actorRole: Role.MEMBER,
      asAdmin: false,
    });

    // Live code only sends the club-admin WhatsApp after a new booking.
    expect(mocks.notifyAdminBookingAlert).not.toHaveBeenCalled();
  });
});
