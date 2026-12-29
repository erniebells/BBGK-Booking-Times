import { describe, expect, it } from "vitest";
import { buildXlsx } from "./xlsx";

describe("xlsx export", () => {
  it("builds a zip workbook Google Sheets can open", () => {
    const buffer = buildXlsx([
      {
        name: "Saterdag",
        rows: [
          ["Player", "Fee"],
          ["Ann Example", 160],
        ],
      },
    ]);
    expect(buffer.subarray(0, 2).toString()).toBe("PK");
    expect(buffer.includes(Buffer.from("Ann Example"))).toBe(true);
  });
});
