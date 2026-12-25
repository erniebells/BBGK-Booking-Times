import { describe, expect, it } from "vitest";
import { accountHeadingRole } from "./account-heading";

describe("accountHeadingRole", () => {
  it("labels a non-handicapped visitor as visitor even when stored role is MEMBER", () => {
    expect(
      accountHeadingRole({
        role: "MEMBER",
        nonHandicapped: true,
        homeClub: null,
      }),
    ).toBe("VISITOR");
  });

  it("labels a visitor from another club as visitor", () => {
    expect(
      accountHeadingRole({
        role: "MEMBER",
        nonHandicapped: false,
        homeClub: "Mosselbaai",
      }),
    ).toBe("VISITOR");
  });

  it("labels a stored guest role as visitor", () => {
    expect(
      accountHeadingRole({
        role: "GUEST",
        nonHandicapped: false,
        homeClub: null,
      }),
    ).toBe("VISITOR");
  });

  it("keeps MEMBER for a club member", () => {
    expect(
      accountHeadingRole({
        role: "MEMBER",
        nonHandicapped: false,
        homeClub: null,
      }),
    ).toBe("MEMBER");
    expect(
      accountHeadingRole({
        role: "MEMBER",
        nonHandicapped: false,
        homeClub: "Boggomsbaai Golf Club",
      }),
    ).toBe("MEMBER");
  });
});
