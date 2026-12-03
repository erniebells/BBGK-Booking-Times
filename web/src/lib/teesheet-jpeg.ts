import { prisma } from "./prisma";
import {
  CLUB_DISPLAY_NAME,
  getClubSettings,
  resolveClubDisplayName,
} from "./club";
import {
  formatClubDate,
  formatClubDateInput,
  formatClubTimeHhMm,
} from "./slots";
import type { TeeSheetJpegModel, TeeSheetJpegSlot } from "./teesheet-jpeg-types";

export type { TeeSheetJpegModel, TeeSheetJpegSlot } from "./teesheet-jpeg-types";
export { teeSheetJpegFilename } from "./teesheet-jpeg-types";

/**
 * Load one playing day as a WhatsApp JPEG export model (admin download).
 */
export async function buildTeeSheetJpegModel(
  dayId: string,
): Promise<TeeSheetJpegModel | null> {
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
          },
        },
      },
    },
  });
  if (!day) return null;

  const showTeeColumn = day.format === "SHOTGUN";
  const formatLabel =
    day.formatLabel ||
    (day.format === "SHOTGUN" ? "Shotgun" : "Tee Times");
  const dateIso = formatClubDateInput(day.date, settings.timezone);
  const dateLabel = formatClubDate(day.date, settings.timezone);

  let playerCount = 0;
  let capacity = 0;
  const slots: TeeSheetJpegSlot[] = day.slots.map((slot) => {
    capacity += slot.capacity;
    const players: (string | null)[] = [null, null, null, null];
    for (const place of slot.places) {
      if (place.position >= 1 && place.position <= 4) {
        const name = place.playerName.trim();
        players[place.position - 1] = name || null;
        if (name) playerCount += 1;
      }
    }
    return {
      timeLabel: formatClubTimeHhMm(slot.startsAt, settings.timezone),
      teeNumber: slot.teeNumber,
      players,
    };
  });

  const firstTime = slots[0]?.timeLabel;
  const bannerLeft = showTeeColumn
    ? `Shotgun start · ${firstTime ?? "—"}`
    : `Staggered tee times · from ${firstTime ?? "—"}`;

  return {
    clubName: resolveClubDisplayName(settings.clubName || CLUB_DISPLAY_NAME),
    dateLabel,
    dateIso,
    formatLabel,
    sponsor: day.sponsor,
    notes: day.notes,
    showTeeColumn,
    playerCount,
    capacity,
    bannerLeft,
    slots,
  };
}
