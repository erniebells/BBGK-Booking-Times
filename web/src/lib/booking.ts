import {
  AccountStatus,
  PlayingDayStatus,
  Role,
} from "@prisma/client";
import { randomBytes } from "crypto";
import { prisma } from "./prisma";
import { getClubSettings } from "./club";
import { writeAudit } from "./audit";
import { PROVISIONAL_USER_ID } from "./auth-constants";
import { notifyAdminBookingAlert } from "./notify";
import { shouldSendClubAdminBookingWhatsApp } from "./club-admin-whatsapp";
import { normalizePlayerNameKey } from "./player-name";
import {
  CLUB_TZ,
  combineDateAndTimeUtc,
  formatClubDate,
  formatClubDateInput,
  formatClubTimeHhMm,
  parseClubDateInput,
} from "./slots";
import { namesForSlot, OPEN_SEAT } from "./sheet-summary";
import { snapshotHandicapsForPlace } from "./handicap-place";
import { memberMayRenamePlace } from "./place-rename";
import { memberMayClearOwnPlace } from "./place-clear";

export class BookingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BookingError";
  }
}

/** Registered members may book at most this many player places per playing day. */
export const MEMBER_MAX_PLAYERS_PER_DAY = 8;

/** Club-local cutoff clock on the calendar day before the tee-sheet date. */
export const MEMBER_CHANGE_CUTOFF_HHMM = "17:00";

/**
 * Members may change or delete names they booked until 17:00 Africa/Johannesburg
 * on the calendar day before the playing day's date (the date on the tee sheet).
 * Computed at request time from `PlayingDay.date` — already-open sheets pick
 * this up on deploy with no per-day rewrite. Admin still bypasses.
 */
export const MEMBER_CHANGE_CUTOFF_MESSAGE =
  "You can change or delete names you booked until 17:00 the day before this tee sheet.";

/** Instant of 17:00 club time on the calendar day before `dayDate`. */
export function memberChangeCutoffAt(
  dayDate: Date,
  timeZone: string = CLUB_TZ,
): Date {
  const sheetDay = formatClubDateInput(dayDate, timeZone);
  const noon = parseClubDateInput(sheetDay);
  const previousDay = new Date(noon.getTime() - 24 * 60 * 60 * 1000);
  return combineDateAndTimeUtc(previousDay, MEMBER_CHANGE_CUTOFF_HHMM, timeZone);
}

/** True while `now` is still before 17:00 on the day before the tee-sheet date. */
export function memberMayChangeUntilCutoff(
  dayDate: Date,
  now: Date = new Date(),
  timeZone: string = CLUB_TZ,
): boolean {
  return now.getTime() < memberChangeCutoffAt(dayDate, timeZone).getTime();
}

export function canBook(user: {
  id?: string;
  role: Role;
  status: AccountStatus;
  emailVerifiedAt: Date | null;
  profileComplete?: boolean;
  provisional?: boolean;
}): { ok: true } | { ok: false; reason: string } {
  if (user.role === Role.ADMIN) {
    return { ok: true };
  }
  if (user.id === PROVISIONAL_USER_ID || user.provisional) {
    return {
      ok: false,
      reason: "Complete My Details (SA ID) before booking. View-only until then.",
    };
  }
  if (!user.profileComplete) {
    return {
      ok: false,
      reason: "Complete My Details before booking into empty cells.",
    };
  }
  if (user.status === AccountStatus.DISABLED) {
    return { ok: false, reason: "Your account is banned." };
  }
  if (user.status !== AccountStatus.ACTIVE) {
    return { ok: false, reason: "Your account is not active for booking." };
  }
  return { ok: true };
}

function bookingReference(): string {
  return `TB-${randomBytes(4).toString("hex").toUpperCase()}`;
}

/** Banned (DISABLED) playing names cannot be placed on any tee sheet. */
export async function assertPlayerNameNotBanned(playerName: string) {
  const key = normalizePlayerNameKey(playerName);
  if (!key) return;
  const banned = await prisma.user.findMany({
    where: { status: AccountStatus.DISABLED, role: { not: Role.ADMIN } },
    select: { name: true },
  });
  if (banned.some((u) => normalizePlayerNameKey(u.name) === key)) {
    throw new BookingError(
      "That player is banned and cannot be booked on the tee sheet.",
    );
  }
}

/** Book one empty player cell. Members cannot overwrite occupied cells. */
export async function bookEmptyPlace(params: {
  ownerId: string;
  slotId: string;
  position: number;
  playerName: string;
  actorId?: string;
  asAdmin?: boolean;
  /** Session role of the person acting. Admin actions skip the club-admin WhatsApp. */
  actorRole?: string | null;
  payCover?: string | null;
  payMethod?: string | null;
  payFeeNote?: string | null;
  feeCategoryCode?: string | null;
}) {
  const owner = await prisma.user.findUniqueOrThrow({
    where: { id: params.ownerId },
  });
  if (!params.asAdmin) {
    const eligibility = canBook({
      id: owner.id,
      role: owner.role,
      status: owner.status,
      emailVerifiedAt: owner.emailVerifiedAt,
      profileComplete: owner.profileComplete,
    });
    if (!eligibility.ok) throw new BookingError(eligibility.reason);
  }

  const name = params.playerName.trim();
  if (!name) throw new BookingError("Enter a player name.");
  await assertPlayerNameNotBanned(name);
  const { resolvePlaceFeeAssignment } = await import("./booking-fee-resolve");
  const feeAssignment = await resolvePlaceFeeAssignment({
    playerName: name,
    chosenCategory: params.feeCategoryCode,
  });
  if (params.position < 1 || params.position > 4) {
    throw new BookingError("Invalid player position.");
  }

  const now = new Date();

  return prisma
    .$transaction(async (tx) => {
      const slot = await tx.teeSlot.findUnique({
        where: { id: params.slotId },
        include: { day: true },
      });
      if (!slot) throw new BookingError("Tee time not found.");
      if (params.position > slot.capacity) {
        throw new BookingError("Invalid player position.");
      }
      // Published = bookable now (no lead-time window). Closed/cancelled/draft stay blocked.
      if (slot.day.status !== PlayingDayStatus.PUBLISHED && !params.asAdmin) {
        throw new BookingError("This playing day is not open for booking.");
      }
      if (slot.startsAt.getTime() <= now.getTime() && !params.asAdmin) {
        throw new BookingError("That tee time has already started.");
      }

      const taken = await tx.bookingPlace.findFirst({
        where: {
          slotId: slot.id,
          position: params.position,
          booking: { cancelledAt: null },
        },
      });
      if (taken) {
        throw new BookingError(
          "That player cell is already filled. Members cannot change existing names.",
        );
      }

      // Member rules (admin bypasses): 8 players/day total + no duplicate names.
      if (!params.asAdmin) {
        // Cap: up to eight person places per day owned by this member (any slots).
        const ownedOnDay = await tx.bookingPlace.count({
          where: {
            slot: { dayId: slot.dayId },
            booking: { cancelledAt: null, ownerId: params.ownerId },
          },
        });
        if (ownedOnDay >= MEMBER_MAX_PLAYERS_PER_DAY) {
          throw new BookingError(
            `Members may book at most ${MEMBER_MAX_PLAYERS_PER_DAY} players per day.`,
          );
        }

        // Same player name already on this day/sheet → duplicate / double booking.
        // Keep Prisma insensitive match, then wrap with normalized key check so
        // collapsed whitespace also counts as the same name.
        const sameNameOnDay = await tx.bookingPlace.findFirst({
          where: {
            slot: { dayId: slot.dayId },
            booking: { cancelledAt: null },
            playerName: { equals: name, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (sameNameOnDay) {
          throw new BookingError(
            "Already booked / double booking not allowed.",
          );
        }
        const nameKey = normalizePlayerNameKey(name);
        const dayPlaces = await tx.bookingPlace.findMany({
          where: {
            slot: { dayId: slot.dayId },
            booking: { cancelledAt: null },
          },
          select: { playerName: true },
        });
        if (
          dayPlaces.some(
            (p) => normalizePlayerNameKey(p.playerName) === nameKey,
          )
        ) {
          throw new BookingError(
            "Already booked / double booking not allowed.",
          );
        }
      }

      const booking = await tx.booking.create({
        data: {
          reference: bookingReference(),
          ownerId: params.ownerId,
          payCover: params.payCover ?? null,
          payMethod: params.payMethod ?? null,
          payFeeNote: params.payFeeNote ?? null,
          places: {
            create: [
              {
                slotId: slot.id,
                playerName: name,
                position: params.position,
                feeCategoryCode: feeAssignment.feeCategoryCode,
              },
            ],
          },
        },
        include: { places: true },
      });
      return { booking, dayId: slot.dayId, day: slot.day };
    })
    .then(async ({ booking, dayId, day }) => {
      const place = booking.places[0];
      if (place) {
        try {
          await snapshotHandicapsForPlace({
            placeId: place.id,
            playerName: place.playerName,
            position: place.position,
            day,
          });
        } catch (e) {
          console.error("[booking] handicap snapshot failed (booking kept):", e);
        }
      }
      await writeAudit({
        actorId: params.actorId ?? params.ownerId,
        action: "booking.place_create",
        entityType: "Booking",
        entityId: booking.id,
        metadata: {
          reference: booking.reference,
          dayId,
          slotId: params.slotId,
          position: params.position,
          playerName: place?.playerName ?? name,
          placeId: place?.id ?? null,
          asAdmin: !!params.asAdmin,
          payCover: booking.payCover,
          payMethod: booking.payMethod,
        },
      });

      // Best-effort admin WhatsApp — wrap around success; never fail the book.
      try {
        await fireAdminBookingWhatsApp({
          slotId: params.slotId,
          playerName: name,
          ownerId: params.ownerId,
          actorRole: params.actorRole,
          asAdmin: params.asAdmin,
        });
      } catch (e) {
        console.error(
          "[booking] admin WhatsApp alert threw (booking kept):",
          e,
        );
      }

      return booking;
    });
}

/**
 * Load slot/day/booker and send WHATSAPP_NOTIFY_TO alert.
 * Errors are logged inside notifyAdminBookingAlert; this helper also
 * swallows load failures so booking flows stay green.
 */
async function fireAdminBookingWhatsApp(params: {
  slotId: string;
  playerName: string;
  ownerId: string;
  actorRole?: string | null;
  asAdmin?: boolean;
}): Promise<void> {
  const actorRole =
    params.actorRole ??
    (params.asAdmin ? "ADMIN" : null);
  if (!shouldSendClubAdminBookingWhatsApp(actorRole)) {
    console.info(
      "[booking] admin WhatsApp skip — acting user is a club admin",
    );
    return;
  }
  const settings = await getClubSettings();
  const slot = await prisma.teeSlot.findUnique({
    where: { id: params.slotId },
    include: {
      day: { select: { date: true, format: true } },
      places: {
        where: { booking: { cancelledAt: null } },
        orderBy: { position: "asc" },
        include: {
          booking: { select: { ownerId: true, cancelledAt: true } },
        },
      },
    },
  });
  if (!slot?.day) {
    console.warn(
      `[booking] admin WhatsApp skip — slot not found id=${params.slotId}`,
    );
    return;
  }

  const owner = await prisma.user.findUnique({
    where: { id: params.ownerId },
    select: { name: true, email: true },
  });
  const bookerName = owner?.name?.trim() || owner?.email || null;
  const dateLabel = formatClubDate(slot.day.date, settings.timezone);
  const timeLabel = formatClubTimeHhMm(slot.startsAt, settings.timezone);
  const shotgun = slot.day.format === "SHOTGUN";
  const slotNames = namesForSlot(slot.places, OPEN_SEAT);

  await notifyAdminBookingAlert({
    dateLabel,
    timeLabel,
    teeNumber: slot.teeNumber,
    shotgun,
    playerName: params.playerName,
    slotNames,
    bookerName,
  });
}

/** Legacy multi-name booking — kept for admin add-players form. */
export async function createBooking(params: {
  ownerId: string;
  slotId: string;
  playerNames: string[];
  actorId?: string;
  actorRole?: string | null;
  bypassWindow?: boolean;
}) {
  const names = params.playerNames.map((n) => n.trim()).filter(Boolean);
  if (names.length < 1 || names.length > 4) {
    throw new BookingError("Book between 1 and 4 player places.");
  }

  const slot = await prisma.teeSlot.findUnique({
    where: { id: params.slotId },
    include: {
      places: { where: { booking: { cancelledAt: null } }, select: { position: true } },
    },
  });
  if (!slot) throw new BookingError("Tee time not found.");

  const used = new Set(slot.places.map((p) => p.position));
  const free: number[] = [];
  for (let p = 1; p <= slot.capacity; p++) {
    if (!used.has(p)) free.push(p);
  }
  if (names.length > slot.capacity) {
    throw new BookingError(
      `This tee sheet allows ${slot.capacity} player${slot.capacity === 1 ? "" : "s"} per slot.`,
    );
  }
  if (names.length > free.length) {
    throw new BookingError(
      free.length <= 0
        ? "This tee time is full."
        : `Only ${free.length} place(s) left on this tee time.`,
    );
  }

  let last = null;
  for (let i = 0; i < names.length; i++) {
    last = await bookEmptyPlace({
      ownerId: params.ownerId,
      slotId: params.slotId,
      position: free[i]!,
      playerName: names[i]!,
      actorId: params.actorId,
      actorRole: params.actorRole ?? (params.bypassWindow ? "ADMIN" : null),
      asAdmin: params.bypassWindow,
    });
  }
  return last!;
}

export async function cancelBooking(params: {
  bookingId: string;
  actorId: string;
  asAdmin?: boolean;
}) {
  const settings = await getClubSettings();
  const now = new Date();

  return prisma
    .$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: params.bookingId },
        include: {
          places: { include: { slot: { include: { day: true } } } },
        },
      });
      if (!booking) throw new BookingError("Booking not found.");
      if (booking.cancelledAt) throw new BookingError("Booking already cancelled.");
      // Members may cancel only bookings they themselves made; admin can cancel any.
      if (!params.asAdmin && booking.ownerId !== params.actorId) {
        throw new BookingError(
          "You can only change or delete names on bookings you made.",
        );
      }

      const dayDate = booking.places[0]?.slot.day.date;
      if (!dayDate) throw new BookingError("Booking has no places.");

      if (!params.asAdmin) {
        // Previous window: tee-off of the earliest slot on this booking.
        // Members may now cancel until 17:00 the day before the tee-sheet date.
        if (
          !memberMayChangeUntilCutoff(
            dayDate,
            now,
            settings.timezone || CLUB_TZ,
          )
        ) {
          throw new BookingError(MEMBER_CHANGE_CUTOFF_MESSAGE);
        }
      }

      const playerNames = booking.places.map((p) => p.playerName);
      const dayId = booking.places[0]?.slot.dayId ?? null;
      const slotIds = [...new Set(booking.places.map((p) => p.slotId))];

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: { cancelledAt: now },
      });

      await tx.bookingPlace.deleteMany({ where: { bookingId: booking.id } });

      return {
        updated,
        reference: booking.reference,
        playerNames,
        dayId,
        slotIds,
      };
    })
    .then(async ({ updated, reference, playerNames, dayId, slotIds }) => {
      await writeAudit({
        actorId: params.actorId,
        action: "booking.cancel",
        entityType: "Booking",
        entityId: updated.id,
        metadata: {
          reference,
          asAdmin: !!params.asAdmin,
          playerNames,
          dayId,
          slotIds,
        },
      });
      return updated;
    });
}

/**
 * Clear a single occupied player cell.
 * Admin: any cell. Member: places on bookings they own, or only their own
 * name when somebody else booked it. Never clears anyone else's place.
 */
export async function clearBookingPlace(params: {
  placeId: string;
  actorId: string;
  asAdmin?: boolean;
}) {
  const settings = await getClubSettings();
  const now = new Date();
  const asAdmin = !!params.asAdmin;

  return prisma
    .$transaction(async (tx) => {
      const place = await tx.bookingPlace.findUnique({
        where: { id: params.placeId },
        include: {
          booking: true,
          slot: {
            select: {
              dayId: true,
              startsAt: true,
              teeNumber: true,
              day: { select: { date: true, status: true } },
            },
          },
        },
      });
      if (!place) throw new BookingError("Place not found.");
      if (place.booking.cancelledAt) {
        throw new BookingError("Booking already cancelled.");
      }
      const memberChangesOpen = memberMayChangeUntilCutoff(
        place.slot.day.date,
        now,
        settings.timezone || CLUB_TZ,
      );
      if (!asAdmin && place.booking.ownerId !== params.actorId) {
        // Wrap the existing owner-only rule: a signed-in member may still
        // remove only their own booked name from somebody else's booking.
        if (!memberChangesOpen) {
          throw new BookingError(MEMBER_CHANGE_CUTOFF_MESSAGE);
        }
        const actor = await tx.user.findUnique({
          where: { id: params.actorId },
          select: { id: true, name: true, bookingName: true },
        });
        const members = await tx.user.findMany({
          where: { role: { not: Role.ADMIN }, status: AccountStatus.ACTIVE },
          select: { id: true, name: true, bookingName: true },
        });
        const mayClearOwn =
          !!actor &&
          memberMayClearOwnPlace({
            memberChangesOpen,
            dayStatus: place.slot.day.status,
            actor,
            placePlayerName: place.playerName,
            placePlayerUserId: place.playerUserId,
            members,
          });
        if (!mayClearOwn) {
          throw new BookingError(
            place.slot.day.status !== PlayingDayStatus.PUBLISHED
              ? "This playing day is not open for booking."
              : "You can only change or delete names on bookings you made, or remove your own name from the sheet.",
          );
        }
      }
      if (!asAdmin) {
        // Previous window: that slot's tee-off.
        // Members may now clear until 17:00 the day before the tee-sheet date.
        if (!memberChangesOpen) {
          throw new BookingError(MEMBER_CHANGE_CUTOFF_MESSAGE);
        }
      }

      const bookingId = place.bookingId;
      const snapshot = {
        bookingId,
        placeId: place.id,
        playerName: place.playerName,
        position: place.position,
        slotId: place.slotId,
        dayId: place.slot.dayId,
        teeNumber: place.slot.teeNumber,
        reference: place.booking.reference,
        asAdmin,
      };
      await tx.bookingPlace.delete({ where: { id: place.id } });
      const remaining = await tx.bookingPlace.count({ where: { bookingId } });
      if (remaining === 0) {
        await tx.booking.update({
          where: { id: bookingId },
          data: { cancelledAt: new Date() },
        });
      }
      return snapshot;
    })
    .then(async (result) => {
      await writeAudit({
        actorId: params.actorId,
        action: "booking.place_clear",
        entityType: "BookingPlace",
        entityId: result.placeId,
        metadata: {
          bookingId: result.bookingId,
          playerName: result.playerName,
          position: result.position,
          slotId: result.slotId,
          dayId: result.dayId,
          teeNumber: result.teeNumber,
          reference: result.reference,
          asAdmin: result.asAdmin,
        },
      });
      return result;
    });
}

/** Admin: clear a single occupied player cell. */
export async function adminClearPlace(params: {
  placeId: string;
  actorId: string;
}) {
  return clearBookingPlace({
    placeId: params.placeId,
    actorId: params.actorId,
    asAdmin: true,
  });
}

/**
 * Rename a player on an occupied cell.
 * Admin: any cell. Member: only places on bookings they own.
 * Duplicate-name rule still applies to members.
 */
export async function updateBookingPlaceName(params: {
  placeId: string;
  playerName: string;
  actorId: string;
  asAdmin?: boolean;
}) {
  const name = params.playerName.trim();
  if (!name) throw new BookingError("Enter a player name.");
  await assertPlayerNameNotBanned(name);
  const asAdmin = !!params.asAdmin;
  const settings = await getClubSettings();
  const now = new Date();

  return prisma
    .$transaction(async (tx) => {
      const place = await tx.bookingPlace.findUnique({
        where: { id: params.placeId },
        include: {
          booking: true,
          slot: {
            select: {
              dayId: true,
              startsAt: true,
              teeNumber: true,
              day: true,
            },
          },
        },
      });
      if (!place) throw new BookingError("Place not found.");
      if (place.booking.cancelledAt) {
        throw new BookingError("Booking already cancelled.");
      }
      const memberChangesOpen = memberMayChangeUntilCutoff(
        place.slot.day.date,
        now,
        settings.timezone || CLUB_TZ,
      );
      if (!asAdmin) {
        const actor = await tx.user.findUnique({
          where: { id: params.actorId },
          select: { id: true, name: true, bookingName: true },
        });
        const members = await tx.user.findMany({
          where: { role: { not: Role.ADMIN }, status: AccountStatus.ACTIVE },
          select: { id: true, name: true, bookingName: true },
        });
        const mayRename =
          !!actor &&
          memberMayRenamePlace({
            asAdmin: false,
            memberChangesOpen,
            actor,
            ownerId: place.booking.ownerId,
            placePlayerName: place.playerName,
            placePlayerUserId: place.playerUserId,
            members,
          });
        if (!mayRename) {
          throw new BookingError(
            memberChangesOpen
              ? "You can only change names on bookings you made, or correct your own name on the sheet."
              : MEMBER_CHANGE_CUTOFF_MESSAGE,
          );
        }
      }

      const oldPlayerName = place.playerName;
      if (normalizePlayerNameKey(oldPlayerName) === normalizePlayerNameKey(name)) {
        return {
          placeId: place.id,
          bookingId: place.bookingId,
          dayId: place.slot.dayId,
          slotId: place.slotId,
          position: place.position,
          teeNumber: place.slot.teeNumber,
          reference: place.booking.reference,
          oldPlayerName,
          playerName: oldPlayerName,
          unchanged: true as const,
          asAdmin,
          day: place.slot.day,
        };
      }

      if (!asAdmin) {
        const sameNameOnDay = await tx.bookingPlace.findFirst({
          where: {
            id: { not: place.id },
            slot: { dayId: place.slot.dayId },
            booking: { cancelledAt: null },
            playerName: { equals: name, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (sameNameOnDay) {
          throw new BookingError(
            "Already booked / double booking not allowed.",
          );
        }
        const nameKey = normalizePlayerNameKey(name);
        const dayPlaces = await tx.bookingPlace.findMany({
          where: {
            id: { not: place.id },
            slot: { dayId: place.slot.dayId },
            booking: { cancelledAt: null },
          },
          select: { playerName: true },
        });
        if (
          dayPlaces.some(
            (p) => normalizePlayerNameKey(p.playerName) === nameKey,
          )
        ) {
          throw new BookingError(
            "Already booked / double booking not allowed.",
          );
        }
      }

      await tx.bookingPlace.update({
        where: { id: place.id },
        data: { playerName: name },
      });

      return {
        placeId: place.id,
        bookingId: place.bookingId,
        dayId: place.slot.dayId,
        slotId: place.slotId,
        position: place.position,
        teeNumber: place.slot.teeNumber,
        reference: place.booking.reference,
        oldPlayerName,
        playerName: name,
        unchanged: false as const,
        asAdmin,
        day: place.slot.day,
      };
    })
    .then(async (result) => {
      if (!result.unchanged) {
        try {
          await snapshotHandicapsForPlace({
            placeId: result.placeId,
            playerName: result.playerName,
            position: result.position,
            day: result.day,
          });
        } catch (e) {
          console.error("[booking] handicap snapshot failed (rename kept):", e);
        }
        await writeAudit({
          actorId: params.actorId,
          action: "booking.place_update",
          entityType: "BookingPlace",
          entityId: result.placeId,
          metadata: {
            bookingId: result.bookingId,
            dayId: result.dayId,
            slotId: result.slotId,
            position: result.position,
            teeNumber: result.teeNumber,
            reference: result.reference,
            oldPlayerName: result.oldPlayerName,
            playerName: result.playerName,
            asAdmin: result.asAdmin,
          },
        });
      }
      return result;
    });
}
