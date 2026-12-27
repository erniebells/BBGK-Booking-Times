import {
  COMPETITION_FEE_RAND,
  entryFeeDisplayLines,
  isSponsorDay,
  NORMAL_DAY_ENTRY_FEE_RAND,
  prepaidFeeRand,
} from "./playing-day-settings";

export const PAY_COVER_SELF = "self";
export const PAY_COVER_PARTY = "party";
export const PAY_METHOD_CLUB = "club";
export const PAY_METHOD_SNAPSCAN = "snapscan";

export function parsePayCover(raw: string | null | undefined): "self" | "party" | null {
  const value = (raw ?? "").trim();
  if (value === PAY_COVER_SELF || value === PAY_COVER_PARTY) return value;
  return null;
}

export function parsePayMethod(
  raw: string | null | undefined,
): "club" | "snapscan" | null {
  const value = (raw ?? "").trim();
  if (value === PAY_METHOD_CLUB || value === PAY_METHOD_SNAPSCAN) return value;
  return null;
}

export function sheetShowsBookerPayment(paymentRequired: boolean): boolean {
  return paymentRequired;
}

/**
 * Booked tee-sheet cells stay uncluttered after a person has booked.
 * Payment choice is still captured on the booking form and kept in the database.
 */
export function sheetShowsBookedPaymentOnTeeSheet(): boolean {
  return false;
}

export function sheetFeeNote(
  sponsor: string | null | undefined,
  entryFee: number,
): string {
  return entryFeeDisplayLines(sponsor, entryFee).join(" · ");
}

export function bookerPaymentLabel(params: {
  payCover?: string | null;
  payMethod?: string | null;
  payFeeNote?: string | null;
}): string | null {
  const cover = parsePayCover(params.payCover);
  const method = parsePayMethod(params.payMethod);
  if (!cover || !method) return null;
  const coverText =
    cover === PAY_COVER_SELF
      ? "Pay for myself"
      : "Pay for the people I booked";
  const methodText =
    method === PAY_METHOD_CLUB ? "Pay at the club" : "Pay via SnapScan";
  const fee = params.payFeeNote?.trim();
  return fee ? `${coverText} · ${methodText} · ${fee}` : `${coverText} · ${methodText}`;
}

/** Tee-sheet cell label: wrap the saved choice, hide it once the place is booked. */
export function teeSheetBookedPaymentLabel(params: {
  payCover?: string | null;
  payMethod?: string | null;
  payFeeNote?: string | null;
}): string | null {
  if (!sheetShowsBookedPaymentOnTeeSheet()) return null;
  return bookerPaymentLabel(params);
}

/** Club SnapScan pay URL supplied for this booking flow. */
export const SNAPSCAN_PAY_URL = "https://pos.snapscan.io/qr/yt6F1eid";

export function snapscanPayUrl(params: {
  reference?: string;
  amountCents?: number | null;
}): string {
  const url = new URL(SNAPSCAN_PAY_URL);
  const reference = params.reference?.trim();
  if (reference) {
    url.searchParams.set("id", reference);
  }
  if (params.amountCents != null && params.amountCents > 0) {
    url.searchParams.set("amount", String(Math.round(params.amountCents)));
  }
  return url.toString();
}

/** Use a fee only when the sheet note shows exactly one rand amount. */
export function singleFeeAmountCents(feeNote: string | null | undefined): number | null {
  const matches = [...(feeNote ?? "").matchAll(/R(\d+)/g)].map((m) => Number(m[1]));
  if (matches.length !== 1 || !Number.isFinite(matches[0])) return null;
  return matches[0]! * 100;
}

export type PlayerFeeFlags = {
  greenFeesPrepaid?: boolean | null;
  isJunior?: boolean | null;
  isClubMember?: boolean | null;
};

/**
 * Rand payable by one player.
 * Sponsor days use the sheet entry fee, or the prepaid amount when that flag is set.
 * Saturday competition fees stay unknown unless the player category is known.
 * Returns 0 when the day has no fee, and null when the amount cannot be determined.
 */
export function playerPayableFeeRand(
  params: {
    sponsor?: string | null;
    entryFee: number;
  } & PlayerFeeFlags,
): number | null {
  const entryFee = Math.round(params.entryFee);
  if (!Number.isFinite(entryFee) || entryFee <= 0) return 0;

  if (isSponsorDay(params.sponsor)) {
    return params.greenFeesPrepaid ? prepaidFeeRand(entryFee) : entryFee;
  }

  if (params.greenFeesPrepaid || params.isJunior) {
    return COMPETITION_FEE_RAND;
  }
  if (params.isClubMember) {
    return NORMAL_DAY_ENTRY_FEE_RAND;
  }
  return null;
}

/**
 * SnapScan amount in cents for this booking.
 * Self cover uses that player's fee; party cover sums every booked player.
 * Returns null when any needed fee is unknown or the total is not positive.
 */
export function bookingPayableAmountCents(params: {
  payCover?: string | null;
  selfFeeRand?: number | null;
  partyFeeRands?: Array<number | null | undefined>;
}): number | null {
  const cover = parsePayCover(params.payCover) ?? PAY_COVER_SELF;
  if (cover === PAY_COVER_SELF) {
    return positiveFeeCents(params.selfFeeRand);
  }

  const fees = params.partyFeeRands ?? [];
  if (fees.length === 0) return null;
  let totalRand = 0;
  for (const fee of fees) {
    if (fee == null || !Number.isFinite(fee) || fee < 0) return null;
    totalRand += Math.round(fee);
  }
  return totalRand > 0 ? totalRand * 100 : null;
}

function positiveFeeCents(feeRand: number | null | undefined): number | null {
  if (feeRand == null || !Number.isFinite(feeRand)) return null;
  const rand = Math.round(feeRand);
  return rand > 0 ? rand * 100 : null;
}

/** Prefer a computed payable amount; otherwise use a single-amount fee note. */
export function snapscanAmountCents(params: {
  payableAmountCents?: number | null;
  feeNote?: string | null;
}): number | null {
  if (params.payableAmountCents != null && params.payableAmountCents > 0) {
    return Math.round(params.payableAmountCents);
  }
  if (params.payableAmountCents === 0) return null;
  return singleFeeAmountCents(params.feeNote);
}

export type SnapscanPaymentPayload = {
  id?: number | string;
  status?: string;
  merchantReference?: string | null;
  totalAmount?: number | null;
  transactionType?: string | null;
  type?: string | null;
};

export function parseSnapscanWebhookPayload(
  raw: string,
): SnapscanPaymentPayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as SnapscanPaymentPayload;
    if (parsed && typeof parsed === "object") return parsed;
  } catch {
    return null;
  }
  return null;
}

export function snapscanPaymentCompleted(payload: SnapscanPaymentPayload): boolean {
  if (payload.type) return false;
  if (payload.transactionType && payload.transactionType !== "payment") {
    return false;
  }
  return payload.status === "completed";
}
