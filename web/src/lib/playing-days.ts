import { PlayingDayStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { getClubSettings } from "./club";
import {
  CLUB_TZ,
  formatClubDateInput,
  parseClubDateInput,
} from "./slots";

/** Club calendar "today" as noon-UTC date anchor (same storage as playing days). */
export function clubTodayDate(
  now: Date = new Date(),
  timeZone: string = CLUB_TZ,
): Date {
  return parseClubDateInput(formatClubDateInput(now, timeZone));
}

/** True when the playing-day calendar date is before club today. */
export function isPlayingDayPast(
  dayDate: Date,
  now: Date = new Date(),
  timeZone: string = CLUB_TZ,
): boolean {
  return dayDate.getTime() < clubTodayDate(now, timeZone).getTime();
}

/**
 * Mark past DRAFT/PUBLISHED sheets as CLOSED (same status admin uses).
 * Idempotent; safe to call on member list/load. Returns how many updated.
 */
export async function autoClosePastPlayingDays(): Promise<number> {
  const settings = await getClubSettings();
  const today = clubTodayDate(new Date(), settings.timezone || CLUB_TZ);
  const result = await prisma.playingDay.updateMany({
    where: {
      date: { lt: today },
      status: {
        in: [PlayingDayStatus.DRAFT, PlayingDayStatus.PUBLISHED],
      },
    },
    data: { status: PlayingDayStatus.CLOSED },
  });
  return result.count;
}

/**
 * Close one day if its date is past and it is still DRAFT/PUBLISHED.
 * Call on member day detail load.
 */
export async function autoClosePlayingDayIfPast(dayId: string): Promise<boolean> {
  const settings = await getClubSettings();
  const today = clubTodayDate(new Date(), settings.timezone || CLUB_TZ);
  const result = await prisma.playingDay.updateMany({
    where: {
      id: dayId,
      date: { lt: today },
      status: {
        in: [PlayingDayStatus.DRAFT, PlayingDayStatus.PUBLISHED],
      },
    },
    data: { status: PlayingDayStatus.CLOSED },
  });
  return result.count > 0;
}
