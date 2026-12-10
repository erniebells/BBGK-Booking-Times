import { describe, expect, it } from "vitest";
import {
  auditMetadataMentionsDay,
  formatAuditMetaLine,
  formatAuditPlayerSummary,
  parseAuditMetadata,
} from "./audit-format";

describe("parseAuditMetadata", () => {
  it("parses object JSON", () => {
    expect(parseAuditMetadata('{"playerName":"Alice"}')).toEqual({
      playerName: "Alice",
    });
  });

  it("returns null for junk", () => {
    expect(parseAuditMetadata("not-json")).toBeNull();
    expect(parseAuditMetadata(null)).toBeNull();
  });
});

describe("formatAuditPlayerSummary", () => {
  it("prefers playerName", () => {
    expect(
      formatAuditPlayerSummary({ playerName: " Ernest " }),
    ).toBe("Ernest");
  });

  it("shows rename as old → new", () => {
    expect(
      formatAuditPlayerSummary({
        oldPlayerName: "Alice",
        playerName: "Alicia",
      }),
    ).toBe("Alice → Alicia");
  });

  it("joins playerNames", () => {
    expect(
      formatAuditPlayerSummary({ playerNames: ["A", "B", ""] }),
    ).toBe("A, B");
  });
});

describe("formatAuditMetaLine", () => {
  it("includes players and position", () => {
    const line = formatAuditMetaLine({
      playerName: "Bob",
      position: 2,
      reference: "TB-ABCD",
    });
    expect(line).toContain("players: Bob");
    expect(line).toContain("P2");
    expect(line).toContain("TB-ABCD");
  });
});

describe("auditMetadataMentionsDay", () => {
  it("matches dayId in metadata", () => {
    expect(
      auditMetadataMentionsDay(JSON.stringify({ dayId: "day-1" }), "day-1"),
    ).toBe(true);
    expect(
      auditMetadataMentionsDay(JSON.stringify({ dayId: "day-1" }), "day-2"),
    ).toBe(false);
  });
});
