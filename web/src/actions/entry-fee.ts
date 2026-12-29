"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  CompetitionDayLock,
  CompetitionEntryStatus,
  CompetitionPayMethod,
  CompetitionPayoutKind,
} from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import type { ActionResult } from "./auth";
import {
  buildDayFeeView,
  ensureCompetitionDayForPlayingDay,
  ensureFeeCatalog,
} from "@/lib/entry-fee-day";

function parseRand(raw: string): number | null {
  const value = raw.trim();
  if (!/^-?\d+$/.test(value)) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 100000) return null;
  return n;
}

function parseCount(raw: string): number | null {
  const value = raw.trim() || "0";
  if (!/^\d+$/.test(value)) return null;
  return Number(value);
}

async function requireOpenDay(competitionDayId: string) {
  const day = await prisma.competitionDay.findUnique({
    where: { id: competitionDayId },
  });
  if (!day) return { ok: false as const, error: "Competition day not found." };
  if (day.lockStatus === CompetitionDayLock.CLOSED) {
    return { ok: false as const, error: "This day is closed. Reopen it before editing." };
  }
  return { ok: true as const, day };
}

function revalidateFees(competitionDayId: string, playingDayId?: string | null) {
  revalidatePath("/admin/fees");
  revalidatePath(`/admin/fees/${competitionDayId}`);
  revalidatePath("/admin/fees/reports");
  if (playingDayId) revalidatePath(`/admin/days/${playingDayId}`);
}

export async function openCompetitionDayAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const playingDayId = String(formData.get("playingDayId") ?? "");
  const created = await ensureCompetitionDayForPlayingDay(playingDayId);
  if (!created) return;
  revalidateFees(created.id, playingDayId);
  redirect(`/admin/fees/${created.id}`);
}

export async function saveDaySetupAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const competitionDayId = String(formData.get("competitionDayId") ?? "");
  const open = await requireOpenDay(competitionDayId);
  if (!open.ok) return open;

  const competitionFeeRand = parseRand(String(formData.get("competitionFeeRand") ?? ""));
  const meatContributionRand = parseRand(String(formData.get("meatContributionRand") ?? ""));
  const meatDayEnabled = String(formData.get("meatDayEnabled") ?? "") === "on";
  if (competitionFeeRand == null || meatContributionRand == null) {
    return { ok: false, error: "Enter whole-rand amounts for the competition fee and meat contribution." };
  }

  await prisma.competitionDay.update({
    where: { id: competitionDayId },
    data: { competitionFeeRand, meatContributionRand, meatDayEnabled },
  });
  await writeAudit({
    actorId: session.user.id,
    action: "entry_fee.day_setup",
    entityType: "CompetitionDay",
    entityId: competitionDayId,
    metadata: {
      dayId: open.day.playingDayId,
      competitionFeeRand,
      meatContributionRand,
      meatDayEnabled,
    },
  });
  revalidateFees(competitionDayId, open.day.playingDayId);
  return { ok: true, message: "Day setup saved." };
}

export async function saveEntryAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const entryId = String(formData.get("entryId") ?? "");
  const entry = await prisma.competitionEntry.findUnique({
    where: { id: entryId },
    include: { competitionDay: true },
  });
  if (!entry) return { ok: false, error: "Player fee row not found." };
  if (entry.competitionDay.lockStatus === CompetitionDayLock.CLOSED) {
    return { ok: false, error: "This day is closed. Reopen it before editing." };
  }

  const categoryCode = String(formData.get("categoryCode") ?? entry.categoryCode);
  const inCompetition = String(formData.get("inCompetition") ?? "") === "on";
  const statusRaw = String(formData.get("status") ?? "PLAYING");
  const status = (["PLAYING", "SPONSORED", "FREE", "NO_SHOW"] as const).includes(
    statusRaw as CompetitionEntryStatus,
  )
    ? (statusRaw as CompetitionEntryStatus)
    : CompetitionEntryStatus.PLAYING;
  const overrideRaw = String(formData.get("overrideFeeRand") ?? "").trim();
  const overrideReason = String(formData.get("overrideReason") ?? "").trim();
  let overrideFeeRand: number | null = null;
  if (overrideRaw) {
    overrideFeeRand = parseRand(overrideRaw);
    if (overrideFeeRand == null) {
      return { ok: false, error: "Override fee must be a whole rand amount." };
    }
    if (!overrideReason) {
      return { ok: false, error: "A fee override needs a reason." };
    }
  }

  const partnerName = String(formData.get("partnerName") ?? "").trim() || null;
  const handicap = parseOptionalInt(formData.get("handicap"));
  const netPoints = parseOptionalInt(formData.get("netPoints"));
  const grossStrokes = parseOptionalInt(formData.get("grossStrokes"));
  const pairScore = parseOptionalInt(formData.get("pairScore"));

  await prisma.competitionEntry.update({
    where: { id: entryId },
    data: {
      categoryCode,
      inCompetition,
      status,
      overrideFeeRand,
      overrideReason: overrideFeeRand == null ? null : overrideReason,
      partnerName,
      handicap,
      netPoints,
      grossStrokes,
      pairScore,
    },
  });

  await writeAudit({
    actorId: session.user.id,
    action: overrideFeeRand != null ? "entry_fee.override" : "entry_fee.entry_update",
    entityType: "CompetitionEntry",
    entityId: entryId,
    metadata: {
      dayId: entry.competitionDay.playingDayId,
      playerName: entry.playerName,
      categoryCode,
      inCompetition,
      status,
      overrideFeeRand,
      overrideReason: overrideFeeRand == null ? null : overrideReason,
    },
  });
  revalidateFees(entry.competitionDayId, entry.competitionDay.playingDayId);
  return { ok: true, message: "Player fee saved." };
}

function parseOptionalInt(raw: FormDataEntryValue | null): number | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (!/^-?\d+$/.test(value)) return null;
  return Number(value);
}

export async function recordPaymentAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const competitionDayId = String(formData.get("competitionDayId") ?? "");
  const open = await requireOpenDay(competitionDayId);
  if (!open.ok) return open;

  const methodRaw = String(formData.get("method") ?? "");
  if (!["CASH", "CARD", "SNAPSCAN", "EFT"].includes(methodRaw)) {
    return { ok: false, error: "Choose cash, card, SnapScan, or EFT." };
  }
  const amountRand = parseRand(String(formData.get("amountRand") ?? ""));
  if (amountRand == null || amountRand <= 0) {
    return { ok: false, error: "Enter a payment amount in whole rand." };
  }
  const entryIds = formData.getAll("entryId").map(String).filter(Boolean);
  if (entryIds.length === 0) {
    return { ok: false, error: "Choose at least one player for this payment." };
  }

  const view = await buildDayFeeView(competitionDayId);
  if (!view) return { ok: false, error: "Competition day not found." };

  const selected = view.entries.filter((entry) => entryIds.includes(entry.id));
  if (selected.length !== entryIds.length) {
    return { ok: false, error: "One of the selected players is not on this day." };
  }

  let remaining = amountRand;
  const allocations: Array<{ entryId: string; amountRand: number }> = [];
  for (const entry of selected) {
    if (remaining <= 0) break;
    const due = Math.max(0, entry.outstandingRand);
    const take = Math.min(due || remaining, remaining);
    if (take <= 0) continue;
    allocations.push({ entryId: entry.id, amountRand: take });
    remaining -= take;
  }
  if (allocations.length === 0) {
    return { ok: false, error: "Those players have nothing outstanding." };
  }
  if (remaining > 0) {
    allocations[allocations.length - 1]!.amountRand += remaining;
  }

  const payment = await prisma.competitionPayment.create({
    data: {
      competitionDayId,
      method: methodRaw as CompetitionPayMethod,
      amountRand,
      payerName: String(formData.get("payerName") ?? "").trim() || null,
      note: String(formData.get("note") ?? "").trim() || null,
      allocations: { create: allocations },
    },
  });

  await writeAudit({
    actorId: session.user.id,
    action: "entry_fee.payment",
    entityType: "CompetitionPayment",
    entityId: payment.id,
    metadata: {
      dayId: open.day.playingDayId,
      method: methodRaw,
      amountRand,
      playerNames: selected.map((entry) => entry.playerName),
    },
  });
  revalidateFees(competitionDayId, open.day.playingDayId);
  return { ok: true, message: "Payment recorded." };
}

export async function recordPayoutAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const competitionDayId = String(formData.get("competitionDayId") ?? "");
  const open = await requireOpenDay(competitionDayId);
  if (!open.ok) return open;

  const kindRaw = String(formData.get("kind") ?? "OTHER");
  const kinds = ["PRIZE", "MEAT_PRIZE", "SPOG2", "PETROL", "REFUND", "OTHER"] as const;
  if (!kinds.includes(kindRaw as (typeof kinds)[number])) {
    return { ok: false, error: "Choose a payout type." };
  }
  const amountRand = parseRand(String(formData.get("amountRand") ?? ""));
  const description = String(formData.get("description") ?? "").trim();
  if (amountRand == null || amountRand <= 0) {
    return { ok: false, error: "Enter a payout amount in whole rand." };
  }
  if (!description) {
    return { ok: false, error: "Enter a payout description." };
  }

  const payout = await prisma.competitionPayout.create({
    data: {
      competitionDayId,
      kind: kindRaw as CompetitionPayoutKind,
      description,
      amountRand,
    },
  });
  await writeAudit({
    actorId: session.user.id,
    action: kindRaw === "REFUND" ? "entry_fee.refund" : "entry_fee.payout",
    entityType: "CompetitionPayout",
    entityId: payout.id,
    metadata: {
      dayId: open.day.playingDayId,
      kind: kindRaw,
      description,
      amountRand,
      paidIn: "CASH",
    },
  });
  revalidateFees(competitionDayId, open.day.playingDayId);
  return {
    ok: true,
    message: kindRaw === "REFUND" ? "Refund recorded as a cash expense." : "Cash payout recorded.",
  };
}

export async function applySuggestedPayoutsAction(formData: FormData): Promise<void> {
  const session = await requireAdmin();
  const competitionDayId = String(formData.get("competitionDayId") ?? "");
  const open = await requireOpenDay(competitionDayId);
  if (!open.ok) return;
  const view = await buildDayFeeView(competitionDayId);
  if (!view) return;

  const existingPrize = view.day.payouts.some((p) => p.kind === "PRIZE");
  if (!existingPrize) {
    for (const [index, player] of view.rankedIndividuals.entries()) {
      const amount = view.split.awards[index] ?? 0;
      if (amount <= 0) continue;
      await prisma.competitionPayout.create({
        data: {
          competitionDayId,
          kind: CompetitionPayoutKind.PRIZE,
          description: `Prize ${index + 1}: ${player.playerName}`,
          amountRand: amount,
          entryId: player.id,
        },
      });
    }
  }
  if (!view.day.payouts.some((p) => p.kind === "MEAT_PRIZE") && view.split.meatPrizePoolRand > 0) {
    await prisma.competitionPayout.create({
      data: {
        competitionDayId,
        kind: CompetitionPayoutKind.MEAT_PRIZE,
        description: "Meat prizes",
        amountRand: view.split.meatPrizePoolRand,
      },
    });
  }
  if (!view.day.payouts.some((p) => p.kind === "SPOG2") && view.split.spog2Rand > 0) {
    await prisma.competitionPayout.create({
      data: {
        competitionDayId,
        kind: CompetitionPayoutKind.SPOG2,
        description: "Spog 2",
        amountRand: view.split.spog2Rand,
      },
    });
  }

  await writeAudit({
    actorId: session.user.id,
    action: "entry_fee.apply_prizes",
    entityType: "CompetitionDay",
    entityId: competitionDayId,
    metadata: { dayId: open.day.playingDayId },
  });
  revalidateFees(competitionDayId, open.day.playingDayId);
}

export async function saveCashCountAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const competitionDayId = String(formData.get("competitionDayId") ?? "");
  const open = await requireOpenDay(competitionDayId);
  if (!open.ok) return open;

  const counts = {
    r200: parseCount(String(formData.get("r200") ?? "0")),
    r100: parseCount(String(formData.get("r100") ?? "0")),
    r50: parseCount(String(formData.get("r50") ?? "0")),
    r20: parseCount(String(formData.get("r20") ?? "0")),
    r10: parseCount(String(formData.get("r10") ?? "0")),
    coinsRand: parseCount(String(formData.get("coinsRand") ?? "0")),
  };
  if (Object.values(counts).some((value) => value == null)) {
    return { ok: false, error: "Cash counts must be whole numbers." };
  }

  await prisma.competitionCashCount.upsert({
    where: { competitionDayId },
    create: { competitionDayId, ...(counts as Record<string, number>) },
    update: counts as Record<string, number>,
  });
  await writeAudit({
    actorId: session.user.id,
    action: "entry_fee.cash_count",
    entityType: "CompetitionDay",
    entityId: competitionDayId,
    metadata: { dayId: open.day.playingDayId, ...counts },
  });
  revalidateFees(competitionDayId, open.day.playingDayId);
  return { ok: true, message: "Cash count saved." };
}

export async function closeCompetitionDayAction(formData: FormData): Promise<void> {
  const session = await requireAdmin();
  const competitionDayId = String(formData.get("competitionDayId") ?? "");
  const open = await requireOpenDay(competitionDayId);
  if (!open.ok) return;
  const view = await buildDayFeeView(competitionDayId);
  if (!view) return;

  await prisma.competitionDay.update({
    where: { id: competitionDayId },
    data: {
      lockStatus: CompetitionDayLock.CLOSED,
      closedAt: new Date(),
      closedById: session.user.id,
      snapshotJson: JSON.stringify({
        cashUp: view.cashUp,
        split: view.split,
        entries: view.entries,
        closedAt: new Date().toISOString(),
      }),
    },
  });
  await writeAudit({
    actorId: session.user.id,
    action: "entry_fee.close",
    entityType: "CompetitionDay",
    entityId: competitionDayId,
    metadata: { dayId: open.day.playingDayId, cashUp: view.cashUp },
  });
  revalidateFees(competitionDayId, open.day.playingDayId);
}

export async function reopenCompetitionDayAction(formData: FormData): Promise<void> {
  const session = await requireAdmin();
  const competitionDayId = String(formData.get("competitionDayId") ?? "");
  const day = await prisma.competitionDay.findUnique({ where: { id: competitionDayId } });
  if (!day) return;

  await prisma.competitionDay.update({
    where: { id: competitionDayId },
    data: { lockStatus: CompetitionDayLock.OPEN },
  });
  await writeAudit({
    actorId: session.user.id,
    action: "entry_fee.reopen",
    entityType: "CompetitionDay",
    entityId: competitionDayId,
    metadata: { dayId: day.playingDayId, previousClosedAt: day.closedAt },
  });
  revalidateFees(competitionDayId, day.playingDayId);
}

export async function saveFeeSettingsAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  await ensureFeeCatalog();
  const fields = {
    competitionFeeRand: parseRand(String(formData.get("competitionFeeRand") ?? "")),
    prepaidDiscountRand: parseRand(String(formData.get("prepaidDiscountRand") ?? "")),
    meatContributionRand: parseRand(String(formData.get("meatContributionRand") ?? "")),
    prizePerPlayerRand: parseRand(String(formData.get("prizePerPlayerRand") ?? "")),
    meatPrizePerPlayerRand: parseRand(String(formData.get("meatPrizePerPlayerRand") ?? "")),
    spog2PerPlayerRand: parseRand(String(formData.get("spog2PerPlayerRand") ?? "")),
    maxPrizeCount: parseRand(String(formData.get("maxPrizeCount") ?? "")),
    prizePercent: parseRand(String(formData.get("prizePercent") ?? "")),
  };
  if (Object.values(fields).some((value) => value == null)) {
    return { ok: false, error: "Fee settings must be whole numbers." };
  }

  await prisma.feeSettings.update({
    where: { id: 1 },
    data: fields as Record<string, number>,
  });

  const categories = await prisma.feeCategory.findMany();
  for (const category of categories) {
    const amount = parseRand(String(formData.get(`category_${category.code}`) ?? ""));
    if (amount == null) {
      return { ok: false, error: `Enter a whole-rand green fee for ${category.label}.` };
    }
    await prisma.feeCategory.update({
      where: { id: category.id },
      data: { greenFeeRand: amount },
    });
  }

  await writeAudit({
    actorId: session.user.id,
    action: "entry_fee.settings",
    entityType: "FeeSettings",
    entityId: "1",
    metadata: fields,
  });
  revalidatePath("/admin/fees/settings");
  revalidatePath("/admin/fees");
  return { ok: true, message: "Fee settings saved." };
}
