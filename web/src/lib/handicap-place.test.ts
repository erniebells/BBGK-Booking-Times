import { describe, expect, it } from "vitest";
import {
  isSheetVisitor,
  nextPlaceHandicapIndex,
  sheetVisitorWithOverride,
} from "./handicap-place";

describe("nextPlaceHandicapIndex", () => {
  it("keeps a typed visitor index when the listing has no match", () => {
    expect(
      nextPlaceHandicapIndex({
        listingIndex: null,
        existingIndex: 15.9,
        keepManualIndex: false,
      }),
    ).toBe(15.9);
  });

  it("uses the listing index for a matched member on refresh", () => {
    expect(
      nextPlaceHandicapIndex({
        listingIndex: 12.6,
        existingIndex: 13.0,
        keepManualIndex: false,
      }),
    ).toBe(12.6);
  });

  it("keeps a sheet edit until the next listing refresh", () => {
    expect(
      nextPlaceHandicapIndex({
        listingIndex: 12.6,
        existingIndex: 13.0,
        keepManualIndex: true,
      }),
    ).toBe(13.0);
  });
});

describe("isSheetVisitor", () => {
  it("is false for a club listing match", () => {
    expect(
      isSheetVisitor({ matchedRegular: true, userRole: null }),
    ).toBe(false);
  });

  it("is false for a registered member even without a listing name match", () => {
    expect(
      isSheetVisitor({ matchedRegular: false, userRole: "MEMBER" }),
    ).toBe(false);
  });

  it("is true for an unmatched booked name", () => {
    expect(
      isSheetVisitor({ matchedRegular: false, userRole: null }),
    ).toBe(true);
  });
});

describe("sheetVisitorWithOverride", () => {
  it("keeps a computed visitor", () => {
    expect(
      sheetVisitorWithOverride({
        computedVisitor: true,
        canFlagVisitor: true,
        visitorFromOtherClub: false,
      }),
    ).toBe(true);
  });

  it("marks a flaggable non-member as visitor when the admin sets the flag", () => {
    expect(
      sheetVisitorWithOverride({
        computedVisitor: false,
        canFlagVisitor: true,
        visitorFromOtherClub: true,
      }),
    ).toBe(true);
  });

  it("does not force visitor when a flaggable non-member is left unflagged", () => {
    expect(
      sheetVisitorWithOverride({
        computedVisitor: false,
        canFlagVisitor: true,
        visitorFromOtherClub: false,
      }),
    ).toBe(false);
  });

  it("ignores the flag for a club member", () => {
    expect(
      sheetVisitorWithOverride({
        computedVisitor: false,
        canFlagVisitor: false,
        visitorFromOtherClub: true,
      }),
    ).toBe(false);
  });
});
