/** Normalize player names for duplicate / double-booking checks. */
export function normalizePlayerNameKey(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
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
