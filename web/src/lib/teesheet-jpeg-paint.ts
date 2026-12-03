import type { TeeSheetJpegModel } from "./teesheet-jpeg-types";

/** Shared canvas size / layout for WhatsApp JPEG (client + server). */
export const TEESHEET_JPEG_WIDTH = 1080;
const PAD_X = 24;
const PAD_TOP = 28;
const PAD_BOTTOM = 36;
const ROW_H = 34;
const HEADER_H = 32;
const BANNER_H = 40;
const NAME_SIZE = 20;
const EMPTY = "—";

/** Minimal 2D context surface used by both browser canvas and @napi-rs/canvas. */
export type TeeSheetPaintContext = {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  font: string;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  createLinearGradient(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): CanvasGradient;
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): CanvasGradient;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  drawImage(
    // Browser CanvasImageSource or @napi-rs/canvas Image — keep loose for both.
    image: unknown,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void;
};

export type TeeSheetPaintOptions = {
  /** Optional club logo drawn left of the date (no club-name text). */
  logo?: unknown | null;
};

const LOGO_SIZE = 44;

export function measureTeeSheetJpegHeight(model: TeeSheetJpegModel): number {
  const sponsorText = model.sponsor?.trim() || "";
  const formatText = model.formatLabel?.trim() || "";
  const notesText = model.notes?.trim() || "";
  // Logo+date row → Sponsor? → bare format? → bare notes? (tight)
  let headerBlock = LOGO_SIZE + 4;
  if (sponsorText) headerBlock += 3 + 22;
  if (formatText) headerBlock += 1 + 18;
  if (notesText) headerBlock += 1 + 18;
  return (
    PAD_TOP +
    headerBlock +
    10 +
    BANNER_H +
    HEADER_H +
    model.slots.length * ROW_H +
    18 +
    16 + // footer
    PAD_BOTTOM
  );
}

/**
 * Paint the approved WhatsApp tee-sheet look onto any canvas 2D context.
 * Used by browser download and server-side email attachment.
 */
export function paintTeeSheetJpeg(
  ctx: TeeSheetPaintContext,
  model: TeeSheetJpegModel,
  width = TEESHEET_JPEG_WIDTH,
  height = measureTeeSheetJpegHeight(model),
  options: TeeSheetPaintOptions = {},
): void {
  // Background
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#f7faf5");
  grad.addColorStop(0.45, "#eef3ea");
  grad.addColorStop(1, "#e4ecdf");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft sky wash
  const sky = ctx.createRadialGradient(80, 0, 20, 80, 0, 420);
  sky.addColorStop(0, "rgba(207,224,239,0.85)");
  sky.addColorStop(1, "rgba(207,224,239,0)");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, 420);

  let y = PAD_TOP;
  const centerX = width / 2;
  const sponsorText = model.sponsor?.trim() || "";
  const formatText = model.formatLabel?.trim() || "";
  const notesText = model.notes?.trim() || "";
  const logo = options.logo ?? null;

  // 1) Logo left of DATE — no club-name text; date dominant
  ctx.fillStyle = "#0a3d2e";
  ctx.font = '800 36px "Noto Serif", "Liberation Serif", Georgia, serif';
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const dateW = ctx.measureText(model.dateLabel).width;
  const gap = logo ? 12 : 0;
  const logoW = logo ? LOGO_SIZE : 0;
  const groupW = logoW + gap + dateW;
  let x = centerX - groupW / 2;
  if (logo) {
    ctx.drawImage(logo, x, y, LOGO_SIZE, LOGO_SIZE);
    x += LOGO_SIZE + gap;
  }
  ctx.fillText(model.dateLabel, x, y + LOGO_SIZE / 2);
  y += LOGO_SIZE + 4;

  // 2) SPONSOR — under date; hide when empty
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  if (sponsorText) {
    ctx.fillStyle = "#102418";
    ctx.font = '800 24px "Noto Sans", "Liberation Sans", system-ui, sans-serif';
    ctx.fillText(`Sponsored by: ${sponsorText}`, centerX, y);
    y += 25;
  }

  // 3) Bare format / notes — smaller, no labels; hide empty
  ctx.fillStyle = "rgba(16,36,24,0.72)";
  ctx.font = '600 16px "Noto Sans", "Liberation Sans", system-ui, sans-serif';
  if (formatText) {
    ctx.fillText(formatText, centerX, y);
    y += 19;
  }
  if (notesText) {
    ctx.fillText(notesText, centerX, y);
    y += 19;
  }

  ctx.textAlign = "left";
  y += 10;

  // Yellow players / banner bar + table
  const tableX = PAD_X;
  const tableW = width - PAD_X * 2;
  const tableTop = y;

  ctx.fillStyle = "#f5d547";
  ctx.fillRect(tableX, tableTop, tableW, BANNER_H);
  ctx.strokeStyle = "#c9a80e";
  ctx.lineWidth = 1;
  ctx.strokeRect(tableX + 0.5, tableTop + 0.5, tableW - 1, BANNER_H - 1);

  ctx.fillStyle = "#1a1a1a";
  ctx.font = '700 17px "Noto Sans", "Liberation Sans", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText(model.bannerLeft, tableX + 14, tableTop + BANNER_H / 2);
  const right = `Players: ${model.playerCount}/${model.capacity}`;
  const rightW = ctx.measureText(right).width;
  ctx.fillText(
    right,
    tableX + tableW - 14 - rightW,
    tableTop + BANNER_H / 2,
  );

  // Column layout
  const timeW = model.showTeeColumn ? 78 : 92;
  const teeW = model.showTeeColumn ? 54 : 0;
  const playersStart = tableX + timeW + teeW;
  const playersArea = tableW - timeW - teeW;
  const playerW = playersArea / 4;

  const headers = model.showTeeColumn
    ? ["TIME", "TEE", "Player 1", "Player 2", "Player 3", "Player 4"]
    : ["TIME", "Player 1", "Player 2", "Player 3", "Player 4"];

  const headerY = tableTop + BANNER_H;
  ctx.fillStyle = "#f5d547";
  ctx.fillRect(tableX, headerY, tableW, HEADER_H);

  ctx.font = '800 14px "Noto Sans", "Liberation Sans", system-ui, sans-serif';
  ctx.fillStyle = "#1a1a1a";
  ctx.textBaseline = "middle";

  const drawCellBorder = (
    x: number,
    cy: number,
    w: number,
    h: number,
    fill?: string,
  ) => {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(x, cy, w, h);
    }
    ctx.strokeStyle = "#d6c56a";
    ctx.strokeRect(x + 0.5, cy + 0.5, w - 1, h - 1);
  };

  // Header cells
  if (model.showTeeColumn) {
    drawCellBorder(tableX, headerY, timeW, HEADER_H, "#f5d547");
    drawCellBorder(tableX + timeW, headerY, teeW, HEADER_H, "#f5d547");
    for (let i = 0; i < 4; i++) {
      drawCellBorder(
        playersStart + i * playerW,
        headerY,
        playerW,
        HEADER_H,
        "#f5d547",
      );
    }
    ctx.fillStyle = "#1a1a1a";
    ctx.fillText(headers[0]!, tableX + 10, headerY + HEADER_H / 2);
    ctx.fillText(headers[1]!, tableX + timeW + 10, headerY + HEADER_H / 2);
    for (let i = 0; i < 4; i++) {
      ctx.fillText(
        headers[i + 2]!,
        playersStart + i * playerW + 10,
        headerY + HEADER_H / 2,
      );
    }
  } else {
    drawCellBorder(tableX, headerY, timeW, HEADER_H, "#f5d547");
    for (let i = 0; i < 4; i++) {
      drawCellBorder(
        tableX + timeW + i * playerW,
        headerY,
        playerW,
        HEADER_H,
        "#f5d547",
      );
    }
    ctx.fillStyle = "#1a1a1a";
    ctx.fillText(headers[0]!, tableX + 10, headerY + HEADER_H / 2);
    for (let i = 0; i < 4; i++) {
      ctx.fillText(
        headers[i + 1]!,
        tableX + timeW + i * playerW + 10,
        headerY + HEADER_H / 2,
      );
    }
  }

  // Outer yellow border for header band
  ctx.strokeStyle = "#c9a80e";
  ctx.strokeRect(tableX + 0.5, headerY + 0.5, tableW - 1, HEADER_H - 1);

  let rowY = headerY + HEADER_H;
  for (const slot of model.slots) {
    // TIME
    drawCellBorder(tableX, rowY, timeW, ROW_H, "#fff8d1");
    ctx.fillStyle = "#102418";
    ctx.font = '800 16px "Noto Sans", "Liberation Sans", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(slot.timeLabel, tableX + timeW / 2, rowY + ROW_H / 2);
    ctx.textAlign = "left";

    if (model.showTeeColumn) {
      drawCellBorder(tableX + timeW, rowY, teeW, ROW_H, "#fff8d1");
      ctx.fillStyle = "#102418";
      ctx.font = '800 16px "Noto Sans", "Liberation Sans", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(
        String(slot.teeNumber),
        tableX + timeW + teeW / 2,
        rowY + ROW_H / 2,
      );
      ctx.textAlign = "left";
    }

    for (let i = 0; i < 4; i++) {
      const px = model.showTeeColumn
        ? playersStart + i * playerW
        : tableX + timeW + i * playerW;
      drawCellBorder(px, rowY, playerW, ROW_H, "#fffef5");
      const name = slot.players[i]?.trim();
      if (name) {
        ctx.fillStyle = "#102418";
        ctx.font = `700 ${NAME_SIZE}px "Noto Sans", "Liberation Sans", system-ui, sans-serif`;
        let label = name;
        const maxW = playerW - 16;
        while (ctx.measureText(label).width > maxW && label.length > 1) {
          label = `${label.slice(0, -2)}…`;
        }
        ctx.fillText(label, px + 8, rowY + ROW_H / 2);
      } else {
        ctx.fillStyle = "#b5a96a";
        ctx.font = '600 15px "Noto Sans", "Liberation Sans", system-ui, sans-serif';
        ctx.fillText(EMPTY, px + 8, rowY + ROW_H / 2);
      }
    }

    rowY += ROW_H;
  }

  // Outer table border
  ctx.strokeStyle = "#c9a80e";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(
    tableX + 0.5,
    tableTop + 0.5,
    tableW - 1,
    BANNER_H + HEADER_H + model.slots.length * ROW_H - 1,
  );

  // Footer
  y = rowY + 14;
  ctx.fillStyle = "rgba(16,36,24,0.55)";
  ctx.font = '600 12px "Noto Sans", "Liberation Sans", system-ui, sans-serif';
  ctx.textBaseline = "top";
  ctx.fillText("Boggomsbaai Golf Club · tee sheet", PAD_X, y);
  const footR = "BBGK Booking Times";
  ctx.fillText(footR, width - PAD_X - ctx.measureText(footR).width, y);
}
