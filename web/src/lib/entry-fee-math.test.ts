import { describe, expect, it } from "vitest";
import {
  cashCountTotalRand,
  competitionSplit,
  computeCashUp,
  computePlayerFeeRand,
  defaultSaturdayCategory,
  meatBookkeepingRand,
  prizeAwardsRand,
  prizeCount,
  rankIndividuals,
  rankPairs,
  scoreCheckLabel,
  sheetStyleExpectedCashRand,
} from "./entry-fee-math";

describe("Saturday player fees", () => {
  it("charges a member R160 when they enter the competition", () => {
    expect(
      computePlayerFeeRand({
        categoryCode: "LID",
        greenFeeRand: 110,
        inCompetition: true,
        competitionFeeRand: 50,
        prepaid: false,
      }),
    ).toBe(160);
  });

  it("charges a prepaid member R50 for the competition only", () => {
    expect(
      computePlayerFeeRand({
        categoryCode: "LID",
        greenFeeRand: 110,
        inCompetition: true,
        competitionFeeRand: 50,
        prepaid: true,
      }),
    ).toBe(50);
  });

  it("never lets a fee go below R0", () => {
    expect(
      computePlayerFeeRand({
        categoryCode: "STUDENT",
        greenFeeRand: 0,
        inCompetition: false,
        competitionFeeRand: 50,
        prepaid: true,
      }),
    ).toBe(0);
    expect(
      computePlayerFeeRand({
        categoryCode: "NONE",
        greenFeeRand: 0,
        inCompetition: true,
        competitionFeeRand: 50,
        prepaid: true,
      }),
    ).toBe(0);
  });

  it("uses an override when a reason-backed exception is recorded", () => {
    expect(
      computePlayerFeeRand({
        categoryCode: "LID",
        greenFeeRand: 110,
        inCompetition: true,
        competitionFeeRand: 50,
        prepaid: true,
        overrideFeeRand: 0,
      }),
    ).toBe(0);
  });

  it("charges sponsored, free, and no-show players R0", () => {
    for (const status of ["SPONSORED", "FREE", "NO_SHOW"] as const) {
      expect(
        computePlayerFeeRand({
          categoryCode: "LID",
          greenFeeRand: 110,
          inCompetition: true,
          competitionFeeRand: 50,
          prepaid: false,
          status,
        }),
      ).toBe(0);
    }
  });
});

describe("Saturday prize split", () => {
  it("counts prizes as 20% of competitors rounded up, max 6", () => {
    expect(prizeCount(0)).toBe(0);
    expect(prizeCount(1)).toBe(1);
    expect(prizeCount(5)).toBe(1);
    expect(prizeCount(6)).toBe(2);
    expect(prizeCount(11)).toBe(3);
    expect(prizeCount(16)).toBe(4);
    expect(prizeCount(21)).toBe(5);
    expect(prizeCount(26)).toBe(6);
    expect(prizeCount(40)).toBe(6);
  });

  it("rounds prize and meat pools down to R10 and leaves Spog 2 unrounded", () => {
    expect(competitionSplit(28)).toMatchObject({
      prizePoolRand: 610,
      meatPrizePoolRand: 500,
      spog2Rand: 140,
      prizeCount: 6,
      awards: [170, 140, 110, 80, 50, 20],
      undistributedPrizeRand: 40,
    });
    expect(prizeAwardsRand(6)).toEqual([80, 40]);
    expect(competitionSplit(6).prizePoolRand).toBe(130);
  });
});

describe("meat-day bookkeeping", () => {
  it("calculates R80 per paying competition player only when the day toggle is on", () => {
    expect(
      meatBookkeepingRand({
        meatDayEnabled: true,
        payingCompetitionPlayers: 52,
        meatContributionRand: 80,
      }),
    ).toBe(4160);
    expect(
      meatBookkeepingRand({
        meatDayEnabled: false,
        payingCompetitionPlayers: 52,
        meatContributionRand: 80,
      }),
    ).toBe(0);
  });

  it("does not change expected cash when the meat-day figure is on", () => {
    const cashUp = computeCashUp({
      feesChargedRand: 3420,
      cashReceivedRand: 3420,
      cardReceivedRand: 5430,
      snapscanReceivedRand: 0,
      eftReceivedRand: 0,
      payoutsRand: 900,
      refundsRand: 0,
      countedCashRand: 2520,
    });
    expect(
      meatBookkeepingRand({
        meatDayEnabled: true,
        payingCompetitionPlayers: 52,
        meatContributionRand: 80,
      }),
    ).toBe(4160);
    expect(cashUp.expectedCashRand).toBe(2520);
  });
});

describe("default Saturday categories", () => {
  it("defaults an unmatched visitor to member guest", () => {
    expect(defaultSaturdayCategory({ isMember: false })).toBe("GUEST");
    expect(
      computePlayerFeeRand({
        categoryCode: "GUEST",
        greenFeeRand: 120,
        inCompetition: true,
        competitionFeeRand: 50,
        prepaid: false,
      }),
    ).toBe(170);
  });
});

describe("26 December cash-up arithmetic", () => {
  it("matches the sponsored-day sheet totals with invented player fees", () => {
    const fullPrice = Array.from({ length: 48 }, (_, i) => ({
      name: `Visitor${String(i + 1).padStart(2, "0")}`,
      fee: 180,
    }));
    const prepaid = [
      { name: "PrepaidAlpha", fee: 70 },
      { name: "PrepaidBeta", fee: 70 },
      { name: "PrepaidGamma", fee: 70 },
    ];
    const exception = [{ name: "PrepaidDelta", fee: 0 }];
    const sponsored = [
      { name: "GuestA", fee: 0 },
      { name: "GuestB", fee: 0 },
      { name: "GuestC", fee: 0 },
      { name: "GuestD", fee: 0 },
    ];
    const fees = [...fullPrice, ...prepaid, ...exception, ...sponsored].reduce(
      (sum, row) => sum + row.fee,
      0,
    );
    expect(fees).toBe(8850);

    const payouts = 400 + 200 + 300;
    const card = 5430;
    const expected = sheetStyleExpectedCashRand({
      feesRand: fees,
      payoutsRand: payouts,
      cardRand: card,
    });
    expect(payouts).toBe(900);
    expect(expected).toBe(2520);

    const counted = cashCountTotalRand({
      r200: 2,
      r100: 21,
      r50: 0,
      r20: 1,
      r10: 0,
      coinsRand: 0,
    });
    expect(counted).toBe(2520);

    const cashReceived = fees - card;
    const cashUp = computeCashUp({
      feesChargedRand: fees,
      cashReceivedRand: cashReceived,
      cardReceivedRand: card,
      snapscanReceivedRand: 0,
      eftReceivedRand: 0,
      payoutsRand: payouts,
      refundsRand: 0,
      countedCashRand: counted,
    });
    expect(cashReceived).toBe(3420);
    expect(cashUp.expectedCashRand).toBe(2520);
    expect(cashUp.differenceRand).toBe(0);
    expect(cashUp.outstandingRand).toBe(0);
  });

  it("does not count unpaid players as cash", () => {
    const cashUp = computeCashUp({
      feesChargedRand: 320,
      cashReceivedRand: 160,
      cardReceivedRand: 0,
      snapscanReceivedRand: 0,
      eftReceivedRand: 0,
      payoutsRand: 0,
      refundsRand: 0,
      countedCashRand: 160,
    });
    expect(cashUp.outstandingRand).toBe(160);
    expect(cashUp.expectedCashRand).toBe(160);
    expect(cashUp.receivedRand).toBe(160);
  });
});

describe("scores and rankings", () => {
  it("checks net points against handicap and gross strokes", () => {
    expect(
      scoreCheckLabel({ handicap: 7, grossStrokes: 86, netPoints: 29 }),
    ).toBe("OK");
    expect(
      scoreCheckLabel({ handicap: 39, grossStrokes: 121, netPoints: 28 }),
    ).toBe("CHECK");
    expect(
      scoreCheckLabel({ handicap: null, grossStrokes: null, netPoints: null }),
    ).toBe("—");
  });

  it("ranks individuals and pairs by score descending then handicap ascending", () => {
    const ranked = rankIndividuals([
      { id: "1", playerName: "Ann", handicap: 18, netPoints: 34 },
      { id: "2", playerName: "Bea", handicap: 8, netPoints: 36 },
      { id: "3", playerName: "Cara", handicap: 12, netPoints: 36 },
    ]);
    expect(ranked.map((p) => p.playerName)).toEqual(["Bea", "Cara", "Ann"]);

    const pairs = rankPairs([
      { id: "p1", playerNames: "Ann + Bea", handicap: 30, score: 40 },
      { id: "p2", playerNames: "Cara + Dee", handicap: 22, score: 41 },
    ]);
    expect(pairs.map((p) => p.id)).toEqual(["p2", "p1"]);
  });
});
