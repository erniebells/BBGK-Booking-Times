import { createCanvas } from "@napi-rs/canvas";
import type { TeeSheetJpegModel } from "./teesheet-jpeg-types";
import { teeSheetJpegFilename } from "./teesheet-jpeg-types";
import {
  measureTeeSheetJpegHeight,
  paintTeeSheetJpeg,
  TEESHEET_JPEG_WIDTH,
} from "./teesheet-jpeg-paint";

export type TeeSheetJpegAttachment = {
  filename: string;
  contentType: string;
  /** Raw JPEG bytes for SMTP attach. */
  content: Buffer;
};

/**
 * Server-side render of the WhatsApp tee-sheet JPEG (same paint as admin button).
 */
export function renderTeeSheetJpegBuffer(
  model: TeeSheetJpegModel,
): TeeSheetJpegAttachment {
  const height = measureTeeSheetJpegHeight(model);
  const canvas = createCanvas(TEESHEET_JPEG_WIDTH, height);
  const ctx = canvas.getContext("2d");
  paintTeeSheetJpeg(ctx, model, TEESHEET_JPEG_WIDTH, height);
  const content = canvas.toBuffer("image/jpeg", 92);
  return {
    filename: teeSheetJpegFilename(model.dateIso),
    contentType: "image/jpeg",
    content,
  };
}
