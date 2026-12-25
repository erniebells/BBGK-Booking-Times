import { prisma } from "./prisma";
import { toHandicapNumber } from "./handicap";
import { presentPlayerName } from "./player-directory";
import { normalizePlayerNameKey } from "./player-name";
import { formatClubDate, formatClubTimeHhMm } from "./slots";

export type HandicapDirectoryUser = {
  id: string;
  name: string;
  bookingName: string | null;
  handicapIndex: unknown;
  nonHandicapped?: boolean;
};

export type HandicapDirectoryRegular = {
  displayName: string;
  bookingName: string | null;
  dotgolfName: string;
  handicapIndex: unknown;
  userId: string | null;
  user?: { handicapIndex: unknown } | null;
};

export type HandicapCertainty = {
  certain: boolean;
  matchedName: string | null;
  matchedIndex: number | null;
  candidates: string[];
  reason: string;
};

export type UncertainHandicapBooking = {
  placeId: string;
  dayId: string;
  dayTitle: string;
  dateLabel: string;
  timeLabel: string;
  teeNumber: number;
  playerName: string;
  handicapIndex: number | null;
  reason: string;
  candidates: string[];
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

function displayName(raw: string): string {
  return presentPlayerName(raw) || raw.trim();
}

function userNames(row: HandicapDirectoryUser): Array<string | null> {
  return [row.name, row.bookingName];
}

function regularNames(row: HandicapDirectoryRegular): Array<string | null> {
  return [row.displayName, row.bookingName, row.dotgolfName];
}

function regularIndex(row: HandicapDirectoryRegular): number | null {
  return (
    toHandicapNumber(row.handicapIndex) ??
    toHandicapNumber(row.user?.handicapIndex)
  );
}

function tokenHits<T>(
  rows: T[],
  token: string,
  namesOf: (row: T) => Array<string | null | undefined>,
): T[] {
  return rows.filter((row) =>
    namesOf(row).some((name) => nameTokens(name ?? "").includes(token)),
  );
}

function prefixHits(
  regulars: HandicapDirectoryRegular[],
  first: string,
  prefix: string,
): HandicapDirectoryRegular[] {
  return regulars.filter((row) => {
    const parts = nameTokens(row.displayName);
    return parts[0] === first && (parts.at(-1) ?? "").startsWith(prefix);
  });
}

function queryCandidateNames(
  playerName: string,
  users: HandicapDirectoryUser[],
  regulars: HandicapDirectoryRegular[],
): string[] {
  const tokens = nameTokens(playerName);
  if (tokens.length === 0) return [];
  const names = new Set<string>();
  const add = (raw: string) => {
    const shown = displayName(raw);
    if (shown) names.add(shown);
  };

  for (const user of users) {
    const parts = userNames(user).flatMap((name) => nameTokens(name ?? ""));
    if (tokens.every((token) => parts.some((part) => part.startsWith(token)))) {
      add(user.name);
    }
  }
  for (const regular of regulars) {
    const parts = regularNames(regular).flatMap((name) => nameTokens(name ?? ""));
    if (tokens.every((token) => parts.some((part) => part.startsWith(token)))) {
      add(regular.displayName);
    }
  }
  return [...names].slice(0, 6);
}

function uniqueOrNull<T>(hits: T[]): T | null {
  return hits.length === 1 ? hits[0]! : null;
}

export function assessHandicapCertainty(
  playerName: string,
  users: HandicapDirectoryUser[],
  regulars: HandicapDirectoryRegular[],
): HandicapCertainty {
  const key = normalizePlayerNameKey(playerName);
  const candidates = queryCandidateNames(playerName, users, regulars);
  if (!key) {
    return {
      certain: false,
      matchedName: null,
      matchedIndex: null,
      candidates,
      reason: "No player name is on this booking.",
    };
  }

  const user = users.find((row) => nameKeys(...userNames(row)).includes(key));
  if (user) {
    const matchedIndex = toHandicapNumber(user.handicapIndex);
    const matchedName = displayName(user.name);
    if (matchedIndex == null) {
      return {
        certain: false,
        matchedName,
        matchedIndex,
        candidates: [matchedName],
        reason: `Matched ${matchedName}, but no handicap index is on file.`,
      };
    }
    return {
      certain: true,
      matchedName,
      matchedIndex,
      candidates: [matchedName],
      reason: "",
    };
  }

  let regular = regulars.find((row) =>
    nameKeys(...regularNames(row)).includes(key),
  );
  if (!regular) {
    const tokens = nameTokens(playerName);
    if (tokens.length === 1) {
      regular =
        uniqueOrNull(tokenHits(regulars, tokens[0]!, regularNames)) ?? undefined;
      if (!regular) {
        const userHit = uniqueOrNull(tokenHits(users, tokens[0]!, userNames));
        if (userHit) {
          const matchedIndex = toHandicapNumber(userHit.handicapIndex);
          const matchedName = displayName(userHit.name);
          if (matchedIndex == null) {
            return {
              certain: false,
              matchedName,
              matchedIndex,
              candidates: [matchedName],
              reason: `Matched ${matchedName}, but no handicap index is on file.`,
            };
          }
          return {
            certain: true,
            matchedName,
            matchedIndex,
            candidates: [matchedName],
            reason: "",
          };
        }
      }
    } else if (tokens.length === 2 && tokens[1]!.length <= 2) {
      const prefix = tokens[1]!.replace(/\./g, "");
      regular = uniqueOrNull(prefixHits(regulars, tokens[0]!, prefix)) ?? undefined;
    }
  }

  if (regular) {
    const matchedIndex = regularIndex(regular);
    const matchedName = displayName(regular.displayName);
    if (matchedIndex == null) {
      return {
        certain: false,
        matchedName,
        matchedIndex,
        candidates: [matchedName],
        reason: `Matched ${matchedName}, but no handicap index is on file.`,
      };
    }
    return {
      certain: true,
      matchedName,
      matchedIndex,
      candidates: [matchedName],
      reason: "",
    };
  }

  if (candidates.length > 1) {
    return {
      certain: false,
      matchedName: null,
      matchedIndex: null,
      candidates,
      reason: `More than one player could match: ${candidates.join(", ")}.`,
    };
  }
  if (candidates.length === 1) {
    return {
      certain: false,
      matchedName: null,
      matchedIndex: null,
      candidates,
      reason: `Possible match ${candidates[0]}, but the booked name is not certain.`,
    };
  }
  return {
    certain: false,
    matchedName: null,
    matchedIndex: null,
    candidates,
    reason: "No member or regular matched this name.",
  };
}

export function bookingNeedsHandicapHelp(params: {
  placeIndex: number | null;
  certainty: HandicapCertainty;
}): boolean {
  return !params.certainty.certain || params.placeIndex == null;
}

export async function listUncertainHandicapBookings(): Promise<
  UncertainHandicapBooking[]
> {
  const [users, regulars, places] = await Promise.all([
    prisma.user.findMany({
      where: { role: { not: "ADMIN" } },
      select: {
        id: true,
        name: true,
        bookingName: true,
        handicapIndex: true,
        nonHandicapped: true,
      },
    }),
    prisma.regularPlayer.findMany({
      select: {
        displayName: true,
        bookingName: true,
        dotgolfName: true,
        handicapIndex: true,
        userId: true,
        user: { select: { handicapIndex: true } },
      },
    }),
    prisma.bookingPlace.findMany({
      where: {
        booking: { cancelledAt: null },
        slot: { day: { status: { in: ["DRAFT", "PUBLISHED"] } } },
      },
      include: {
        slot: { include: { day: true } },
      },
      orderBy: [{ slot: { startsAt: "asc" } }, { position: "asc" }],
    }),
  ]);

  const rows: UncertainHandicapBooking[] = [];
  for (const place of places) {
    const certainty = assessHandicapCertainty(place.playerName, users, regulars);
    const placeIndex = toHandicapNumber(place.handicapIndex);
    const matchedUser = users.find((row) =>
      nameKeys(row.name, row.bookingName).includes(
        normalizePlayerNameKey(place.playerName),
      ),
    );
    if (matchedUser?.nonHandicapped && placeIndex == null) continue;
    if (!bookingNeedsHandicapHelp({ placeIndex, certainty })) continue;
    const reason =
      placeIndex == null && certainty.certain
        ? "Handicap index is missing on this booking."
        : certainty.reason || "Handicap index is missing on this booking.";
    rows.push({
      placeId: place.id,
      dayId: place.slot.dayId,
      dayTitle: place.slot.day.title,
      dateLabel: formatClubDate(place.slot.day.date),
      timeLabel: formatClubTimeHhMm(place.slot.startsAt),
      teeNumber: place.slot.teeNumber,
      playerName: place.playerName,
      handicapIndex: placeIndex,
      reason,
      candidates: certainty.candidates,
    });
  }
  return rows;
}
