import { describe, expect, it } from "vitest";
import {
  findDuplicatePlayerNameKeys,
  normalizePlayerNameKey,
} from "./player-name";

describe("normalizePlayerNameKey", () => {
  it("trims and lowercases", () => {
    expect(normalizePlayerNameKey("  Ernest  Bell ")).toBe("ernest bell");
  });
});

describe("findDuplicatePlayerNameKeys", () => {
  it("flags names that appear twice", () => {
    const dupes = findDuplicatePlayerNameKeys([
      { playerName: "Alice" },
      { playerName: "Bob" },
      { playerName: "alice" },
    ]);
    expect([...dupes]).toEqual(["alice"]);
  });

  it("ignores unique names", () => {
    expect(
      findDuplicatePlayerNameKeys([
        { playerName: "A" },
        { playerName: "B" },
      ]).size,
    ).toBe(0);
  });

  it("collapses inner whitespace when matching", () => {
    const dupes = findDuplicatePlayerNameKeys([
      { playerName: "Ernest  Roux" },
      { playerName: "Ernest Roux" },
    ]);
    expect([...dupes]).toEqual(["ernest roux"]);
  });
});
