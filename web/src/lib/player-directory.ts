import { prisma } from "./prisma";
import { normalizePlayerNameKey } from "./player-name";

export type PlayerDirectoryKind = "member" | "regular" | "guest";

export type PlayerDirectoryEntry = {
  name: string;
  kind: PlayerDirectoryKind;
  aliases: string[];
};

export type TeeSheetNameChoice = {
  name: string;
  kind: "member" | "regular";
};

const KIND_RANK: Record<PlayerDirectoryKind, number> = {
  member: 0,
  regular: 1,
  guest: 2,
};

export function presentPlayerName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  if (trimmed.includes(",")) {
    const [last, first] = trimmed.split(",", 2).map((part) => part.trim());
    if (first && last) return presentPlayerName(`${first} ${last}`);
  }
  if (trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .replace(/(^|[\s'-])\w/g, (part) => part.toUpperCase());
  }
  return trimmed;
}

function nameTokens(value: string): string[] {
  return normalizePlayerNameKey(value)
    .replace(/[.,]/g, " ")
    .split(" ")
    .filter(Boolean);
}

function entryKeys(entry: PlayerDirectoryEntry): string[] {
  const keys = new Set<string>();
  for (const value of [entry.name, ...entry.aliases]) {
    const key = normalizePlayerNameKey(value);
    if (key) keys.add(key);
    if (value.includes(",")) {
      const [last, first] = value.split(",", 2).map((part) => part.trim());
      const swapped = normalizePlayerNameKey(`${first} ${last}`);
      if (swapped) keys.add(swapped);
    }
  }
  return [...keys];
}

function findEntry(
  entries: PlayerDirectoryEntry[],
  name: string,
): PlayerDirectoryEntry | undefined {
  const key = normalizePlayerNameKey(presentPlayerName(name) || name);
  if (!key) return undefined;
  return entries.find((entry) => entryKeys(entry).includes(key));
}

function addAlias(entry: PlayerDirectoryEntry, alias: string) {
  const presented = presentPlayerName(alias) || alias.trim();
  if (!presented) return;
  const key = normalizePlayerNameKey(presented);
  if (!key || entryKeys(entry).includes(key)) return;
  entry.aliases.push(presented);
}

export function mergeDirectoryEntry(
  entries: PlayerDirectoryEntry[],
  incoming: PlayerDirectoryEntry,
): void {
  const existing =
    findEntry(entries, incoming.name) ??
    incoming.aliases.map((alias) => findEntry(entries, alias)).find(Boolean);
  if (!existing) {
    entries.push({
      name: presentPlayerName(incoming.name) || incoming.name.trim(),
      kind: incoming.kind,
      aliases: [],
    });
    const created = entries[entries.length - 1]!;
    for (const alias of incoming.aliases) addAlias(created, alias);
    if (incoming.name.includes(",")) addAlias(created, incoming.name);
    return;
  }
  if (KIND_RANK[incoming.kind] < KIND_RANK[existing.kind]) {
    existing.kind = incoming.kind;
    addAlias(existing, existing.name);
    existing.name = presentPlayerName(incoming.name) || incoming.name.trim();
  } else {
    addAlias(existing, incoming.name);
  }
  for (const alias of incoming.aliases) addAlias(existing, alias);
}

export function playerMatchesQuery(
  entry: PlayerDirectoryEntry,
  query: string,
): boolean {
  const qTokens = nameTokens(query);
  if (qTokens.length === 0) return false;
  const hayTokens = [entry.name, ...entry.aliases].flatMap(nameTokens);
  const haystack = normalizePlayerNameKey(
    [entry.name, ...entry.aliases].join(" "),
  );
  return qTokens.every(
    (token) =>
      hayTokens.some((part) => part.startsWith(token)) || haystack.includes(token),
  );
}

export function suggestDirectoryPlayers(
  entries: PlayerDirectoryEntry[],
  query: string,
  limit = 12,
): PlayerDirectoryEntry[] {
  const q = query.trim();
  if (q.length < 2) return [];
  const qKey = normalizePlayerNameKey(q);
  return entries
    .filter((entry) => playerMatchesQuery(entry, q))
    .sort((a, b) => {
      const aExact = normalizePlayerNameKey(a.name) === qKey ? 0 : 1;
      const bExact = normalizePlayerNameKey(b.name) === qKey ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aStarts = normalizePlayerNameKey(a.name).startsWith(qKey) ? 0 : 1;
      const bStarts = normalizePlayerNameKey(b.name).startsWith(qKey) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      if (KIND_RANK[a.kind] !== KIND_RANK[b.kind]) {
        return KIND_RANK[a.kind] - KIND_RANK[b.kind];
      }
      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);
}

export function teeSheetNameChoicesFromEntries(
  entries: PlayerDirectoryEntry[],
): TeeSheetNameChoice[] {
  return entries
    .filter(
      (entry): entry is PlayerDirectoryEntry & { kind: "member" | "regular" } =>
        entry.kind === "member" || entry.kind === "regular",
    )
    .map((entry) => ({ name: entry.name, kind: entry.kind }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadTeeSheetNameChoices(): Promise<TeeSheetNameChoice[]> {
  return teeSheetNameChoicesFromEntries(await loadPlayerDirectory());
}

export async function loadPlayerDirectory(): Promise<PlayerDirectoryEntry[]> {
  const [users, regulars, places] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: { in: ["MEMBER", "GUEST"] },
        status: { in: ["ACTIVE", "PENDING_APPROVAL"] },
      },
      select: { name: true, bookingName: true, role: true },
    }),
    prisma.regularPlayer.findMany({
      select: {
        displayName: true,
        bookingName: true,
        dotgolfName: true,
      },
    }),
    prisma.bookingPlace.findMany({
      where: { booking: { cancelledAt: null } },
      select: { playerName: true },
      distinct: ["playerName"],
    }),
  ]);

  const entries: PlayerDirectoryEntry[] = [];
  for (const user of users) {
    mergeDirectoryEntry(entries, {
      name: user.name,
      kind: user.role === "GUEST" ? "guest" : "member",
      aliases: user.bookingName ? [user.bookingName] : [],
    });
  }
  for (const regular of regulars) {
    mergeDirectoryEntry(entries, {
      name: regular.displayName || regular.dotgolfName,
      kind: "regular",
      aliases: [regular.bookingName, regular.dotgolfName].filter(
        (value): value is string => Boolean(value),
      ),
    });
  }
  for (const place of places) {
    mergeDirectoryEntry(entries, {
      name: place.playerName,
      kind: "guest",
      aliases: [],
    });
  }
  return entries;
}
