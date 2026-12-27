import { describe, expect, it } from "vitest";
import {
  paintTeeSheetJpeg,
  wrapTextToLines,
  type TeeSheetPaintContext,
} from "./teesheet-jpeg-paint";
import type { TeeSheetJpegModel } from "./teesheet-jpeg-types";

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

function stubPaintContext(texts: string[]): TeeSheetPaintContext {
  const gradient = {
    addColorStop() {
      /* stub */
    },
  };
  return {
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "12px sans-serif",
    textBaseline: "middle",
    textAlign: "left",
    createLinearGradient: () => gradient as CanvasGradient,
    createRadialGradient: () => gradient as CanvasGradient,
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    arcTo() {},
    closePath() {},
    fill() {},
    stroke() {},
    fillText(text: string) {
      texts.push(text);
    },
    measureText(text: string) {
      return { width: text.length * 8 };
    },
    drawImage() {},
  };
}

const jpegSheet: TeeSheetJpegModel = {
  clubName: "Demo Club",
  dateLabel: "Sat 6 Dec 2025",
  dateIso: "2025-12-06",
  formatLabel: "Tee Times",
  sponsor: null,
  showTeeColumn: false,
  playerCount: 1,
  capacity: 4,
  bannerLeft: "Staggered tee times · from 07:30",
  slots: [
    {
      timeLabel: "07:30",
      teeNumber: 1,
      players: ["Pat Placeholder", null, null, null],
      handicaps: [
        { handicapIndex: 12.6, yellow: 14, red: 8, visitor: false },
        null,
        null,
        null,
      ],
    },
  ],
};

describe("paintTeeSheetJpeg playing handicaps", () => {
  it("draws yellow and red playing handicaps when the sheet toggle is on", () => {
    const texts: string[] = [];
    paintTeeSheetJpeg(stubPaintContext(texts), {
      ...jpegSheet,
      showPlayingHandicaps: true,
    });
    expect(texts).toContain("Y 14");
    expect(texts).toContain("R 8");
    expect(texts.some((t) => t.includes("HI 12.6"))).toBe(true);
  });

  it("hides yellow and red playing handicaps when the sheet toggle is off", () => {
    const texts: string[] = [];
    paintTeeSheetJpeg(stubPaintContext(texts), {
      ...jpegSheet,
      showPlayingHandicaps: false,
    });
    expect(texts).not.toContain("Y 14");
    expect(texts).not.toContain("R 8");
    expect(texts.some((t) => t.includes("HI 12.6"))).toBe(true);
  });

  it("does not paint booked-player payment details on the JPEG tee sheet", () => {
    const texts: string[] = [];
    paintTeeSheetJpeg(stubPaintContext(texts), jpegSheet);
    expect(texts).toContain("Pat Placeholder");
    expect(texts.some((t) => /Pay for myself|Pay at the club|Pay via SnapScan/.test(t))).toBe(
      false,
    );
  });
});
