import type { TeeSheetJpegModel } from "./teesheet-jpeg-types";
import { teeSheetJpegFilename } from "./teesheet-jpeg-types";
import {
  measureTeeSheetJpegHeight,
  paintTeeSheetJpeg,
  TEESHEET_JPEG_WIDTH,
} from "./teesheet-jpeg-paint";

/**
 * Draw the approved WhatsApp tee-sheet look onto a canvas (client-only).
 * Painting logic lives in teesheet-jpeg-paint (shared with server email attach).
 */
export function drawTeeSheetJpeg(
  model: TeeSheetJpegModel,
): HTMLCanvasElement {
  const height = measureTeeSheetJpegHeight(model);
  const canvas = document.createElement("canvas");
  canvas.width = TEESHEET_JPEG_WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create canvas for tee sheet export.");
  paintTeeSheetJpeg(ctx, model, TEESHEET_JPEG_WIDTH, height);
  return canvas;
}

/** Trigger a browser download of the JPEG into the user's Downloads folder. */
export function downloadTeeSheetJpeg(model: TeeSheetJpegModel): void {
  const canvas = drawTeeSheetJpeg(model);
  const filename = teeSheetJpegFilename(model.dateIso);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
