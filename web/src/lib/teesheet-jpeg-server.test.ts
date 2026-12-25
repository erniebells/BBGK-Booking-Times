import { describe, expect, it } from "vitest";
import { renderTeeSheetJpegBuffer } from "./teesheet-jpeg-server";
import type { TeeSheetJpegModel } from "./teesheet-jpeg-types";

const sampleModel: TeeSheetJpegModel = {
  clubName: "Boggomsbaai Golf Club",
  dateLabel: "Sat 6 Dec 2025",
  dateIso: "2025-12-06",
  formatLabel: "Tee Times",
  sponsor: null,
  showTeeColumn: false,
  playerCount: 1,
  capacity: 8,
  bannerLeft: "Staggered tee times · from 07:30",
  slots: [
    {
      timeLabel: "07:30",
      teeNumber: 1,
      players: ["Alice", null, null, null],
      handicaps: [
        { handicapIndex: 12.6, yellow: 14, red: 8, visitor: false },
        null,
        null,
        null,
      ],
    },
    {
      timeLabel: "07:40",
      teeNumber: 1,
      players: [null, null, null, null],
    },
  ],
};

describe("renderTeeSheetJpegBuffer", () => {
  it("renders a JPEG buffer with WhatsApp filename", async () => {
    const out = await renderTeeSheetJpegBuffer(sampleModel);
    expect(out.filename).toBe("BBGK-teesheet-2025-12-06.jpg");
    expect(out.contentType).toBe("image/jpeg");
    expect(out.content.length).toBeGreaterThan(500);
    // JPEG SOI marker
    expect(out.content[0]).toBe(0xff);
    expect(out.content[1]).toBe(0xd8);
  });
});
