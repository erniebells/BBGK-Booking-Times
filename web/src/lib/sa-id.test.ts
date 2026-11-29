import { describe, expect, it } from "vitest";
import { isValidSaId, isValidSaIdChecksum } from "./sa-id";

describe("isValidSaIdChecksum", () => {
  // Well-known valid demo ID used in seed (checksum-valid).
  it("accepts seed demo ID 8001015009087", () => {
    expect(isValidSaId("8001015009087")).toBe(true);
  });

  it("rejects wrong checksum", () => {
    expect(isValidSaIdChecksum("8001015009088")).toBe(false);
  });

  it("rejects non-13-digit", () => {
    expect(isValidSaId("123")).toBe(false);
  });

  it("rejects impossible month", () => {
    expect(isValidSaIdChecksum("8013015009087")).toBe(false);
  });
});
