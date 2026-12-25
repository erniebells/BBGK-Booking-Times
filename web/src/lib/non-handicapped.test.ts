import { describe, expect, it } from "vitest";
import {
  NON_HANDICAPPED_DISPLAY_HI,
  displayHandicapForSheet,
  isNonHandicappedVisitor,
} from "./non-handicapped";

describe("isNonHandicappedVisitor", () => {
  it("is true only for a visitor marked non-handicapped", () => {
    expect(
      isNonHandicappedVisitor({ isVisitor: true, nonHandicapped: true }),
    ).toBe(true);
    expect(
      isNonHandicappedVisitor({ isVisitor: false, nonHandicapped: true }),
    ).toBe(false);
  });
});

describe("displayHandicapForSheet", () => {
  it("shows HI 10 and no playing handicaps when no index is stored", () => {
    expect(
      displayHandicapForSheet({
        handicapIndex: null,
        playingHandicapYellow: 12,
        playingHandicapRed: 8,
        nonHandicapped: true,
      }),
    ).toEqual({
      handicapIndex: NON_HANDICAPPED_DISPLAY_HI,
      playingHandicapYellow: null,
      playingHandicapRed: null,
    });
  });

  it("keeps a typed index when one is stored", () => {
    expect(
      displayHandicapForSheet({
        handicapIndex: 18,
        playingHandicapYellow: 16,
        playingHandicapRed: 10,
        nonHandicapped: true,
      }),
    ).toEqual({
      handicapIndex: 18,
      playingHandicapYellow: 16,
      playingHandicapRed: 10,
    });
  });
});
