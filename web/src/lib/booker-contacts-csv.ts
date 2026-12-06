import { prisma } from "./prisma";
import { getClubSettings } from "./club";
import { formatClubDateInput, formatClubTimeHhMm } from "./slots";
import { rowsToCsv } from "./teesheet-csv";

/** Columns for the admin booker contact report (filled bookings only). */
export const BOOKER_CONTACTS_CSV_HEADERS = [
  "date",
  "tee",
  "time",
  "booked_names",
  "booker_name",
  "phone_whatsapp",
  "booking_reference",
] as const;

export type BookerContactRowInput = {
  date: string;
  teeNumber: number;
  time: string;
  bookedNames: string[];
  bookerName: string;
  phoneWhatsapp: string;
  bookingReference: string;
};

/** Pure row mapper — one CSV row per filled booking. */
export function bookerContactToCsvRow(row: BookerContactRowInput): string[] {
  return [
    row.date,
    String(row.teeNumber),
    row.time,
    row.bookedNames.join("; "),
    row.bookerName,
    row.phoneWhatsapp,
    row.bookingReference,
  ];
}

/**
 * Build a CSV of people who booked on a playing day: tee time, names they
 * booked, and the booker's phone / WhatsApp (blank if missing).
 */
export async function buildBookerContactsCsv(dayId: string): Promise<{
  filename: string;
  csv: string;
} | null> {
  const settings = await getClubSettings();
  const day = await prisma.playingDay.findUnique({
    where: { id: dayId },
    include: {
      slots: {
        orderBy: [{ startsAt: "asc" }, { teeNumber: "asc" }],
        include: {
          places: {
            where: { booking: { cancelledAt: null } },
            orderBy: { position: "asc" },
            include: {
              booking: {
                include: {
                  owner: {
                    select: {
                      name: true,
                      whatsapp: true,
                      phone: true,
                    },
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

  // One row per booking; collect places across the day (normally one slot).
  const byBooking = new Map<
    string,
    {
      startsAt: Date;
      teeNumber: number;
      names: string[];
      bookerName: string;
      phoneWhatsapp: string;
      reference: string;
    }
  >();

  for (const slot of day.slots) {
    for (const place of slot.places) {
      const booking = place.booking;
      const existing = byBooking.get(booking.id);
      if (existing) {
        existing.names.push(place.playerName);
        // Prefer earliest tee time if a booking somehow spans slots.
        if (
          slot.startsAt.getTime() < existing.startsAt.getTime() ||
          (slot.startsAt.getTime() === existing.startsAt.getTime() &&
            slot.teeNumber < existing.teeNumber)
        ) {
          existing.startsAt = slot.startsAt;
          existing.teeNumber = slot.teeNumber;
        }
        continue;
      }
      const owner = booking.owner;
      byBooking.set(booking.id, {
        startsAt: slot.startsAt,
        teeNumber: slot.teeNumber,
        names: [place.playerName],
        bookerName: owner.name,
        phoneWhatsapp: owner.whatsapp || owner.phone || "",
        reference: booking.reference,
      });
    }
  }

  const ordered = [...byBooking.values()].sort((a, b) => {
    const t = a.startsAt.getTime() - b.startsAt.getTime();
    if (t !== 0) return t;
    return a.teeNumber - b.teeNumber;
  });

  const rows = ordered.map((b) =>
    bookerContactToCsvRow({
      date,
      teeNumber: b.teeNumber,
      time: formatClubTimeHhMm(b.startsAt, settings.timezone),
      bookedNames: b.names,
      bookerName: b.bookerName,
      phoneWhatsapp: b.phoneWhatsapp,
      bookingReference: b.reference,
    }),
  );

  return {
    filename: `bookers-${date}.csv`,
    csv: rowsToCsv([...BOOKER_CONTACTS_CSV_HEADERS], rows),
  };
}
