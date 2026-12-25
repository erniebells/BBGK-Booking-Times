/** Normalize player names for duplicate / double-booking checks. */
export function normalizePlayerNameKey(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Provisional login uses "Player" until My Details is saved. */
export function playingNameFormDefault(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "player") return "";
  return trimmed;
}

/** Registration requires a given name and a surname. */
export function hasNameAndSurname(raw: string): boolean {
  const parts = raw.trim().split(/\s+/).filter(Boolean);
  return parts.length >= 2 && parts.every((part) => part.length > 0);
}

/** Playing name may be a nickname or a name and surname. Blank is not allowed. */
export function hasPlayingName(raw: string): boolean {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return false;
  return hasNameAndSurname(trimmed) || trimmed.split(" ").length === 1;
}

/**
 * Names that appear more than once across places on a sheet.
 * Keys are normalizePlayerNameKey results.
 */
export function findDuplicatePlayerNameKeys(
  places: { playerName: string }[],
): Set<string> {
  const counts = new Map<string, number>();
  for (const p of places) {
    const key = normalizePlayerNameKey(p.playerName);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const dupes = new Set<string>();
  for (const [key, n] of counts) {
    if (n > 1) dupes.add(key);
  }
  return dupes;
}
