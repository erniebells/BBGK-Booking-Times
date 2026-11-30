import { describe, expect, it } from "vitest";
import {
  PUBLIC_BOOKINGS_URL,
  bookingShareMessage,
  memberInviteMessage,
  shareWhatsAppUrl,
} from "./public-url";

describe("public-url share helpers", () => {
  it("builds member invite with canonical URL", () => {
    expect(memberInviteMessage()).toContain(PUBLIC_BOOKINGS_URL);
    expect(memberInviteMessage()).toContain("Boggomsbaai");
  });

  it("encodes WhatsApp wa.me link", () => {
    const href = shareWhatsAppUrl("Hello\nhttps://bookings.boggomsgolf.co.za");
    expect(href.startsWith("https://wa.me/?text=")).toBe(true);
    expect(href).toContain(encodeURIComponent("https://bookings.boggomsgolf.co.za"));
  });

  it("builds booking share text", () => {
    const text = bookingShareMessage({
      dateLabel: "Sat 6 Dec 2025",
      timeLabel: "07:30",
      teeLabel: "Tee 4",
      players: "P1: Alice · P2: Open",
    });
    expect(text).toContain("07:30");
    expect(text).toContain("Tee 4");
    expect(text).toContain(PUBLIC_BOOKINGS_URL);
  });
});
