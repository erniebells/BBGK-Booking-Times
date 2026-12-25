import { prisma } from "./prisma";
import { CLUB_DISPLAY_NAME, getClubSettings } from "./club";
import { entryFeeDisplayLines } from "./playing-day-settings";
import { bookerPaymentLabel } from "./booker-payment";
import {
  formatClubDate,
  formatClubTimeHhMm,
} from "./slots";

/** Empty seat label for WhatsApp template {{2}} and fourball highlights. */
export const OPEN_SEAT = "Open";

type SlotPlace = {
  position: number;
  playerName: string;
  booking: { ownerId: string; cancelledAt: Date | null };
};

export function namesForSlot(
  places: SlotPlace[],
  emptyLabel = OPEN_SEAT,
): string[] {
  return [1, 2, 3, 4].map((pos) => {
    const place = places.find((p) => p.position === pos);
    const name = place?.playerName?.trim();
    return name || emptyLabel;
  });
}

/** {{2}} — booked names; empty seats as Open (no tee time — that is {{1}}). */
export function formatWhatsAppFourballParam(names: string[]): string {
  return names.map((n, i) => `P${i + 1}: ${n}`).join(" · ");
}

/**
 * {{1}} — playing date + tee-off time (one string).
 * Shotgun includes tee number.
 */
export function formatWhatsAppDateTimeParam(params: {
  dateLabel: string;
  time: string;
  teeNumber: number;
  shotgun: boolean;
}): string {
  if (params.shotgun) {
    return `${params.dateLabel}, ${params.time} Tee ${params.teeNumber}`;
  }
  return `${params.dateLabel}, ${params.time}`;
}

/** Email / free-form fourball line (includes time for readability). */
export function formatFourballLine(params: {
  time: string;
  teeNumber: number;
  shotgun: boolean;
  names: string[];
}): string {
  const roster = formatWhatsAppFourballParam(params.names);
  if (params.shotgun) {
    return `${params.time} Tee ${params.teeNumber} — ${roster}`;
  }
  return `${params.time} — ${roster}`;
}

export type WhatsAppTemplateParams = {
  /** {{1}} playing date + tee-off time */
  param1: string;
  /** {{2}} fourball names (Open for empty) */
  param2: string;
};

export type DaySheetSummary = {
  subject: string;
  /** Full day sheet — used for email (and free-form WA fallback body). */
  text: string;
  /**
   * Explicit Meta template body vars (not a subject+sheet dump).
   * Absent when the player has no places on this day.
   */
  whatsappTemplate: WhatsAppTemplateParams | null;
};

/** Plain-text full day tee sheet for email / WhatsApp. */
export async function buildDaySheetSummary(
  dayId: string,
  options?: { forUserId?: string },
): Promise<DaySheetSummary | null> {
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
                select: {
                  ownerId: true,
                  cancelledAt: true,
                  payCover: true,
                  payMethod: true,
                  payFeeNote: true,
                },
              },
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

  const mySlots = forUserId
    ? day.slots.filter((slot) =>
        slot.places.some((p) => p.booking.ownerId === forUserId),
      )
    : [];

  let whatsappTemplate: WhatsAppTemplateParams | null = null;
  if (mySlots.length > 0) {
    // Primary slot for template (first booking on this day).
    const slot = mySlots[0]!;
    const time = formatClubTimeHhMm(slot.startsAt, settings.timezone);
    const names = namesForSlot(slot.places, OPEN_SEAT);
    whatsappTemplate = {
      param1: formatWhatsAppDateTimeParam({
        dateLabel,
        time,
        teeNumber: slot.teeNumber,
        shotgun,
      }),
      param2: formatWhatsAppFourballParam(names),
    };
    // If multiple slots, append further fourballs into {{2}} only (keep {{1}} primary).
    if (mySlots.length > 1) {
      const extras = mySlots.slice(1).map((s) => {
        const t = formatClubTimeHhMm(s.startsAt, settings.timezone);
        const n = namesForSlot(s.places, OPEN_SEAT);
        return `${formatWhatsAppDateTimeParam({
          dateLabel,
          time: t,
          teeNumber: s.teeNumber,
          shotgun,
        })} — ${formatWhatsAppFourballParam(n)}`;
      });
      whatsappTemplate.param2 = [whatsappTemplate.param2, ...extras].join(
        " | ",
      );
    }
  }

  const lines: string[] = [];
  lines.push(club);
  lines.push(dateLabel);
  lines.push(`Sheet: ${day.title}`);
  lines.push(`Format of play: ${formatOfPlay}`);
  if (day.sponsor) lines.push(`Sponsor: ${day.sponsor}`);
  if (day.notes?.trim()) lines.push(`Notes: ${day.notes.trim()}`);
  lines.push(
    ...entryFeeDisplayLines(day.sponsor, Number(day.entryFee ?? 0)),
  );
  lines.push(`SnapScan: ${day.paymentRequired ? "Yes" : "No"}`);
  if (forUserId) {
    const paymentLines = day.slots.flatMap((slot) =>
      slot.places
        .filter((place) => place.booking.ownerId === forUserId)
        .map((place) =>
          bookerPaymentLabel({
            payCover: place.booking.payCover,
            payMethod: place.booking.payMethod,
            payFeeNote: place.booking.payFeeNote,
          }),
        )
        .filter((line): line is string => Boolean(line)),
    );
    const uniquePayment = [...new Set(paymentLines)];
    if (uniquePayment.length > 0) {
      lines.push("");
      lines.push("Your payment choice:");
      lines.push(...uniquePayment);
    }
  }

  // Highlight this player's tee time(s) with the full fourball roster
  // so they know who they play with (not only their own name).
  if (mySlots.length > 0) {
    lines.push("");
    lines.push(
      mySlots.length === 1
        ? "Your tee time / fourball (all players on this slot):"
        : "Your tee times / fourballs (all players on each slot):",
    );
    for (const slot of mySlots) {
      const time = formatClubTimeHhMm(slot.startsAt, settings.timezone);
      const names = namesForSlot(slot.places, OPEN_SEAT);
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

  lines.push("");
  lines.push(
    shotgun
      ? "TIME | TEE | Player 1 | Player 2 | Player 3 | Player 4"
      : "TIME | Player 1 | Player 2 | Player 3 | Player 4",
  );
  lines.push("-".repeat(48));

  for (const slot of day.slots) {
    const time = formatClubTimeHhMm(slot.startsAt, settings.timezone);
    // Full sheet grid: keep em-dash for empty cells (compact table look).
    const names = namesForSlot(slot.places, "—");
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
    whatsappTemplate,
  };
}

/**
 * Booking confirmation email body: thanks, booked time, then full sheet text.
 * Wrap around the existing sheet summary — does not replace it.
 */
export function buildBookingThanksEmailText(params: {
  playerName?: string | null;
  /** e.g. WhatsApp {{1}} — date + tee-off time */
  bookedTimeLabel?: string | null;
  sheetText: string;
  jpegAttached?: boolean;
}): string {
  const name = params.playerName?.trim();
  const thanks = name
    ? `Thanks for your booking, ${name}.`
    : "Thanks for your booking.";
  const lead: string[] = [thanks, ""];
  const booked = params.bookedTimeLabel?.trim();
  if (booked) {
    lead.push(`Your tee time: ${booked}`);
    lead.push("");
  }
  if (params.jpegAttached) {
    lead.push("The current day's tee sheet JPEG is attached.");
    lead.push("");
  } else {
    lead.push(
      "Tee sheet JPEG could not be attached — full sheet text is below.",
    );
    lead.push("");
  }
  return `${lead.join("\n")}${params.sheetText}`;
}
