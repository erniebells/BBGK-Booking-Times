import { describe, expect, it } from "vitest";
import {
  OPEN_SEAT,
  formatFourballLine,
  formatWhatsAppDateTimeParam,
  formatWhatsAppFourballParam,
  namesForSlot,
} from "./sheet-summary";

describe("formatWhatsAppDateTimeParam ({{1}})", () => {
  it("joins playing date and tee-off time", () => {
    expect(
      formatWhatsAppDateTimeParam({
        dateLabel: "Sat 6 Dec 2025",
        time: "07:30",
        teeNumber: 1,
        shotgun: false,
      }),
    ).toBe("Sat 6 Dec 2025, 07:30");
  });

  it("includes tee for shotgun", () => {
    expect(
      formatWhatsAppDateTimeParam({
        dateLabel: "Sat 6 Dec 2025",
        time: "07:30",
        teeNumber: 4,
        shotgun: true,
      }),
    ).toBe("Sat 6 Dec 2025, 07:30 Tee 4");
  });
});

describe("formatWhatsAppFourballParam ({{2}})", () => {
  it("lists all seats with Open for empty", () => {
    expect(
      formatWhatsAppFourballParam(["Alice", "Bob", OPEN_SEAT, OPEN_SEAT]),
    ).toBe("P1: Alice · P2: Bob · P3: Open · P4: Open");
  });
});

describe("namesForSlot", () => {
  it("fills missing positions with Open", () => {
    expect(
      namesForSlot(
        [
          {
            position: 1,
            playerName: "Alice",
            booking: { ownerId: "u1", cancelledAt: null },
          },
          {
            position: 3,
            playerName: "Carol",
            booking: { ownerId: "u2", cancelledAt: null },
          },
        ],
        OPEN_SEAT,
      ),
    ).toEqual(["Alice", "Open", "Carol", "Open"]);
  });
});

describe("formatFourballLine", () => {
  it("lists all four players for a tee-time slot", () => {
    expect(
      formatFourballLine({
        time: "08:00",
        teeNumber: 1,
        shotgun: false,
        names: ["Alice", "Bob", "Carol", "Open"],
      }),
    ).toBe("08:00 — P1: Alice · P2: Bob · P3: Carol · P4: Open");
  });

  it("includes tee number for shotgun", () => {
    expect(
      formatFourballLine({
        time: "07:30",
        teeNumber: 4,
        shotgun: true,
        names: ["Dan", "Eve", "Open", "Open"],
      }),
    ).toBe("07:30 Tee 4 — P1: Dan · P2: Eve · P3: Open · P4: Open");
  });
});
