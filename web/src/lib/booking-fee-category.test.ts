import { describe, expect, it } from "vitest";
import { bookingPayableAmountCents } from "./booker-payment";
import {
  bookingCategoryFeeRand,
  DEFAULT_GUEST_BOOKING_CATEGORY,
  guestBookingFeeOptions,
  needsGuestFeeDropdown,
  resolveBookingFeeCategory,
} from "./booking-fee-category";

describe("booking fee category", () => {
  it("gives a club member the member fee and hides the dropdown", () => {
    expect(needsGuestFeeDropdown(true)).toBe(false);
    expect(
      resolveBookingFeeCategory({
        isClubMember: true,
        chosenCategory: "VISITOR_NO_CARD",
      }),
    ).toBe("LID");
    expect(
      bookingCategoryFeeRand({
        categoryCode: "LID",
      }),
    ).toBe(160);
  });

  it("auto-applies prepaid and student member fees", () => {
    expect(
      resolveBookingFeeCategory({ isClubMember: true, isJunior: true }),
    ).toBe("STUDENT");
    expect(
      bookingCategoryFeeRand({ categoryCode: "LID", prepaid: true }),
    ).toBe(50);
    expect(
      bookingCategoryFeeRand({ categoryCode: "STUDENT" }),
    ).toBe(50);
  });

  it("defaults a non-member to guest of a member and prices every dropdown category", () => {
    expect(needsGuestFeeDropdown(false)).toBe(true);
    expect(
      resolveBookingFeeCategory({ isClubMember: false }),
    ).toBe(DEFAULT_GUEST_BOOKING_CATEGORY);
    expect(guestBookingFeeOptions()).toEqual([
      { code: "GUEST", label: "Guest of a member", feeRand: 170 },
      { code: "STUDENT", label: "Student", feeRand: 50 },
      { code: "AFFILIATED", label: "South Cape affiliated", feeRand: 180 },
      { code: "VISITOR_SAGU", label: "Visitor with SAGU card", feeRand: 230 },
      { code: "VISITOR_NO_CARD", label: "Visitor without SAGU card", feeRand: 300 },
    ]);
    expect(
      resolveBookingFeeCategory({
        isClubMember: false,
        chosenCategory: "VISITOR_SAGU",
      }),
    ).toBe("VISITOR_SAGU");
  });

  it("totals a SnapScan group payment from each player's chosen category", () => {
    const member = bookingCategoryFeeRand({ categoryCode: "LID" });
    const guest = bookingCategoryFeeRand({
      categoryCode: resolveBookingFeeCategory({
        isClubMember: false,
        chosenCategory: "GUEST",
      }),
    });
    const visitor = bookingCategoryFeeRand({
      categoryCode: resolveBookingFeeCategory({
        isClubMember: false,
        chosenCategory: "VISITOR_NO_CARD",
      }),
    });
    expect(member).toBe(160);
    expect(guest).toBe(170);
    expect(visitor).toBe(300);
    expect(
      bookingPayableAmountCents({
        payCover: "party",
        partyFeeRands: [member, guest, visitor],
      }),
    ).toBe(63000);
  });
});
