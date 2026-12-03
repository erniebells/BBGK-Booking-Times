import type { TeeSheetJpegModel } from "./teesheet-jpeg-types";
import { teeSheetJpegFilename } from "./teesheet-jpeg-types";
import {
  measureTeeSheetJpegHeight,
  paintTeeSheetJpeg,
  TEESHEET_JPEG_WIDTH,
  type TeeSheetPaintContext,
} from "./teesheet-jpeg-paint";

const LOGO_SRC = "/logo.png";

function loadClubLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = LOGO_SRC;
  });
}

/**
 * Draw the approved WhatsApp tee-sheet look onto a canvas (client-only).
 * Painting logic lives in teesheet-jpeg-paint (shared with server email attach).
 */
export async function drawTeeSheetJpeg(
  model: TeeSheetJpegModel,
): Promise<HTMLCanvasElement> {
  const height = measureTeeSheetJpegHeight(model);
  const canvas = document.createElement("canvas");
  canvas.width = TEESHEET_JPEG_WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create canvas for tee sheet export.");
  const logo = await loadClubLogo();
  paintTeeSheetJpeg(ctx as TeeSheetPaintContext, model, TEESHEET_JPEG_WIDTH, height, {
    logo,
  });
  return canvas;
}

/** Trigger a browser download of the JPEG into the user's Downloads folder. */
export async function downloadTeeSheetJpeg(
  model: TeeSheetJpegModel,
): Promise<void> {
  const canvas = await drawTeeSheetJpeg(model);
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
