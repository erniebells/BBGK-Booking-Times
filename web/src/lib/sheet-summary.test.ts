import { describe, expect, it } from "vitest";
import { formatFourballLine } from "./sheet-summary";

describe("formatFourballLine", () => {
  it("lists all four players for a tee-time slot", () => {
    expect(
      formatFourballLine({
        time: "08:00",
        teeNumber: 1,
        shotgun: false,
        names: ["Alice", "Bob", "Carol", "—"],
      }),
    ).toBe("08:00 — P1: Alice · P2: Bob · P3: Carol · P4: —");
  });

  it("includes tee number for shotgun", () => {
    expect(
      formatFourballLine({
        time: "07:30",
        teeNumber: 4,
        shotgun: true,
        names: ["Dan", "Eve", "—", "—"],
      }),
    ).toBe("07:30 Tee 4 — P1: Dan · P2: Eve · P3: — · P4: —");
  });
});
