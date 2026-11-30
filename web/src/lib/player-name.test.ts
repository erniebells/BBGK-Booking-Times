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
});
