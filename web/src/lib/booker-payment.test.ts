import { describe, expect, it } from "vitest";
import {
  bookerPaymentLabel,
  parsePayCover,
  parsePayMethod,
  parseSnapscanWebhookPayload,
  sheetFeeNote,
  sheetShowsBookerPayment,
  singleFeeAmountCents,
  snapscanPayUrl,
  snapscanPaymentCompleted,
} from "./booker-payment";

describe("booker payment choice", () => {
  it("shows the choice only when the sheet SnapScan flag is Yes", () => {
    expect(sheetShowsBookerPayment(true)).toBe(true);
    expect(sheetShowsBookerPayment(false)).toBe(false);
  });

  it("accepts the two cover and method choices", () => {
    expect(parsePayCover("self")).toBe("self");
    expect(parsePayCover("party")).toBe("party");
    expect(parsePayCover("")).toBeNull();
    expect(parsePayMethod("club")).toBe("club");
    expect(parsePayMethod("snapscan")).toBe("snapscan");
    expect(parsePayMethod("cash")).toBeNull();
  });

  it("copies the fee lines the sheet already shows", () => {
    expect(sheetFeeNote("Julyan", 180)).toBe("Entry fee: R180 · Prepaid: R70");
    expect(sheetFeeNote(null, 160)).toContain("Members: R160");
    expect(sheetFeeNote("Trellidor", 0)).toBe("");
  });

  it("labels a saved choice without inventing a SnapScan code", () => {
    expect(
      bookerPaymentLabel({
        payCover: "party",
        payMethod: "snapscan",
        payFeeNote: "Entry fee: R180 · Prepaid: R70",
      }),
    ).toBe(
      "Pay for the people I booked · Pay via SnapScan · Entry fee: R180 · Prepaid: R70",
    );
  });

  it("builds the club SnapScan URL with the booking reference", () => {
    expect(snapscanPayUrl({ reference: "TB-ABC123" })).toBe(
      "https://pos.snapscan.io/qr/yt6F1eid?id=TB-ABC123",
    );
    expect(singleFeeAmountCents("Entry fee: R180 · Prepaid: R70")).toBeNull();
    expect(singleFeeAmountCents("Members: R160")).toBe(16000);
  });

  it("reads the documented SnapScan webhook payment object", () => {
    const payload = parseSnapscanWebhookPayload(
      JSON.stringify({
        id: 1,
        status: "completed",
        merchantReference: "TB-ABC123",
        totalAmount: 1000,
        transactionType: "payment",
      }),
    );
    expect(payload?.merchantReference).toBe("TB-ABC123");
    expect(snapscanPaymentCompleted(payload!)).toBe(true);
    expect(
      snapscanPaymentCompleted({ status: "error", transactionType: "payment" }),
    ).toBe(false);
  });
});
