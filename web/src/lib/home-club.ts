import { normalizePlayerNameKey } from "./player-name";

/** Shown when a player left Home club blank or ticked “I have no home club”. */
export const NO_HOME_CLUB_HANDICAP_NOTE =
  "This player has no home club and may not have a Handicap Index. Handicap Index stays optional.";

/** Short admin/sheet label when Home club is empty. */
export const NO_HOME_CLUB_SHEET_LABEL =
  "No home club — may have no Handicap Index";

export type HomeClubSheetMatch = {
  playerName: string;
  homeClub: string | null;
};

/**
 * Trim optional home club. A typed club name wins. Empty, whitespace, or an
 * explicit “no home club” tick with a blank name stores null.
 */
export function normalizeHomeClub(
  raw: string | undefined | null,
  noHomeClub?: boolean,
): string | null {
  const trimmed = (raw ?? "").trim();
  if (trimmed.length > 0) return trimmed;
  if (noHomeClub) return null;
  return null;
}

/** True when the stored home club is missing (null / blank). */
export function playerHasNoHomeClub(
  homeClub: string | null | undefined,
): boolean {
  return !(homeClub ?? "").trim();
}

/**
 * Admin sheet helper: booked place names that match a registered player
 * whose home club is empty. Unregistered guest names are omitted.
 */
export function bookedPlayersWithoutHomeClub(
  placeNames: string[],
  users: { name: string; homeClub: string | null }[],
): HomeClubSheetMatch[] {
  const byKey = new Map<string, { name: string; homeClub: string | null }>();
  for (const user of users) {
    const key = normalizePlayerNameKey(user.name);
    if (!key || byKey.has(key)) continue;
    byKey.set(key, user);
  }

  const seen = new Set<string>();
  const matches: HomeClubSheetMatch[] = [];
  for (const raw of placeNames) {
    const key = normalizePlayerNameKey(raw);
    if (!key || seen.has(key)) continue;
    const user = byKey.get(key);
    if (!user || !playerHasNoHomeClub(user.homeClub)) continue;
    seen.add(key);
    matches.push({ playerName: raw.trim(), homeClub: null });
  }
  return matches;
}
