import { prisma } from "./prisma";
import { getClubSettings } from "./club";
import { decimalToNumber } from "./playing-day-settings";
import { normalizePlayerNameKey } from "./player-name";
import {
  clubRatingsFromSettings,
  computePlayingHandicaps,
  toHandicapNumber,
  type GenderCode,
} from "./handicap";

export type PlayerHandicapMatch = {
  playerUserId: string | null;
  handicapIndex: number | null;
  gender: GenderCode;
  isVisitor: boolean;
  homeClub: string | null;
  nonHandicapped: boolean;
  canFlagVisitor: boolean;
};

function nameKeys(...values: Array<string | null | undefined>): string[] {
  const keys = new Set<string>();
  for (const value of values) {
    const key = normalizePlayerNameKey(value ?? "");
    if (key) keys.add(key);
    const comma = (value ?? "").trim();
    if (comma.includes(",")) {
      const [last, first] = comma.split(",", 2).map((part) => part.trim());
      const swapped = normalizePlayerNameKey(`${first} ${last}`);
      if (swapped) keys.add(swapped);
    }
  }
  return [...keys];
}

function nameTokens(value: string): string[] {
  return normalizePlayerNameKey(value)
    .replace(/[.]/g, " ")
    .split(" ")
    .filter(Boolean);
}

function uniqueTokenMatch<T>(
  rows: T[],
  token: string,
  namesOf: (row: T) => Array<string | null | undefined>,
): T | null {
  const hits = rows.filter((row) =>
    namesOf(row).some((name) => nameTokens(name ?? "").includes(token)),
  );
  return hits.length === 1 ? hits[0]! : null;
}

export async function matchPlayerHandicap(
  playerName: string,
): Promise<PlayerHandicapMatch> {
  const key = normalizePlayerNameKey(playerName);
  if (!key) {
    return {
      playerUserId: null,
      handicapIndex: null,
      gender: null,
      isVisitor: true,
      homeClub: null,
      nonHandicapped: false,
      canFlagVisitor: true,
    };
  }

  const [users, regulars] = await Promise.all([
    prisma.user.findMany({
      where: { role: { not: "ADMIN" } },
      select: {
        id: true,
        name: true,
        bookingName: true,
        handicapIndex: true,
        gender: true,
        homeClub: true,
        nonHandicapped: true,
        role: true,
      },
    }),
    prisma.regularPlayer.findMany({
      select: {
        displayName: true,
        bookingName: true,
        dotgolfName: true,
        handicapIndex: true,
        homeClub: true,
        userId: true,
        user: {
          select: {
            gender: true,
            handicapIndex: true,
            homeClub: true,
            role: true,
          },
        },
      },
    }),
  ]);

  const user = users.find((row) =>
    nameKeys(row.name, row.bookingName).includes(key),
  );

  let regular = regulars.find((row) =>
    nameKeys(row.displayName, row.bookingName, row.dotgolfName).includes(key),
  );
  let userHit = user;
  if (!regular) {
    const tokens = nameTokens(playerName);
    if (tokens.length === 1) {
      regular =
        uniqueTokenMatch(regulars, tokens[0]!, (row) => [
          row.displayName,
          row.bookingName,
          row.dotgolfName,
        ]) ?? undefined;
      if (!regular && !userHit) {
        userHit =
          uniqueTokenMatch(users, tokens[0]!, (row) => [
            row.name,
            row.bookingName,
          ]) ?? undefined;
      }
    } else if (tokens.length === 2 && tokens[1]!.length <= 2) {
      const prefix = tokens[1]!.replace(/\./g, "");
      const hits = regulars.filter((row) => {
        const parts = nameTokens(row.displayName);
        return parts[0] === tokens[0] && (parts.at(-1) ?? "").startsWith(prefix);
      });
      if (hits.length === 1) regular = hits[0];
    }
  }
  if (!regular && userHit) {
    const linked = regulars.filter((row) => row.userId === userHit.id);
    if (linked.length === 1) regular = linked[0];
  }
  if (regular) {
    return {
      playerUserId: regular.userId ?? userHit?.id ?? null,
      handicapIndex:
        toHandicapNumber(regular.handicapIndex) ??
        toHandicapNumber(regular.user?.handicapIndex) ??
        toHandicapNumber(userHit?.handicapIndex),
      gender: regular.user?.gender ?? userHit?.gender ?? null,
      isVisitor: isSheetVisitor({
        matchedRegular: true,
        userRole: userHit?.role ?? null,
      }),
      homeClub: regular.homeClub ?? regular.user?.homeClub ?? userHit?.homeClub ?? null,
      nonHandicapped: false,
      canFlagVisitor: false,
    };
  }
  if (userHit) {
    return {
      playerUserId: userHit.id,
      handicapIndex: toHandicapNumber(userHit.handicapIndex),
      gender: userHit.gender,
      isVisitor: isSheetVisitor({
        matchedRegular: false,
        userRole: userHit.role,
      }),
      homeClub: userHit.homeClub,
      nonHandicapped:
        isSheetVisitor({
          matchedRegular: false,
          userRole: userHit.role,
        }) && Boolean(userHit.nonHandicapped),
      canFlagVisitor: userHit.role !== "MEMBER",
    };
  }

  return {
    playerUserId: null,
    handicapIndex: null,
    gender: null,
    isVisitor: true,
    homeClub: null,
    nonHandicapped: false,
    canFlagVisitor: true,
  };
}

/** Manual visitor flag applies only when the booked name is not a club member. */
export function sheetVisitorWithOverride(params: {
  computedVisitor: boolean;
  canFlagVisitor: boolean;
  visitorFromOtherClub: boolean;
}): boolean {
  if (params.visitorFromOtherClub && params.canFlagVisitor) return true;
  return params.computedVisitor;
}

function allowanceForPosition(
  day: {
    playerCount: number;
    handicapAllowance: unknown;
    handicapAllowances: unknown[];
  },
  position: number,
): number {
  const fallback = decimalToNumber(day.handicapAllowance) || 100;
  if (day.playerCount === 4) {
    const per = day.handicapAllowances?.[position - 1];
    const n = decimalToNumber(per);
    return n || fallback;
  }
  return fallback;
}

/** Club listing or a registered member is not a visitor on the tee sheet. */
export function isSheetVisitor(params: {
  matchedRegular: boolean;
  userRole: "MEMBER" | "GUEST" | "ADMIN" | null;
}): boolean {
  if (params.matchedRegular) return false;
  if (params.userRole === "MEMBER") return false;
  return true;
}

/** Listing HI wins when present; otherwise keep a typed visitor index. */
export function nextPlaceHandicapIndex(params: {
  listingIndex: number | null;
  existingIndex: number | null;
  keepManualIndex: boolean;
}): number | null {
  if (params.keepManualIndex && params.existingIndex != null) {
    return params.existingIndex;
  }
  return params.listingIndex ?? params.existingIndex;
}

export async function snapshotHandicapsForPlace(params: {
  placeId: string;
  playerName: string;
  position: number;
  day: {
    playerCount: number;
    handicapAllowance: unknown;
    handicapAllowances: unknown[];
  };
  keepManualIndex?: boolean;
}): Promise<void> {
  const settings = await getClubSettings();
  const ratings = clubRatingsFromSettings(settings);
  const existing = await prisma.bookingPlace.findUnique({
    where: { id: params.placeId },
    select: { handicapIndex: true, playerUserId: true },
  });
  const match = await matchPlayerHandicap(params.playerName);
  const existingIndex = toHandicapNumber(existing?.handicapIndex);
  const keepManual =
    Boolean(params.keepManualIndex) && existingIndex != null;
  const nonHandicapped =
    match.isVisitor && match.nonHandicapped && !keepManual;
  const handicapIndex = nonHandicapped
    ? null
    : nextPlaceHandicapIndex({
        listingIndex: match.handicapIndex,
        existingIndex,
        keepManualIndex: Boolean(params.keepManualIndex),
      });
  const allowance = allowanceForPosition(params.day, params.position);
  const playing =
    handicapIndex == null
      ? { yellow: null, red: null }
      : computePlayingHandicaps({
          handicapIndex,
          allowancePercent: allowance,
          ratings,
          gender: match.gender,
        });

  await prisma.bookingPlace.update({
    where: { id: params.placeId },
    data: {
      playerUserId: match.playerUserId,
      handicapIndex,
      playingHandicapYellow: playing.yellow,
      playingHandicapRed: playing.red,
    },
  });
}

export async function refreshPlacePlayingHandicaps(placeId: string): Promise<void> {
  const place = await prisma.bookingPlace.findUnique({
    where: { id: placeId },
    include: {
      slot: { include: { day: true } },
      player: { select: { gender: true } },
    },
  });
  if (!place) return;
  const hi = toHandicapNumber(place.handicapIndex);
  if (hi == null) {
    await prisma.bookingPlace.update({
      where: { id: placeId },
      data: { playingHandicapYellow: null, playingHandicapRed: null },
    });
    return;
  }
  const settings = await getClubSettings();
  const playing = computePlayingHandicaps({
    handicapIndex: hi,
    allowancePercent: allowanceForPosition(place.slot.day, place.position),
    ratings: clubRatingsFromSettings(settings),
    gender: place.player?.gender,
  });
  await prisma.bookingPlace.update({
    where: { id: placeId },
    data: {
      playingHandicapYellow: playing.yellow,
      playingHandicapRed: playing.red,
    },
  });
}

export async function ensureDayHandicaps(dayId: string): Promise<void> {
  const day = await prisma.playingDay.findUnique({
    where: { id: dayId },
    include: {
      slots: {
        include: {
          places: { where: { booking: { cancelledAt: null } } },
        },
      },
    },
  });
  if (!day) return;
  for (const slot of day.slots) {
    for (const place of slot.places) {
      await snapshotHandicapsForPlace({
        placeId: place.id,
        playerName: place.playerName,
        position: place.position,
        day,
        keepManualIndex: place.handicapIndex != null,
      });
    }
  }
}

export function sheetHandicapFields(place: {
  handicapIndex: unknown;
  playingHandicapYellow: number | null;
  playingHandicapRed: number | null;
}): {
  handicapIndex: number | null;
  playingHandicapYellow: number | null;
  playingHandicapRed: number | null;
} {
  return {
    handicapIndex: toHandicapNumber(place.handicapIndex),
    playingHandicapYellow: place.playingHandicapYellow,
    playingHandicapRed: place.playingHandicapRed,
  };
}

export async function visitorFlagsForNames(
  names: string[],
): Promise<Map<string, boolean>> {
  const flags = new Map<string, boolean>();
  for (const name of names) {
    const match = await matchPlayerHandicap(name);
    flags.set(normalizePlayerNameKey(name), match.isVisitor);
  }
  return flags;
}

export async function visitorStateForPlace(place: {
  playerName: string;
  visitorFromOtherClub?: boolean | null;
}): Promise<{
  isVisitor: boolean;
  canFlagVisitor: boolean;
  visitorFromOtherClub: boolean;
}> {
  const match = await matchPlayerHandicap(place.playerName);
  const visitorFromOtherClub =
    Boolean(place.visitorFromOtherClub) && match.canFlagVisitor;
  return {
    isVisitor: sheetVisitorWithOverride({
      computedVisitor: match.isVisitor,
      canFlagVisitor: match.canFlagVisitor,
      visitorFromOtherClub,
    }),
    canFlagVisitor: match.canFlagVisitor,
    visitorFromOtherClub,
  };
}

export async function nonHandicappedFlagsForNames(
  names: string[],
): Promise<Map<string, boolean>> {
  const flags = new Map<string, boolean>();
  for (const name of names) {
    const match = await matchPlayerHandicap(name);
    flags.set(
      normalizePlayerNameKey(name),
      match.isVisitor && match.nonHandicapped,
    );
  }
  return flags;
}

export async function refreshAllBookedHandicaps(): Promise<number> {
  const places = await prisma.bookingPlace.findMany({
    where: { booking: { cancelledAt: null } },
    include: { slot: { include: { day: true } } },
  });
  for (const place of places) {
    await snapshotHandicapsForPlace({
      placeId: place.id,
      playerName: place.playerName,
      position: place.position,
      day: place.slot.day,
      keepManualIndex: false,
    });
  }
  return places.length;
}
