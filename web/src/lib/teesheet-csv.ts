import { prisma } from "./prisma";
import { getClubSettings } from "./club";
import {
  formatClubDateInput,
  formatClubTimeHhMm,
} from "./slots";
import { csvPlayingHandicapValue } from "./playing-day-settings";

/** Escape a value for Google Sheets–friendly CSV. */
export function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function rowsToCsv(headers: string[], rows: string[][]): string {
  const lines = [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => r.map(csvEscape).join(",")),
  ];
  // UTF-8 BOM helps Sheets/Excel detect encoding.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export const TEESHEET_CSV_HEADERS = [
  "date",
  "sheet_name",
  "sheet_type",
  "format_of_play",
  "sponsor",
  "day_status",
  "day_notes",
  "tee",
  "time",
  "position",
  "player_name",
  "booking_reference",
  "booking_status",
  "owner_email",
  "owner_whatsapp",
  "handicap_index",
  "playing_handicap_yellow",
  "playing_handicap_red",
] as const;

/**
 * Build a CSV of one playing day’s tee sheet (one row per player place 1–4).
 * Contact fields come from the booking owner when a place is filled.
 */
export async function buildPlayingDayCsv(dayId: string): Promise<{
  filename: string;
  csv: string;
} | null> {
  const settings = await getClubSettings();
  const day = await prisma.playingDay.findUnique({
    where: { id: dayId },
    include: {
      slots: {
        orderBy: [{ teeNumber: "asc" }, { startsAt: "asc" }],
        include: {
          places: {
            where: { booking: { cancelledAt: null } },
            orderBy: { position: "asc" },
            include: {
              booking: {
                include: {
                  owner: {
                    select: { email: true, whatsapp: true, phone: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!day) return null;

  const date = formatClubDateInput(day.date, settings.timezone);
  const sheetType = day.format === "SHOTGUN" ? "shotgun" : "tee_times";
  const formatOfPlay =
    day.formatLabel ||
    (day.format === "SHOTGUN" ? "Shotgun" : "Tee Times");

  const rows: string[][] = [];
  for (const slot of day.slots) {
    const time = formatClubTimeHhMm(slot.startsAt, settings.timezone);
    for (let position = 1; position <= slot.capacity; position++) {
      const place = slot.places.find((p) => p.position === position);
      const owner = place?.booking.owner;
      rows.push([
        date,
        day.title,
        sheetType,
        formatOfPlay,
        day.sponsor ?? "",
        day.status,
        day.notes ?? "",
        String(slot.teeNumber),
        time,
        String(position),
        place?.playerName ?? "",
        place?.booking.reference ?? "",
        place ? "active" : "",
        owner?.email ?? "",
        owner?.whatsapp || owner?.phone || "",
        place?.handicapIndex == null ? "" : String(place.handicapIndex),
        csvPlayingHandicapValue(
          day.showPlayingHandicaps,
          place?.playingHandicapYellow,
        ),
        csvPlayingHandicapValue(
          day.showPlayingHandicaps,
          place?.playingHandicapRed,
        ),
      ]);
    }
  }

  return {
    filename: `teesheet-${date}.csv`,
    csv: rowsToCsv([...TEESHEET_CSV_HEADERS], rows),
  };
}
