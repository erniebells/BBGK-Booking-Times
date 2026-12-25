import { prisma } from "./prisma";
import { CLUB_DISPLAY_NAME } from "./club";
import { presentPlayerName } from "./player-directory";
import { normalizePlayerNameKey } from "./player-name";
import { toHandicapNumber } from "./handicap";

export type ClubMemberChoice = {
  name: string;
  handicapIndex: number | null;
  membershipNumber: string | null;
};

export function clubMemberNamesFromRows(
  rows: Array<{ displayName: string; dotgolfName: string }>,
): string[] {
  const names = new Set<string>();
  for (const row of rows) {
    const name = presentPlayerName(row.displayName || row.dotgolfName);
    if (name) names.add(name);
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

export function isListedClubMemberName(name: string, choices: string[]): boolean {
  const key = normalizePlayerNameKey(name);
  if (!key) return false;
  return choices.some((choice) => normalizePlayerNameKey(choice) === key);
}

export function findClubMemberChoice(
  name: string,
  members: ClubMemberChoice[],
): ClubMemberChoice | null {
  const key = normalizePlayerNameKey(name);
  if (!key) return null;
  return (
    members.find((member) => normalizePlayerNameKey(member.name) === key) ?? null
  );
}

export function normalizeHomeClub(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim().replace(/\s+/g, " ");
  return trimmed.length > 0 ? trimmed : null;
}

export function isBoggomsbaaiHomeClub(homeClub: string | null | undefined): boolean {
  const key = normalizePlayerNameKey(homeClub ?? "");
  return (
    key === normalizePlayerNameKey(CLUB_DISPLAY_NAME) ||
    key === "boggomsbaai" ||
    key === "boggomsbaai golf club"
  );
}

function cleanMembershipNumber(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  return value.length > 0 ? value : null;
}

export function clubMemberChoicesFromRows(
  rows: Array<{
    displayName: string;
    dotgolfName: string;
    handicapIndex: unknown;
    membershipNumber?: string | null;
    user?: {
      golfMembershipNumber?: string | null;
      hnaMembershipNumber?: string | null;
    } | null;
  }>,
): ClubMemberChoice[] {
  const byKey = new Map<string, ClubMemberChoice>();
  for (const row of rows) {
    const name = presentPlayerName(row.displayName || row.dotgolfName);
    if (!name) continue;
    const key = normalizePlayerNameKey(name);
    const handicapIndex = toHandicapNumber(row.handicapIndex);
    const membershipNumber =
      cleanMembershipNumber(row.membershipNumber) ??
      cleanMembershipNumber(row.user?.hnaMembershipNumber) ??
      cleanMembershipNumber(row.user?.golfMembershipNumber);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { name, handicapIndex, membershipNumber });
      continue;
    }
    if (existing.handicapIndex == null && handicapIndex != null) {
      existing.handicapIndex = handicapIndex;
    }
    if (existing.membershipNumber == null && membershipNumber != null) {
      existing.membershipNumber = membershipNumber;
    }
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadClubMemberChoices(): Promise<string[]> {
  const rows = await prisma.regularPlayer.findMany({
    select: { displayName: true, dotgolfName: true },
  });
  return clubMemberNamesFromRows(rows);
}

export async function loadClubMemberDirectory(): Promise<ClubMemberChoice[]> {
  const rows = await prisma.regularPlayer.findMany({
    select: {
      displayName: true,
      dotgolfName: true,
      handicapIndex: true,
      membershipNumber: true,
      user: {
        select: { golfMembershipNumber: true, hnaMembershipNumber: true },
      },
    },
  });
  return clubMemberChoicesFromRows(rows);
}
