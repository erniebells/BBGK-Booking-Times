import { describe, expect, it } from "vitest";
import { PlayingDayStatus } from "@prisma/client";
import {
  memberMayClearOwnPlace,
  memberMayClearPlace,
  placeBelongsToMember,
} from "./place-clear";

const alex = {
  id: "user-alex",
  name: "Alex Example",
  bookingName: "Alex Example",
};
const sam = {
  id: "user-sam",
  name: "Sam Sample",
  bookingName: "Sam Sample",
};
const members = [alex, sam];

describe("placeBelongsToMember", () => {
  it("matches playerUserId first", () => {
    expect(
      placeBelongsToMember({
        actor: alex,
        placePlayerName: "Someone Else",
        placePlayerUserId: alex.id,
        members,
      }),
    ).toBe(true);
  });

  it("does not fall back to name when playerUserId belongs to another member", () => {
    expect(
      placeBelongsToMember({
        actor: alex,
        placePlayerName: "Alex Example",
        placePlayerUserId: sam.id,
        members,
      }),
    ).toBe(false);
  });

  it("allows an unambiguous exact full-name match when playerUserId is null", () => {
    expect(
      placeBelongsToMember({
        actor: alex,
        placePlayerName: "  alex   example ",
        placePlayerUserId: null,
        members,
      }),
    ).toBe(true);
  });

  it("never matches a partial or nickname-only name", () => {
    expect(
      placeBelongsToMember({
        actor: alex,
        placePlayerName: "Alex",
        placePlayerUserId: null,
        members,
      }),
    ).toBe(false);
  });

  it("denies an ambiguous exact full-name match shared by two members", () => {
    const twin = {
      id: "user-alex-twin",
      name: "Alex Example",
      bookingName: null,
    };
    expect(
      placeBelongsToMember({
        actor: alex,
        placePlayerName: "Alex Example",
        placePlayerUserId: null,
        members: [alex, twin, sam],
      }),
    ).toBe(false);
  });
});

describe("memberMayClearPlace", () => {
  const openPublished = {
    memberChangesOpen: true,
    dayStatus: PlayingDayStatus.PUBLISHED,
    actor: alex,
    members,
  };

  it("lets a member clear only their own place on another member's booking", () => {
    expect(
      memberMayClearOwnPlace({
        ...openPublished,
        placePlayerName: "Alex Example",
        placePlayerUserId: alex.id,
      }),
    ).toBe(true);
    expect(
      memberMayClearPlace({
        ...openPublished,
        asAdmin: false,
        ownerId: "user-riley",
        placePlayerName: "Alex Example",
        placePlayerUserId: alex.id,
      }),
    ).toBe(true);
  });

  it("denies clearing a teammate on the same four-ball", () => {
    expect(
      memberMayClearPlace({
        ...openPublished,
        asAdmin: false,
        ownerId: "user-riley",
        placePlayerName: "Sam Sample",
        placePlayerUserId: sam.id,
      }),
    ).toBe(false);
  });

  it("keeps booking-owner and admin permissions", () => {
    expect(
      memberMayClearPlace({
        ...openPublished,
        asAdmin: false,
        actor: sam,
        ownerId: sam.id,
        placePlayerName: "Alex Example",
        placePlayerUserId: alex.id,
      }),
    ).toBe(true);
    expect(
      memberMayClearPlace({
        ...openPublished,
        asAdmin: true,
        memberChangesOpen: false,
        dayStatus: PlayingDayStatus.CLOSED,
        ownerId: "user-riley",
        placePlayerName: "Sam Sample",
        placePlayerUserId: sam.id,
      }),
    ).toBe(true);
  });

  it("respects closed sheets and the member change cutoff", () => {
    expect(
      memberMayClearPlace({
        ...openPublished,
        asAdmin: false,
        dayStatus: PlayingDayStatus.CLOSED,
        ownerId: "user-riley",
        placePlayerName: "Alex Example",
        placePlayerUserId: alex.id,
      }),
    ).toBe(false);
    expect(
      memberMayClearPlace({
        ...openPublished,
        asAdmin: false,
        memberChangesOpen: false,
        ownerId: "user-riley",
        placePlayerName: "Alex Example",
        placePlayerUserId: alex.id,
      }),
    ).toBe(false);
  });
});
