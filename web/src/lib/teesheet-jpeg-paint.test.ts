import { describe, expect, it } from "vitest";
import { wrapTextToLines } from "./teesheet-jpeg-paint";

describe("wrapTextToLines", () => {
  const measure = (s: string) => s.length;

  it("keeps short text on one line", () => {
    expect(wrapTextToLines("Shotgun", 40, 2, measure)).toEqual(["Shotgun"]);
  });

  it("wraps to two centred-ready lines within max width", () => {
    const text =
      "Shotgun start 10:30 — please arrive by 09:45 for registration and carts";
    const lines = wrapTextToLines(text, 36, 2, measure);
    expect(lines.length).toBe(2);
    expect(lines.every((l) => l.length <= 36 || l.endsWith("…"))).toBe(true);
    expect(lines.join(" ")).toContain("Shotgun");
  });

  it("does not emit empty lines for blank input", () => {
    expect(wrapTextToLines("   ", 40, 2, measure)).toEqual([]);
  });
});
