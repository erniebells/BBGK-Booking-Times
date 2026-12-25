"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { memberMayChangeUntilCutoff } from "@/lib/booking";
import { getClubSettings } from "@/lib/club";
import {
  clubRatingsFromSettings,
  handicapIndexFromPlayingHandicap,
  parseHandicapIndexInput,
  ratingsForTee,
} from "@/lib/handicap";
import {
  matchPlayerHandicap,
  refreshPlacePlayingHandicaps,
} from "@/lib/handicap-place";
import { decimalToNumber } from "@/lib/playing-day-settings";
import { syncHandicapsFromDotGolf } from "@/lib/handicap-sync";
import type { ActionResult } from "./auth";

function revalidateSheets() {
  revalidatePath("/admin", "layout");
  revalidatePath("/days", "layout");
  revalidatePath("/bookings");
}

export async function updatePlaceHandicapIndex(
  placeId: string,
  rawIndex: string,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };

  const handicapIndex = parseHandicapIndexInput(rawIndex);
  if (handicapIndex == null) {
    return { ok: false, error: "Enter a handicap index such as 12.6." };
  }

  const place = await prisma.bookingPlace.findUnique({
    where: { id: placeId },
    include: {
      booking: true,
      slot: { include: { day: true } },
    },
  });
  if (!place || place.booking.cancelledAt) {
    return { ok: false, error: "Place not found." };
  }

  const asAdmin = session.user.role === "ADMIN";
  if (!asAdmin && place.booking.ownerId !== session.user.id) {
    return { ok: false, error: "You can only change handicaps on bookings you made." };
  }
  const settings = await getClubSettings();
  if (
    !asAdmin &&
    !memberMayChangeUntilCutoff(
      place.slot.day.date,
      new Date(),
      settings.timezone,
    )
  ) {
    return {
      ok: false,
      error: "You can change or delete names you booked until 17:00 the day before this tee sheet.",
    };
  }

  await prisma.bookingPlace.update({
    where: { id: place.id },
    data: { handicapIndex },
  });
  const match = await matchPlayerHandicap(place.playerName);
  if (match.playerUserId) {
    await prisma.user.update({
      where: { id: match.playerUserId },
      data: { handicapIndex },
    });
  }
  await refreshPlacePlayingHandicaps(place.id);
  await writeAudit({
    actorId: session.user.id,
    action: "booking.handicap_index_update",
    entityType: "BookingPlace",
    entityId: place.id,
    metadata: {
      dayId: place.slot.dayId,
      playerName: place.playerName,
      handicapIndex,
    },
  });
  revalidateSheets();
  return { ok: true, message: "Handicap index updated." };
}

export async function updateVisitorHandicapFromPlaying(
  placeId: string,
  rawPlaying: string,
  tee: "yellow" | "red",
): Promise<ActionResult> {
  const playing = Number(rawPlaying.trim());
  if (!Number.isInteger(playing) || playing < -10 || playing > 54) {
    return { ok: false, error: "Enter a whole-number playing handicap." };
  }
  const place = await prisma.bookingPlace.findUnique({
    where: { id: placeId },
    include: { slot: { include: { day: true } } },
  });
  if (!place) return { ok: false, error: "Place not found." };
  const settings = await getClubSettings();
  const allowance =
    place.slot.day.playerCount === 4
      ? decimalToNumber(place.slot.day.handicapAllowances[place.position - 1]) ||
        decimalToNumber(place.slot.day.handicapAllowance)
      : decimalToNumber(place.slot.day.handicapAllowance);
  const hi = handicapIndexFromPlayingHandicap({
    playingHandicap: playing,
    allowancePercent: allowance || 100,
    ratings: ratingsForTee(clubRatingsFromSettings(settings), tee, null),
  });
  return updatePlaceHandicapIndex(placeId, hi.toFixed(1));
}

export async function refreshDotGolfHandicaps(): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return { ok: false, error: "Admin only." };
  }
  try {
    const result = await syncHandicapsFromDotGolf();
    revalidateSheets();
    return { ok: true, message: result.message };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not refresh handicaps.",
    };
  }
}
