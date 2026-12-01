import { describe, expect, it } from "vitest";
import { teeSheetJpegFilename } from "./teesheet-jpeg-types";

describe("teeSheetJpegFilename", () => {
  it("uses BBGK-teesheet-YYYY-MM-DD.jpg", () => {
    expect(teeSheetJpegFilename("2026-12-03")).toBe(
      "BBGK-teesheet-2026-12-03.jpg",
    );
  });

  it("strips unexpected characters from the date segment", () => {
    expect(teeSheetJpegFilename("2026/12/03")).toBe(
      "BBGK-teesheet-20261203.jpg",
    );
  });
});
