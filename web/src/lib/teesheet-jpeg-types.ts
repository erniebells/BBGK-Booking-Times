export type TeeSheetJpegHandicap = {
  handicapIndex: number | null;
  yellow: number | null;
  red: number | null;
  visitor?: boolean;
};

export type TeeSheetJpegSlot = {
  timeLabel: string;
  teeNumber: number;
  /** Length 4; null/empty → em dash in the image. */
  players: (string | null)[];
  handicaps?: (TeeSheetJpegHandicap | null)[];
};

export type TeeSheetJpegModel = {
  clubName: string;
  /** Custom sheet name; omitted from the JPEG when it matches the date. */
  sheetTitle?: string | null;
  dateLabel: string;
  /** YYYY-MM-DD for filename */
  dateIso: string;
  formatLabel: string;
  sponsor: string | null;
  /** Day notes; omitted from JPEG header when empty. */
  notes?: string | null;
  entryFee?: number;
  paymentRequired?: boolean;
  /** When false, JPEG cells show HI only (no yellow/red playing handicaps). */
  showPlayingHandicaps?: boolean;
  teamPlayers?: number;
  handicapLabel?: string | null;
  showTeeColumn: boolean;
  playerCount: number;
  capacity: number;
  /** e.g. "Shotgun start · 10:30" or "Staggered tee times · from 07:30" */
  bannerLeft: string;
  slots: TeeSheetJpegSlot[];
};

export function teeSheetJpegFilename(dateIso: string): string {
  const safe = dateIso.replace(/[^\d-]/g, "") || "sheet";
  return `BBGK-teesheet-${safe}.jpg`;
}
