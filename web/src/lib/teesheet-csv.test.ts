import { describe, expect, it } from "vitest";
import { csvEscape, rowsToCsv, TEESHEET_CSV_HEADERS } from "./teesheet-csv";
import { csvPlayingHandicapValue } from "./playing-day-settings";

describe("csvEscape", () => {
  it("leaves plain values alone", () => {
    expect(csvEscape("Tee 1")).toBe("Tee 1");
  });

  it("quotes commas and doubles quotes", () => {
    expect(csvEscape('Smith, "Jr"')).toBe('"Smith, ""Jr"""');
  });
});

describe("rowsToCsv", () => {
  it("emits UTF-8 BOM and CRLF rows with headers", () => {
    const csv = rowsToCsv([...TEESHEET_CSV_HEADERS].slice(0, 3), [
      ["2026-12-01", "Club day", "shotgun"],
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("date,sheet_name,sheet_type\r\n");
    expect(csv).toContain("2026-12-01,Club day,shotgun\r\n");
  });
});

describe("CSV playing handicaps", () => {
  it("keeps yellow/red columns and blanks them when the sheet toggle is off", () => {
    expect(TEESHEET_CSV_HEADERS).toContain("playing_handicap_yellow");
    expect(TEESHEET_CSV_HEADERS).toContain("playing_handicap_red");
    const csv = rowsToCsv(
      ["player_name", "playing_handicap_yellow", "playing_handicap_red"],
      [
        [
          "Pat Placeholder",
          csvPlayingHandicapValue(false, 14),
          csvPlayingHandicapValue(false, 8),
        ],
      ],
    );
    expect(csv).toContain("Pat Placeholder,,\r\n");
  });
});
