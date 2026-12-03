import { existsSync } from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, type Image } from "@napi-rs/canvas";
import type { TeeSheetJpegModel } from "./teesheet-jpeg-types";
import { teeSheetJpegFilename } from "./teesheet-jpeg-types";
import {
  measureTeeSheetJpegHeight,
  paintTeeSheetJpeg,
  TEESHEET_JPEG_WIDTH,
  type TeeSheetPaintContext,
} from "./teesheet-jpeg-paint";

export type TeeSheetJpegAttachment = {
  filename: string;
  contentType: string;
  /** Raw JPEG bytes for SMTP attach. */
  content: Buffer;
};

let cachedLogo: Image | null | undefined;

async function loadClubLogo(): Promise<Image | null> {
  if (cachedLogo !== undefined) return cachedLogo;
  const candidates = [
    path.join(process.cwd(), "public", "logo.png"),
    path.join(process.cwd(), "web", "public", "logo.png"),
  ];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    try {
      cachedLogo = await loadImage(file);
      return cachedLogo;
    } catch {
      /* try next */
    }
  }
  cachedLogo = null;
  return null;
}

/**
 * Server-side render of the WhatsApp tee-sheet JPEG (same paint as admin button).
 */
export async function renderTeeSheetJpegBuffer(
  model: TeeSheetJpegModel,
): Promise<TeeSheetJpegAttachment> {
  const height = measureTeeSheetJpegHeight(model);
  const canvas = createCanvas(TEESHEET_JPEG_WIDTH, height);
  const ctx = canvas.getContext("2d");
  const logo = await loadClubLogo();
  paintTeeSheetJpeg(ctx as unknown as TeeSheetPaintContext, model, TEESHEET_JPEG_WIDTH, height, {
    logo,
  });
  const content = canvas.toBuffer("image/jpeg", 92);
  return {
    filename: teeSheetJpegFilename(model.dateIso),
    contentType: "image/jpeg",
    content,
  };
}
