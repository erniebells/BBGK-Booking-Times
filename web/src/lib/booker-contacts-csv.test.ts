import { describe, expect, it } from "vitest";
import {
  BOOKER_CONTACTS_CSV_HEADERS,
  bookerContactToCsvRow,
} from "./booker-contacts-csv";
import { rowsToCsv } from "./teesheet-csv";

describe("bookerContactToCsvRow", () => {
  it("joins booked names and keeps blank phone", () => {
    expect(
      bookerContactToCsvRow({
        date: "2026-12-06",
        teeNumber: 1,
        time: "07:30",
        bookedNames: ["Alice", "Bob"],
        bookerName: "Alice",
        phoneWhatsapp: "",
        bookingReference: "TB-ABCD",
      }),
    ).toEqual([
      "2026-12-06",
      "1",
      "07:30",
      "Alice; Bob",
      "Alice",
      "",
      "TB-ABCD",
    ]);
  });
});

describe("booker contacts CSV shape", () => {
  it("includes required contact columns", () => {
    expect([...BOOKER_CONTACTS_CSV_HEADERS]).toEqual([
      "date",
      "tee",
      "time",
      "booked_names",
      "booker_name",
      "phone_whatsapp",
      "booking_reference",
    ]);
  });

  it("emits a downloadable CSV with BOM", () => {
    const row = bookerContactToCsvRow({
      date: "2026-12-06",
      teeNumber: 6,
      time: "08:00",
      bookedNames: ["Chris"],
      bookerName: "Chris",
      phoneWhatsapp: "+27821234567",
      bookingReference: "TB-0001",
    });
    const csv = rowsToCsv([...BOOKER_CONTACTS_CSV_HEADERS], [row]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(
      "date,tee,time,booked_names,booker_name,phone_whatsapp,booking_reference\r\n",
    );
    expect(csv).toContain(
      "2026-12-06,6,08:00,Chris,Chris,+27821234567,TB-0001\r\n",
    );
  });
});
