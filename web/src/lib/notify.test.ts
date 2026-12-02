import { describe, expect, it } from "vitest";
import { metaWhatsAppErrorHint, normalizeWhatsAppDigits } from "./notify";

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
