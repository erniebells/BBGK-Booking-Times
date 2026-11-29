import { createHash } from "crypto";

/**
 * South African ID: 13 digits + official checksum (odd/even digit algorithm).
 * Also rejects impossible YYMMDD month/day.
 */
export function isValidSaIdChecksum(id: string): boolean {
  if (!/^\d{13}$/.test(id)) return false;

  const mm = Number(id.slice(2, 4));
  const dd = Number(id.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return false;

  let oddSum = 0;
  for (let i = 0; i < 12; i += 2) {
    oddSum += Number(id[i]);
  }
  let evenConcat = "";
  for (let i = 1; i < 12; i += 2) {
    evenConcat += id[i];
  }
  const evenDoubled = String(Number(evenConcat) * 2);
  let evenSum = 0;
  for (const ch of evenDoubled) {
    evenSum += Number(ch);
  }
  const total = oddSum + evenSum;
  const check = (10 - (total % 10)) % 10;
  return check === Number(id[12]);
}

/** SA ID must be exactly 13 digits with a valid checksum. */
export function isValidSaId(raw: string): boolean {
  const id = raw.trim();
  return isValidSaIdChecksum(id);
}

export function saIdLastFour(raw: string): string {
  const id = raw.trim();
  if (!isValidSaId(id)) {
    throw new Error("SA ID must be 13 digits with a valid checksum.");
  }
  return id.slice(-4);
}

/** One-way hash of the full ID — never store or return the raw value. */
export function hashSaId(raw: string): string {
  const id = raw.trim();
  if (!isValidSaId(id)) {
    throw new Error("SA ID must be 13 digits with a valid checksum.");
  }
  return createHash("sha256").update(`bbgk-sa-id:${id}`).digest("hex");
}

export function maskIdLastFour(lastFour: string | null | undefined): string {
  if (!lastFour || lastFour.length < 4) return "••••";
  return `•••••••••${lastFour.slice(-4)}`;
}
