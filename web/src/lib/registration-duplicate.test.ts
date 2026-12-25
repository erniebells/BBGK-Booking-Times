import { describe, expect, it } from "vitest";
import { registrationMatchIsBlocking } from "./registration-duplicate";

describe("registrationMatchIsBlocking", () => {
  it("blocks a complete existing account during first-time registration", () => {
    expect(
      registrationMatchIsBlocking({
        match: {
          id: "u1",
          email: "member@example.com",
          profileComplete: true,
        },
        submittedEmail: "member@example.com",
        provisional: true,
        currentUserId: null,
      }),
    ).toBe(true);
  });

  it("allows reclaiming the same incomplete account after an admin reset", () => {
    expect(
      registrationMatchIsBlocking({
        match: {
          id: "u1",
          email: "member@example.com",
          profileComplete: false,
        },
        submittedEmail: "member@example.com",
        provisional: true,
        currentUserId: null,
      }),
    ).toBe(false);
  });

  it("does not treat the signed-in player as a duplicate of themselves", () => {
    expect(
      registrationMatchIsBlocking({
        match: {
          id: "u1",
          email: "member@example.com",
          profileComplete: true,
        },
        submittedEmail: "member@example.com",
        provisional: false,
        currentUserId: "u1",
      }),
    ).toBe(false);
  });
});
