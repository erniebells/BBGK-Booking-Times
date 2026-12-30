import {
  CompetitionDayKind,
  CompetitionDayLock,
  CompetitionEntryStatus,
  CompetitionPayMethod,
  CompetitionPayoutKind,
  type Prisma,
} from "@prisma/client";
import { prisma } from "./prisma";
import { matchPlayerHandicap } from "./handicap-place";
import { decimalToNumber } from "./playing-day-settings";
import { formatClubDate, formatClubDateInput, formatClubTimeHhMm } from "./slots";
import {
  cashCountTotalRand,
  competitionSplit,
  computeCashUp,
  computePlayerFeeRand,
  DEFAULT_FEE_CATEGORIES,
  isNormalSaturdayDay,
  defaultSaturdayCategory,
  meatBookkeepingRand,
  rankIndividuals,
  rankPairs,
  scoreCheckLabel,
  type CashUpResult,
  type EntryStatus,
  type PayMethod,
  type PayoutKind,
} from "./entry-fee-math";

export type FeeCatalog = {
  competitionFeeRand: number;
  prepaidDiscountRand: number;
  meatContributionRand: number;
  prizePerPlayerRand: number;
  meatPrizePerPlayerRand: number;
  spog2PerPlayerRand: number;
  maxPrizeCount: number;
  prizePercent: number;
  categories: Array<{
    code: string;
    label: string;
    greenFeeRand: number;
    inSaturdayDropdown: boolean;
    active: boolean;
  }>;
};

export async function ensureFeeCatalog(): Promise<FeeCatalog> {
  await prisma.feeSettings.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  for (const [index, category] of DEFAULT_FEE_CATEGORIES.entries()) {
    await prisma.feeCategory.upsert({
      where: { code: category.code },
      create: {
        code: category.code,
        label: category.label,
        greenFeeRand: category.greenFeeRand,
        sortOrder: (index + 1) * 10,
        inSaturdayDropdown: category.inSaturdayDropdown,
      },
      update: {},
    });
  }
  const [settings, categories] = await Promise.all([
    prisma.feeSettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.feeCategory.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return {
    competitionFeeRand: settings.competitionFeeRand,
    prepaidDiscountRand: settings.prepaidDiscountRand,
    meatContributionRand: settings.meatContributionRand,
    prizePerPlayerRand: settings.prizePerPlayerRand,
    meatPrizePerPlayerRand: settings.meatPrizePerPlayerRand,
    spog2PerPlayerRand: settings.spog2PerPlayerRand,
    maxPrizeCount: settings.maxPrizeCount,
    prizePercent: settings.prizePercent,
    categories,
  };
}

function categoryFee(
  catalog: FeeCatalog,
  code: string,
): { label: string; greenFeeRand: number } {
  const found = catalog.categories.find((c) => c.code === code);
  return found ?? { label: code, greenFeeRand: 0 };
}

async function inferCategoryAndPrepaid(place: {
  playerName: string;
  playerUserId: string | null;
  visitorFromOtherClub: boolean;
}): Promise<{
  categoryCode: string;
  prepaid: boolean;
  playerUserId: string | null;
  handicap: number | null;
}> {
  const match = await matchPlayerHandicap(place.playerName);
  const userId = place.playerUserId ?? match.playerUserId;
  const user = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: {
          greenFeesPrepaid: true,
          isJunior: true,
          role: true,
        },
      })
    : null;

  const categoryCode = defaultSaturdayCategory({
    isJunior: user?.isJunior,
    isMember: user?.role === "MEMBER",
    visitorFromOtherClub: place.visitorFromOtherClub,
    matchedClubPlayer: !match.isVisitor,
  });

  return {
    categoryCode,
    prepaid: Boolean(user?.greenFeesPrepaid),
    playerUserId: userId,
    handicap:
      match.handicapIndex == null ? null : Math.round(match.handicapIndex),
  };
}

export async function listNormalSaturdayDays() {
  const days = await prisma.playingDay.findMany({
    orderBy: { date: "desc" },
    include: { competitionDay: true },
  });
  return days.filter((day) =>
    isNormalSaturdayDay({ date: day.date, sponsor: day.sponsor }),
  );
}

export async function ensureCompetitionDayForPlayingDay(playingDayId: string) {
  const catalog = await ensureFeeCatalog();
  const day = await prisma.playingDay.findUnique({ where: { id: playingDayId } });
  if (!day) return null;
  if (!isNormalSaturdayDay({ date: day.date, sponsor: day.sponsor })) {
    return null;
  }

  const existing = await prisma.competitionDay.findUnique({
    where: { playingDayId },
  });
  if (existing) {
    if (existing.lockStatus === CompetitionDayLock.OPEN) {
      await syncCompetitionEntries(existing.id);
    }
    return prisma.competitionDay.findUniqueOrThrow({ where: { id: existing.id } });
  }

  const created = await prisma.competitionDay.create({
    data: {
      playingDayId,
      kind: CompetitionDayKind.SATURDAY,
      date: day.date,
      title: day.title,
      competitionFeeRand: catalog.competitionFeeRand,
      meatContributionRand: catalog.meatContributionRand,
    },
  });
  await syncCompetitionEntries(created.id);
  return prisma.competitionDay.findUniqueOrThrow({ where: { id: created.id } });
}

export async function preserveCompetitionHistoryForPlayingDay(playingDayId: string) {
  const day = await prisma.playingDay.findUnique({ where: { id: playingDayId } });
  if (!day) return;
  await prisma.competitionDay.updateMany({
    where: { playingDayId },
    data: { date: day.date, title: day.title },
  });
}

export async function syncCompetitionEntries(competitionDayId: string) {
  const competitionDay = await prisma.competitionDay.findUnique({
    where: { id: competitionDayId },
  });
  if (!competitionDay || competitionDay.lockStatus === CompetitionDayLock.CLOSED) {
    return;
  }
  if (!competitionDay.playingDayId) return;

  const places = await prisma.bookingPlace.findMany({
    where: {
      booking: { cancelledAt: null },
      slot: { dayId: competitionDay.playingDayId },
    },
    include: {
      slot: { select: { startsAt: true, teeNumber: true } },
      booking: { select: { id: true, paidAt: true, payMethod: true } },
    },
    orderBy: [{ slot: { startsAt: "asc" } }, { position: "asc" }],
  });

  const existing = await prisma.competitionEntry.findMany({
    where: { competitionDayId },
  });
  const byPlace = new Map(
    existing
      .filter((entry) => entry.bookingPlaceId)
      .map((entry) => [entry.bookingPlaceId!, entry]),
  );
  const livePlaceIds = new Set(places.map((place) => place.id));

  for (const place of places) {
    const inferred = await inferCategoryAndPrepaid(place);
    const current = byPlace.get(place.id);
    if (!current) {
      await prisma.competitionEntry.create({
        data: {
          competitionDayId,
          bookingPlaceId: place.id,
          playerName: place.playerName,
          playerUserId: inferred.playerUserId,
          teeStartsAt: place.slot.startsAt,
          teeNumber: place.slot.teeNumber,
          position: place.position,
          categoryCode: place.feeCategoryCode?.trim() || inferred.categoryCode,
          prepaidApplied: inferred.prepaid,
          handicap: inferred.handicap,
          inCompetition: true,
        },
      });
      continue;
    }
    await prisma.competitionEntry.update({
      where: { id: current.id },
      data: {
        playerName: place.playerName,
        playerUserId: inferred.playerUserId ?? current.playerUserId,
        teeStartsAt: place.slot.startsAt,
        teeNumber: place.slot.teeNumber,
        position: place.position,
        prepaidApplied: inferred.prepaid,
        archivedAt: null,
        handicap: current.handicap ?? inferred.handicap,
      },
    });
  }

  for (const entry of existing) {
    if (entry.bookingPlaceId && !livePlaceIds.has(entry.bookingPlaceId)) {
      await prisma.competitionEntry.update({
        where: { id: entry.id },
        data: { archivedAt: entry.archivedAt ?? new Date() },
      });
    } else if (!entry.bookingPlaceId && !entry.archivedAt) {
      await prisma.competitionEntry.update({
        where: { id: entry.id },
        data: { archivedAt: new Date() },
      });
    }
  }

  await prefillSnapscanPayments(competitionDayId);
}

async function prefillSnapscanPayments(competitionDayId: string) {
  const catalog = await ensureFeeCatalog();
  const day = await prisma.competitionDay.findUniqueOrThrow({
    where: { id: competitionDayId },
    include: {
      entries: { include: { allocations: true, bookingPlace: { include: { booking: true } } } },
      payments: true,
    },
  });
  if (day.lockStatus === CompetitionDayLock.CLOSED) return;

  const paidPlaces = day.entries.filter(
    (entry) =>
      entry.bookingPlace?.booking.paidAt &&
      !entry.archivedAt &&
      entry.bookingPlace.booking.payMethod === "snapscan",
  );

  const byBooking = new Map<string, typeof paidPlaces>();
  for (const entry of paidPlaces) {
    const bookingId = entry.bookingPlace!.bookingId;
    const list = byBooking.get(bookingId) ?? [];
    list.push(entry);
    byBooking.set(bookingId, list);
  }

  for (const [bookingId, entries] of byBooking) {
    const already = day.payments.some(
      (payment) => payment.source === "SNAPSCAN_WEBHOOK" && payment.bookingId === bookingId,
    );
    if (already) continue;

    const unpaidEntries = entries.filter((entry) => paidAmount(entry.allocations) === 0);
    if (unpaidEntries.length === 0) continue;

    const lines = unpaidEntries.map((entry) => ({
      entry,
      fee: feeForEntry(entry, day, catalog),
    }));
    const amount = lines.reduce((sum, line) => sum + line.fee, 0);
    if (amount <= 0) continue;

    await prisma.competitionPayment.create({
      data: {
        competitionDayId,
        method: CompetitionPayMethod.SNAPSCAN,
        amountRand: amount,
        payerName: unpaidEntries[0]?.playerName ?? null,
        note: "SnapScan webhook",
        source: "SNAPSCAN_WEBHOOK",
        bookingId,
        allocations: {
          create: lines
            .filter((line) => line.fee > 0)
            .map((line) => ({
              entryId: line.entry.id,
              amountRand: line.fee,
            })),
        },
      },
    });
  }
}

function paidAmount(
  allocations: Array<{ amountRand: number }>,
): number {
  return allocations.reduce((sum, row) => sum + row.amountRand, 0);
}

export function feeForEntry(
  entry: {
    categoryCode: string;
    inCompetition: boolean;
    status: CompetitionEntryStatus | EntryStatus;
    prepaidApplied: boolean;
    overrideFeeRand: number | null;
  },
  day: { competitionFeeRand: number },
  catalog: FeeCatalog,
): number {
  const category = categoryFee(catalog, entry.categoryCode);
  return computePlayerFeeRand({
    categoryCode: entry.categoryCode,
    greenFeeRand: category.greenFeeRand,
    inCompetition: entry.inCompetition,
    competitionFeeRand: day.competitionFeeRand,
    prepaid: entry.prepaidApplied,
    prepaidDiscountRand: catalog.prepaidDiscountRand,
    status: entry.status as EntryStatus,
    overrideFeeRand: entry.overrideFeeRand,
  });
}

const dayInclude = {
  entries: {
    include: {
      allocations: { include: { payment: true } },
      bookingPlace: {
        include: { booking: { select: { id: true, paidAt: true, payMethod: true, reference: true } } },
      },
    },
    orderBy: [{ teeStartsAt: "asc" as const }, { position: "asc" as const }],
  },
  payments: { include: { allocations: true }, orderBy: { createdAt: "asc" as const } },
  payouts: { orderBy: { createdAt: "asc" as const } },
  cashCount: true,
  playingDay: { select: { id: true, date: true, title: true, sponsor: true, status: true } },
} satisfies Prisma.CompetitionDayInclude;

export type LoadedCompetitionDay = Prisma.CompetitionDayGetPayload<{
  include: typeof dayInclude;
}>;

export async function loadCompetitionDay(id: string) {
  return prisma.competitionDay.findUnique({
    where: { id },
    include: dayInclude,
  });
}

export type DayFeeView = {
  catalog: FeeCatalog;
  day: LoadedCompetitionDay;
  locked: boolean;
  entries: Array<{
    id: string;
    playerName: string;
    partnerName: string | null;
    teeLabel: string;
    position: number | null;
    categoryCode: string;
    categoryLabel: string;
    inCompetition: boolean;
    status: EntryStatus;
    prepaidApplied: boolean;
    overrideFeeRand: number | null;
    overrideReason: string | null;
    feeRand: number;
    paidRand: number;
    outstandingRand: number;
    methods: string;
    archived: boolean;
    handicap: number | null;
    netPoints: number | null;
    grossStrokes: number | null;
    pairScore: number | null;
    scoreCheck: "OK" | "CHECK" | "—";
    bookingPaidSnapscan: boolean;
  }>;
  split: ReturnType<typeof competitionSplit>;
  cashUp: CashUpResult;
  rankedIndividuals: Array<{
    id: string;
    playerName: string;
    partnerName: string | null;
    handicap: number | null;
    netPoints: number | null;
    prizeRand: number;
  }>;
  rankedPairs: Array<{
    id: string;
    playerNames: string;
    handicap: number | null;
    score: number | null;
  }>;
  unpaid: Array<{ playerName: string; outstandingRand: number }>;
    meatBookkeepingRand: number;
  payingCompetitionPlayers: number;
};

export async function buildDayFeeView(competitionDayId: string): Promise<DayFeeView | null> {
  const catalog = await ensureFeeCatalog();
  const day = await loadCompetitionDay(competitionDayId);
  if (!day) return null;

  const visible = day.entries.filter((entry) => {
    if (!entry.archivedAt) return true;
    return paidAmount(entry.allocations) > 0 || entry.netPoints != null;
  });

  const entries = visible.map((entry) => {
    const feeRand = feeForEntry(entry, day, catalog);
    const paidRand = paidAmount(entry.allocations);
    const methods = [
      ...new Set(entry.allocations.map((row) => row.payment.method)),
    ].join(", ");
    const teeLabel = entry.teeStartsAt
      ? `${formatClubTimeHhMm(entry.teeStartsAt)}${entry.teeNumber && entry.teeNumber > 1 ? ` T${entry.teeNumber}` : ""}`
      : "—";
    return {
      id: entry.id,
      playerName: entry.playerName,
      partnerName: entry.partnerName,
      teeLabel,
      position: entry.position,
      categoryCode: entry.categoryCode,
      categoryLabel: categoryFee(catalog, entry.categoryCode).label,
      inCompetition: entry.inCompetition,
      status: entry.status as EntryStatus,
      prepaidApplied: entry.prepaidApplied,
      overrideFeeRand: entry.overrideFeeRand,
      overrideReason: entry.overrideReason,
      feeRand,
      paidRand,
      outstandingRand: Math.max(0, feeRand - paidRand),
      methods,
      archived: Boolean(entry.archivedAt),
      handicap: entry.handicap,
      netPoints: entry.netPoints,
      grossStrokes: entry.grossStrokes,
      pairScore: entry.pairScore,
      scoreCheck: scoreCheckLabel({
        handicap: entry.handicap,
        grossStrokes: entry.grossStrokes,
        netPoints: entry.netPoints,
      }),
      bookingPaidSnapscan: Boolean(entry.bookingPlace?.booking.paidAt),
    };
  });

  const competitionPlayers = entries.filter(
    (entry) => entry.inCompetition && entry.status === "PLAYING" && !entry.archived,
  ).length;
  const payingCompetitionPlayers = entries.filter(
    (entry) =>
      entry.inCompetition &&
      entry.status === "PLAYING" &&
      entry.feeRand > 0 &&
      !entry.archived,
  ).length;
  const split = competitionSplit(competitionPlayers, catalog);
  const meat = meatBookkeepingRand({
    meatDayEnabled: day.meatDayEnabled,
    payingCompetitionPlayers,
    meatContributionRand: day.meatContributionRand,
  });

  const received = {
    CASH: 0,
    CARD: 0,
    SNAPSCAN: 0,
    EFT: 0,
  };
  for (const payment of day.payments) {
    received[payment.method as PayMethod] += payment.amountRand;
  }

  const payoutsRand = day.payouts
    .filter((payout) => payout.kind !== CompetitionPayoutKind.REFUND)
    .reduce((sum, payout) => sum + payout.amountRand, 0);
  const refundsRand = day.payouts
    .filter((payout) => payout.kind === CompetitionPayoutKind.REFUND)
    .reduce((sum, payout) => sum + payout.amountRand, 0);

  const counted = day.cashCount
    ? cashCountTotalRand(day.cashCount)
    : 0;
  const feesChargedRand = entries.reduce((sum, entry) => sum + entry.feeRand, 0);
  const cashUp = computeCashUp({
    feesChargedRand,
    cashReceivedRand: received.CASH,
    cardReceivedRand: received.CARD,
    snapscanReceivedRand: received.SNAPSCAN,
    eftReceivedRand: received.EFT,
    payoutsRand,
    refundsRand,
    countedCashRand: counted,
  });

  const rankedIndividuals = rankIndividuals(
    entries
      .filter((entry) => entry.status === "PLAYING")
      .map((entry) => ({
        id: entry.id,
        playerName: entry.playerName,
        partnerName: entry.partnerName,
        handicap: entry.handicap,
        netPoints: entry.netPoints,
      })),
  ).map((player, index) => ({
    ...player,
    prizeRand: split.awards[index] ?? 0,
  }));

  const rankedPairs = rankPairs(buildPairs(entries));

  return {
    catalog,
    day,
    locked: day.lockStatus === CompetitionDayLock.CLOSED,
    entries,
    split,
    cashUp,
    rankedIndividuals,
    rankedPairs,
    unpaid: entries
      .filter((entry) => entry.outstandingRand > 0)
      .map((entry) => ({
        playerName: entry.playerName,
        outstandingRand: entry.outstandingRand,
      })),
    meatBookkeepingRand: meat,
    payingCompetitionPlayers,
  };
}

function buildPairs(
  entries: DayFeeView["entries"],
): Array<{ id: string; playerNames: string; handicap: number | null; score: number | null }> {
  const live = entries.filter((entry) => !entry.archived && entry.status === "PLAYING");
  const used = new Set<string>();
  const pairs: Array<{
    id: string;
    playerNames: string;
    handicap: number | null;
    score: number | null;
  }> = [];

  for (const entry of live) {
    if (used.has(entry.id)) continue;
    const partner =
      (entry.partnerName &&
        live.find(
          (other) =>
            other.id !== entry.id &&
            !used.has(other.id) &&
            other.playerName.toLowerCase() === entry.partnerName!.toLowerCase(),
        )) ||
      live.find(
        (other) =>
          other.id !== entry.id &&
          !used.has(other.id) &&
          other.teeLabel === entry.teeLabel &&
          entry.position != null &&
          other.position === entry.position + 1 &&
          entry.position % 2 === 1,
      );
    if (!partner) continue;
    used.add(entry.id);
    used.add(partner.id);
    const handicap =
      entry.handicap != null && partner.handicap != null
        ? entry.handicap + partner.handicap
        : (entry.handicap ?? partner.handicap);
    const score =
      entry.pairScore ??
      partner.pairScore ??
      (entry.netPoints != null && partner.netPoints != null
        ? entry.netPoints + partner.netPoints
        : null);
    pairs.push({
      id: `${entry.id}:${partner.id}`,
      playerNames: `${entry.playerName} + ${partner.playerName}`,
      handicap,
      score,
    });
  }
  return pairs;
}

export async function monthlySummary(year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0));
  const days = await prisma.competitionDay.findMany({
    where: { date: { gte: start, lt: end } },
    orderBy: { date: "asc" },
  });
  const rows = [];
  for (const day of days) {
    const view = await buildDayFeeView(day.id);
    if (!view) continue;
    rows.push({
      id: day.id,
      title: day.title,
      date: day.date,
      dateLabel: formatClubDate(day.date),
      kind: day.kind,
      feesRand: view.cashUp.feesChargedRand,
      prizesRand:
        view.day.payouts
          .filter((p) => p.kind === "PRIZE" || p.kind === "SPOG2")
          .reduce((sum, p) => sum + p.amountRand, 0) ||
        view.split.prizePoolRand + view.split.spog2Rand,
      expensesRand: view.day.payouts
        .filter((p) => p.kind !== "PRIZE" && p.kind !== "SPOG2" && p.kind !== "MEAT_PRIZE")
        .reduce((sum, p) => sum + p.amountRand, 0),
      cashRand: view.cashUp.expectedCashRand,
      meatPrizeRand: view.split.meatPrizePoolRand,
      meatBookkeepingRand: view.meatBookkeepingRand,
      cardRand: view.cashUp.cardReceivedRand,
      snapscanRand: view.cashUp.snapscanReceivedRand,
      rounds: view.entries.filter((entry) => !entry.archived).length,
      lockStatus: day.lockStatus,
    });
  }
  const totals = rows.reduce(
    (acc, row) => ({
      feesRand: acc.feesRand + row.feesRand,
      prizesRand: acc.prizesRand + row.prizesRand,
      expensesRand: acc.expensesRand + row.expensesRand,
      cashRand: acc.cashRand + row.cashRand,
      meatPrizeRand: acc.meatPrizeRand + row.meatPrizeRand,
      meatBookkeepingRand: acc.meatBookkeepingRand + row.meatBookkeepingRand,
      cardRand: acc.cardRand + row.cardRand,
      snapscanRand: acc.snapscanRand + row.snapscanRand,
      rounds: acc.rounds + row.rounds,
    }),
    {
      feesRand: 0,
      prizesRand: 0,
      expensesRand: 0,
      cashRand: 0,
      meatPrizeRand: 0,
      meatBookkeepingRand: 0,
      cardRand: 0,
      snapscanRand: 0,
      rounds: 0,
    },
  );
  return { rows, totals };
}

export function monthInputValue(date = new Date()): string {
  return formatClubDateInput(date).slice(0, 7);
}

export { decimalToNumber };
export type { PayoutKind };
