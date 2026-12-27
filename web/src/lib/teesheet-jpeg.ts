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
import {
  decimalToNumber,
  formatEntryFeeRand,
  sheetNameIsCustom,
  sheetShowsPlayingHandicaps,
} from "./playing-day-settings";
import {
  ensureDayHandicaps,
  nonHandicappedFlagsForNames,
  visitorFlagsForNames,
  visitorStateForPlace,
} from "./handicap-place";
import { displayHandicapForSheet } from "./non-handicapped";
import { toHandicapNumber } from "./handicap";
import { normalizePlayerNameKey } from "./player-name";
import type { TeeSheetJpegHandicap } from "./teesheet-jpeg-types";

export type { TeeSheetJpegModel, TeeSheetJpegSlot } from "./teesheet-jpeg-types";
export { teeSheetJpegFilename } from "./teesheet-jpeg-types";

/**
 * Load one playing day as a WhatsApp JPEG export model (admin download).
 */
export async function buildTeeSheetJpegModel(
  dayId: string,
): Promise<TeeSheetJpegModel | null> {
  const settings = await getClubSettings();
  await ensureDayHandicaps(dayId);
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

  const teamPlayers = Math.min(4, Math.max(1, day.playerCount || 4));
  let playerCount = 0;
  let capacity = 0;
  const bookedNames = day.slots.flatMap((slot) =>
    slot.places.map((p) => p.playerName),
  );
  const visitorFlags = await visitorFlagsForNames(bookedNames);
  const nonHandicappedFlags = await nonHandicappedFlagsForNames(bookedNames);
  const slots: TeeSheetJpegSlot[] = await Promise.all(
    day.slots.map(async (slot) => {
      capacity += slot.capacity;
      const players: (string | null)[] = [null, null, null, null];
      const handicaps: (TeeSheetJpegHandicap | null)[] = [null, null, null, null];
      for (const place of slot.places) {
        if (place.position >= 1 && place.position <= 4) {
          const name = place.playerName.trim();
          players[place.position - 1] = name || null;
          if (name) {
            playerCount += 1;
            const shown = displayHandicapForSheet({
              handicapIndex: toHandicapNumber(place.handicapIndex),
              playingHandicapYellow: place.playingHandicapYellow,
              playingHandicapRed: place.playingHandicapRed,
              nonHandicapped:
                nonHandicappedFlags.get(normalizePlayerNameKey(name)) ?? false,
            });
            const visitor = await visitorStateForPlace(place);
            const showPh = sheetShowsPlayingHandicaps(day.showPlayingHandicaps);
            handicaps[place.position - 1] = {
              handicapIndex: shown.handicapIndex,
              yellow: showPh ? shown.playingHandicapYellow : null,
              red: showPh ? shown.playingHandicapRed : null,
              visitor:
                visitor.isVisitor ||
                (visitorFlags.get(normalizePlayerNameKey(name)) ?? true),
            };
          }
        }
      }
      return {
        timeLabel: formatClubTimeHhMm(slot.startsAt, settings.timezone),
        teeNumber: slot.teeNumber,
        players,
        handicaps,
      };
    }),
  );

  const firstTime = slots[0]?.timeLabel;
  const bannerLeft = showTeeColumn
    ? `Shotgun start · ${firstTime ?? "—"}`
    : `Staggered tee times · from ${firstTime ?? "—"}`;

  const allowances = (day.handicapAllowances ?? []).map((n) =>
    decimalToNumber(n),
  );
  const handicapLabel =
    teamPlayers === 4 && allowances.length === 4
      ? allowances.map((n) => `${n}%`).join(" / ")
      : `${decimalToNumber(day.handicapAllowance)}%`;

  return {
    clubName: resolveClubDisplayName(settings.clubName || CLUB_DISPLAY_NAME),
    sheetTitle: sheetNameIsCustom(day.title, dateLabel) ? day.title : null,
    dateLabel,
    dateIso,
    formatLabel,
    sponsor: day.sponsor,
    notes: day.notes,
    entryFee: Math.round(decimalToNumber(day.entryFee)),
    paymentRequired: day.paymentRequired,
    showPlayingHandicaps: sheetShowsPlayingHandicaps(day.showPlayingHandicaps),
    teamPlayers,
    handicapLabel,
    showTeeColumn,
    playerCount,
    capacity,
    bannerLeft,
    slots,
  };
}
