/** Parse AuditLog.metadata JSON and format a short human-readable summary. */

export function parseAuditMetadata(
  raw: string | null | undefined,
): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Prefer playerName / playerNames from metadata for audit trail display. */
export function formatAuditPlayerSummary(
  metadata: Record<string, unknown> | null,
): string | null {
  if (!metadata) return null;
  const single = metadata.playerName;
  const oldName = metadata.oldPlayerName;
  if (
    typeof single === "string" &&
    single.trim() &&
    typeof oldName === "string" &&
    oldName.trim() &&
    oldName.trim() !== single.trim()
  ) {
    return `${oldName.trim()} → ${single.trim()}`;
  }
  if (typeof single === "string" && single.trim()) return single.trim();
  const many = metadata.playerNames;
  if (Array.isArray(many)) {
    const names = many
      .filter((n): n is string => typeof n === "string")
      .map((n) => n.trim())
      .filter(Boolean);
    if (names.length) return names.join(", ");
  }
  return null;
}

export function formatAuditMetaLine(
  metadata: Record<string, unknown> | null,
): string | null {
  if (!metadata) return null;
  const bits: string[] = [];
  const players = formatAuditPlayerSummary(metadata);
  if (players) bits.push(`players: ${players}`);
  if (typeof metadata.reference === "string" && metadata.reference) {
    bits.push(`ref ${metadata.reference}`);
  }
  if (typeof metadata.position === "number") {
    bits.push(`P${metadata.position}`);
  }
  if (typeof metadata.slotId === "string" && metadata.slotId) {
    bits.push(`slot ${metadata.slotId.slice(0, 8)}…`);
  }
  if (metadata.asAdmin === true) bits.push("admin");
  if (typeof metadata.title === "string" && metadata.title) {
    bits.push(metadata.title);
  }
  return bits.length ? bits.join(" · ") : null;
}

/** True when metadata JSON mentions this playing day (dayId field). */
export function auditMetadataMentionsDay(
  raw: string | null | undefined,
  dayId: string,
): boolean {
  if (!raw || !dayId) return false;
  const meta = parseAuditMetadata(raw);
  return meta?.dayId === dayId;
}
