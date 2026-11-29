import { describe, expect, it } from "vitest";
import { parseInternationalMobile, e164Digits } from "./phone";

describe("parseInternationalMobile", () => {
  it("accepts +27 E.164", () => {
    const r = parseInternationalMobile("+27821234567");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.e164).toBe("+27821234567");
      expect(r.digits).toBe("27821234567");
    }
  });

  it("accepts spaced +27", () => {
    const r = parseInternationalMobile("+27 82 123 4567");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.e164).toBe("+27821234567");
  });

  it("rejects local 0… without country code", () => {
    const r = parseInternationalMobile("0821234567");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/\+/);
  });

  it("rejects missing plus", () => {
    const r = parseInternationalMobile("27821234567");
    expect(r.ok).toBe(false);
  });
});

describe("e164Digits", () => {
  it("strips plus", () => {
    expect(e164Digits("+27821234567")).toBe("27821234567");
  });
});
