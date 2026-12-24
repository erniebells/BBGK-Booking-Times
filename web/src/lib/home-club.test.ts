import { describe, expect, it } from "vitest";
import {
  bookedPlayersWithoutHomeClub,
  NO_HOME_CLUB_HANDICAP_NOTE,
  normalizeHomeClub,
  playerHasNoHomeClub,
} from "./home-club";

describe("normalizeHomeClub", () => {
  it("trims a club name", () => {
    expect(normalizeHomeClub("  Royal Cape  ")).toBe("Royal Cape");
  });

  it("stores blank as null so Handicap Index can stay optional", () => {
    expect(normalizeHomeClub("")).toBeNull();
    expect(normalizeHomeClub("   ")).toBeNull();
    expect(normalizeHomeClub(undefined)).toBeNull();
  });

  it("keeps a typed club even if no-home-club is ticked", () => {
    expect(normalizeHomeClub("Royal Cape", true)).toBe("Royal Cape");
  });

  it("stores null when no-home-club is ticked and the name is blank", () => {
    expect(normalizeHomeClub("  ", true)).toBeNull();
  });
});

describe("playerHasNoHomeClub", () => {
  it("treats missing or blank as no home club", () => {
    expect(playerHasNoHomeClub(null)).toBe(true);
    expect(playerHasNoHomeClub("")).toBe(true);
    expect(playerHasNoHomeClub("  ")).toBe(true);
    expect(playerHasNoHomeClub("Boggomsbaai Golf Club")).toBe(false);
  });
});

describe("bookedPlayersWithoutHomeClub", () => {
  it("lists booked names that match a registered player with no home club", () => {
    const matches = bookedPlayersWithoutHomeClub(
      ["Alice Visitor", "Bob Member", "Guest Name"],
      [
        { name: "Alice Visitor", homeClub: null },
        { name: "Bob Member", homeClub: "Pinnacle Point" },
      ],
    );
    expect(matches).toEqual([{ playerName: "Alice Visitor", homeClub: null }]);
  });

  it("matches names case-insensitively and skips duplicates", () => {
    const matches = bookedPlayersWithoutHomeClub(
      ["alice visitor", "Alice Visitor"],
      [{ name: "Alice Visitor", homeClub: "  " }],
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]?.playerName).toBe("alice visitor");
  });
});

describe("NO_HOME_CLUB_HANDICAP_NOTE", () => {
  it("states that Handicap Index stays optional", () => {
    expect(NO_HOME_CLUB_HANDICAP_NOTE).toMatch(/Handicap Index stays optional/i);
    expect(NO_HOME_CLUB_HANDICAP_NOTE).toMatch(/may not have a Handicap Index/i);
  });
});
