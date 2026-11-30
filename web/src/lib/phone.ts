/**
 * International mobile (E.164) validation for My Details / WhatsApp.
 * Requires a leading +, e.g. +27821234567 — rejects bare local 0… numbers.
 */

export type PhoneParseResult =
  | { ok: true; e164: string; digits: string }
  | { ok: false; error: string };

/** Digits only, no +. Used for Meta/Twilio APIs. */
export function e164Digits(e164OrRaw: string): string {
  let s = e164OrRaw.trim();
  if (s.startsWith("+")) s = s.slice(1);
  return s.replace(/\D/g, "");
}

/**
 * Require international format starting with +.
 * Accepts "+27 82 123 4567", "+27821234567". Rejects "0821234567".
 */
export function parseInternationalMobile(raw: string): PhoneParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: "Enter your mobile in international format, e.g. +27821234567.",
    };
  }
  if (!trimmed.startsWith("+")) {
    return {
      ok: false,
      error:
        "Mobile must start with + and country code (E.164). Example: +27821234567 — not 082…",
    };
  }
  const digits = trimmed.slice(1).replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return {
      ok: false,
      error:
        "Use the country code after +, not a leading 0. Example: +27821234567.",
    };
  }
  if (digits.length < 10 || digits.length > 15) {
    return {
      ok: false,
      error:
        "Enter a valid international mobile (10–15 digits after +), e.g. +27821234567.",
    };
  }
  // ZA mobiles: +27 + 9 digits starting with 6/7/8
  if (digits.startsWith("27") && digits.length === 11) {
    const national = digits.slice(2);
    if (!/^[6-8]\d{8}$/.test(national)) {
      return {
        ok: false,
        error: "South African mobile should look like +278XXXXXXXX (after +27).",
      };
    }
  }
  return { ok: true, e164: `+${digits}`, digits };
}
