import { describe, expect, it } from "vitest";
import {
  BOOKING_WHATSAPP_CHANGE_RULE,
  buildAdminBookingAlertMessage,
  metaWhatsAppErrorHint,
  normalizeWhatsAppDigits,
  withBookingWhatsAppChangeRule,
} from "./notify";

describe("normalizeWhatsAppDigits", () => {
  it("converts SA local mobile to E.164 digits", () => {
    expect(normalizeWhatsAppDigits("0821234567")).toBe("27821234567");
  });

  it("strips + and spaces", () => {
    expect(normalizeWhatsAppDigits("+27 82 123 4567")).toBe("27821234567");
  });

  it("keeps already-international numbers", () => {
    expect(normalizeWhatsAppDigits("27821234567")).toBe("27821234567");
  });

  it("strips whatsapp: prefix (Twilio-style)", () => {
    expect(normalizeWhatsAppDigits("whatsapp:+27821234567")).toBe("27821234567");
  });
});

describe("withBookingWhatsAppChangeRule", () => {
  it("appends the 5 PM prior-day rule to the confirm WhatsApp body", () => {
    const body = withBookingWhatsAppChangeRule(
      "P1: Alice · P2: Bob · P3: Open · P4: Open",
    );
    expect(body).toContain("P1: Alice");
    expect(body).toContain(BOOKING_WHATSAPP_CHANGE_RULE);
    expect(BOOKING_WHATSAPP_CHANGE_RULE).toMatch(/5 PM the day before the play/);
  });

  it("does not duplicate the rule if it is already present", () => {
    const once = withBookingWhatsAppChangeRule("Fourball");
    expect(withBookingWhatsAppChangeRule(once)).toBe(once);
  });
});

describe("metaWhatsAppErrorHint", () => {
  it("flags API access blocked / 5258005 as Meta account block", () => {
    const body =
      '{"error":{"message":"API access blocked.","code":200,"type":"OAuthException","error_subcode":5258005}}';
    const hint = metaWhatsAppErrorHint(body);
    expect(hint).toMatch(/Meta blocked API access/);
    expect(hint).toMatch(/not a template-name mismatch/);
  });

  it("keeps 24h window hint for free-form session errors", () => {
    expect(metaWhatsAppErrorHint("(#131047) outside session")).toMatch(
      /24h window/,
    );
  });

  it("returns empty for unrelated errors", () => {
    expect(metaWhatsAppErrorHint('{"error":{"code":132001}}')).toBe("");
  });
});

describe("buildAdminBookingAlertMessage", () => {
  it("includes date, time, roster, and booker", () => {
    const msg = buildAdminBookingAlertMessage({
      dateLabel: "Sat 6 Dec 2025",
      timeLabel: "07:30",
      teeNumber: 1,
      shotgun: false,
      playerName: "Alice",
      slotNames: ["Alice", "Bob", "Open", "Open"],
      bookerName: "Charlie Booker",
    });
    expect(msg.subject).toBe("BBGK booking");
    expect(msg.text).toContain("Sat 6 Dec 2025, 07:30");
    expect(msg.text).toContain("Booked: Alice");
    expect(msg.text).toContain("P1: Alice · P2: Bob · P3: Open · P4: Open");
    expect(msg.text).toContain("Booker: Charlie Booker");
    expect(msg.templateBody.param1).toBe("Sat 6 Dec 2025, 07:30");
    expect(msg.templateBody.param2).toMatch(/Booker: Charlie Booker/);
    expect(msg.templateBody.param2).toMatch(/Just booked: Alice/);
  });

  it("includes tee number for shotgun", () => {
    const msg = buildAdminBookingAlertMessage({
      dateLabel: "Sun 7 Dec 2025",
      timeLabel: "08:00",
      teeNumber: 6,
      shotgun: true,
      playerName: "Dana",
      slotNames: ["Dana", "Open", "Open", "Open"],
      bookerName: null,
    });
    expect(msg.templateBody.param1).toBe("Sun 7 Dec 2025, 08:00 Tee 6");
    expect(msg.text).not.toContain("Booker:");
  });
});
