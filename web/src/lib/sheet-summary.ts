import { prisma } from "./prisma";
import { CLUB_DISPLAY_NAME, getClubSettings } from "./club";
import {
  formatClubDate,
  formatClubTimeHhMm,
} from "./slots";

type SlotPlace = {
  position: number;
  playerName: string;
  booking: { ownerId: string; cancelledAt: Date | null };
};

function namesForSlot(places: SlotPlace[]): string[] {
  return [1, 2, 3, 4].map((pos) => {
    const place = places.find((p) => p.position === pos);
    return place?.playerName?.trim() || "—";
  });
}

/** Exported for unit tests — one tee-time / fourball line with all names. */
export function formatFourballLine(params: {
  time: string;
  teeNumber: number;
  shotgun: boolean;
  names: string[];
}): string {
  const roster = params.names
    .map((n, i) => `P${i + 1}: ${n}`)
    .join(" · ");
  if (params.shotgun) {
    return `${params.time} Tee ${params.teeNumber} — ${roster}`;
  }
  return `${params.time} — ${roster}`;
}

/** Plain-text full day tee sheet for email / WhatsApp. */
export async function buildDaySheetSummary(
  dayId: string,
  options?: { forUserId?: string },
): Promise<{
  subject: string;
  text: string;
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
              booking: { select: { ownerId: true, cancelledAt: true } },
            },
          },
        },
      },
    },
  });
  if (!day) return null;

  const dateLabel = formatClubDate(day.date, settings.timezone);
  const formatOfPlay =
    day.formatLabel ||
    (day.format === "SHOTGUN" ? "Shotgun" : "Tee Times");
  const club = settings.clubName || CLUB_DISPLAY_NAME;
  const shotgun = day.format === "SHOTGUN";
  const forUserId = options?.forUserId?.trim() || "";

  const lines: string[] = [];
  lines.push(club);
  lines.push(dateLabel);
  lines.push(`Sheet: ${day.title}`);
  lines.push(`Format of play: ${formatOfPlay}`);
  if (day.sponsor) lines.push(`Sponsor: ${day.sponsor}`);
  if (day.notes?.trim()) lines.push(`Notes: ${day.notes.trim()}`);

  // Highlight this player's tee time(s) with the full fourball roster
  // so they know who they play with (not only their own name).
  if (forUserId) {
    const mySlots = day.slots.filter((slot) =>
      slot.places.some((p) => p.booking.ownerId === forUserId),
    );
    if (mySlots.length > 0) {
      lines.push("");
      lines.push(
        mySlots.length === 1
          ? "Your tee time / fourball (all players on this slot):"
          : "Your tee times / fourballs (all players on each slot):",
      );
      for (const slot of mySlots) {
        const time = formatClubTimeHhMm(slot.startsAt, settings.timezone);
        const names = namesForSlot(slot.places);
        lines.push(
          formatFourballLine({
            time,
            teeNumber: slot.teeNumber,
            shotgun,
            names,
          }),
        );
      }
    }
  }

  lines.push("");
  lines.push(
    shotgun
      ? "TIME | TEE | Player 1 | Player 2 | Player 3 | Player 4"
      : "TIME | Player 1 | Player 2 | Player 3 | Player 4",
  );
  lines.push("-".repeat(48));

  for (const slot of day.slots) {
    const time = formatClubTimeHhMm(slot.startsAt, settings.timezone);
    const names = namesForSlot(slot.places);
    if (shotgun) {
      lines.push(
        `${time} | Tee ${slot.teeNumber} | ${names.join(" | ")}`,
      );
    } else {
      lines.push(`${time} | ${names.join(" | ")}`);
    }
  }

  const taken = day.slots.reduce((n, s) => n + s.places.length, 0);
  const capacity = day.slots.reduce((n, s) => n + s.capacity, 0);
  lines.push("");
  lines.push(`Players: ${taken}/${capacity}`);

  return {
    subject: `${club} tee sheet — ${dateLabel}`,
    text: lines.join("\n"),
  };
}
