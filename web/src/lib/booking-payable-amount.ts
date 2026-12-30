import { prisma } from "./prisma";
import { matchPlayerHandicap } from "./handicap-place";
import {
  bookingPayableAmountCents,
  parsePayCover,
  PAY_COVER_PARTY,
  playerPayableFeeRand,
  type PlayerFeeFlags,
} from "./booker-payment";
import { decimalToNumber, isSponsorDay } from "./playing-day-settings";
import {
  bookingCategoryFeeRand,
  resolveBookingFeeCategory,
} from "./booking-fee-category";
import {
  classifyBookedPlayer,
  loadBookingFeeCatalog,
} from "./booking-fee-resolve";

type PlaceFeeSource = {
  playerName: string;
  playerUserId?: string | null;
  feeCategoryCode?: string | null;
};

async function playerFeeFlagsForPlace(
  place: PlaceFeeSource,
): Promise<PlayerFeeFlags> {
  const match = await matchPlayerHandicap(place.playerName);
  const userId = place.playerUserId ?? match.playerUserId;
  const user = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: {
          greenFeesPrepaid: true,
          isJunior: true,
          role: true,
        },
      })
    : null;

  return {
    greenFeesPrepaid: Boolean(user?.greenFeesPrepaid),
    isJunior: Boolean(user?.isJunior),
    isClubMember: user?.role === "MEMBER" || !match.isVisitor,
  };
}

async function feeRandForPlace(
  place: PlaceFeeSource,
  day: { sponsor: string | null; entryFee: unknown },
): Promise<number | null> {
  const flags = await playerFeeFlagsForPlace(place);
  if (!isSponsorDay(day.sponsor)) {
    const classified = await classifyBookedPlayer(place.playerName);
    const categoryCode =
      place.feeCategoryCode?.trim() ||
      resolveBookingFeeCategory({
        isClubMember: classified.isClubMember,
        isJunior: classified.isJunior,
      });
    const catalog = await loadBookingFeeCatalog();
    return bookingCategoryFeeRand({
      categoryCode,
      prepaid: classified.prepaid,
      catalog,
    });
  }
  return playerPayableFeeRand({
    sponsor: day.sponsor,
    entryFee: Math.round(decimalToNumber(day.entryFee)),
    ...flags,
  });
}

/**
 * Payable SnapScan amount for a saved booking.
 * Party cover totals every party-cover place this owner booked on that day.
 */
export async function payableAmountCentsForBooking(
  bookingId: string,
): Promise<number | null> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      places: {
        take: 1,
        include: {
          slot: {
            select: {
              dayId: true,
              day: { select: { sponsor: true, entryFee: true } },
            },
          },
        },
      },
    },
  });
  if (!booking || booking.cancelledAt) return null;

  const place = booking.places[0];
  const day = place?.slot.day;
  if (!place || !day) return null;

  const selfFeeRand = await feeRandForPlace(place, day);
  const cover = parsePayCover(booking.payCover);
  if (cover !== PAY_COVER_PARTY) {
    return bookingPayableAmountCents({
      payCover: booking.payCover,
      selfFeeRand,
    });
  }

  const partyPlaces = await prisma.bookingPlace.findMany({
    where: {
      booking: {
        ownerId: booking.ownerId,
        cancelledAt: null,
        payCover: PAY_COVER_PARTY,
      },
      slot: { dayId: place.slot.dayId },
    },
    select: { playerName: true, playerUserId: true, feeCategoryCode: true },
    orderBy: { createdAt: "asc" },
  });
  const partyFeeRands = await Promise.all(
    partyPlaces.map((partyPlace) => feeRandForPlace(partyPlace, day)),
  );
  return bookingPayableAmountCents({
    payCover: booking.payCover,
    selfFeeRand,
    partyFeeRands,
  });
}
