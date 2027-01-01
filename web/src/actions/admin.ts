"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  AccountStatus,
  PlayingDayFormat,
  PlayingDayStatus,
  PlayingDayType,
  Role,
} from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import {
  combineDateAndTimeUtc,
  formatClubDate,
  formatClubDateInput,
  formatClubTimeHhMm,
  generateDefaultShotgunSlots,
  generateSlotTimes,
  generateTeeTimeSlots,
  parseClubDateInput,
  parseTimeToMinutes,
  minutesToTime,
} from "@/lib/slots";
import { getClubSettings } from "@/lib/club";
import { BookingError, cancelBooking, createBooking } from "@/lib/booking";
import {
  CREATE_DAY_FORM_KEYS,
  DAY_FORM_CORRECT_MESSAGE,
  EDIT_DAY_FORM_KEYS,
  clubDateFieldError,
  fieldErrorsFromZod,
  formString,
  readFormValues,
  slotCountFieldError,
  teeTimeFieldError,
} from "@/lib/playing-day-form";
import {
  SATURDAY_COMPETITION_FEES,
  defaultEntryFeeRand,
  normalizeHandicapAllowances,
  parseEntryFeeRand,
  parseHandicapAllowance,
  parseShowPlayingHandicapsFlag,
  parseSnapscanFlag,
  parseTeamPlayerCount,
} from "@/lib/playing-day-settings";
import type { ActionResult } from "./auth";

const clubDateSchema = z
  .string()
  .trim()
  .min(1, "Enter a date.")
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid calendar date.")
  .refine((value) => clubDateFieldError(value) === null, {
    message: "Enter a valid calendar date.",
  });

const baseDaySchema = z.object({
  title: z.string().min(1).max(120).optional(),
  date: clubDateSchema,
  type: z.enum(["NORMAL", "TOURNAMENT"]).default("NORMAL"),
  // NORMAL / TEE_TIMES = staggered tee times; SHOTGUN = everyone starts together
  sheetFormat: z.enum(["SHOTGUN", "TEE_TIMES", "NORMAL"]),
  formatLabel: z.string().max(80).optional(),
  sponsor: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

function dayFormFailure(
  formData: FormData,
  keys: readonly string[],
  fieldErrors: Record<string, string>,
  error: string = DAY_FORM_CORRECT_MESSAGE,
): ActionResult {
  return {
    ok: false,
    error,
    fieldErrors,
    values: readFormValues(formData, keys),
  };
}

function resolveFormat(
  raw: string,
): PlayingDayFormat {
  if (raw === "SHOTGUN") return PlayingDayFormat.SHOTGUN;
  return PlayingDayFormat.TEE_TIMES;
}

function readDaySettings(formData: FormData, sponsor: string | null) {
  const fieldErrors: Record<string, string> = {};
  const playerCount = parseTeamPlayerCount(formString(formData, "playerCount") || "4");
  if (playerCount == null) fieldErrors.playerCount = "Choose 1, 2, or 4 players.";

  const handicapAllowance = parseHandicapAllowance(
    formString(formData, "handicapAllowance") || "100",
  );
  if (handicapAllowance == null) {
    fieldErrors.handicapAllowance = "Choose a handicap allowance in 5% steps.";
  }

  const allowances = normalizeHandicapAllowances(
    [1, 2, 3, 4].map((n) => formString(formData, `handicapAllowance_${n}`)),
    handicapAllowance ?? 100,
  );
  if (playerCount === 4) {
    for (let n = 1; n <= 4; n++) {
      const raw = formString(formData, `handicapAllowance_${n}`);
      if (raw && parseHandicapAllowance(raw) == null) {
        fieldErrors[`handicapAllowance_${n}`] =
          "Choose a handicap allowance in 5% steps.";
      }
    }
  }

  const snapscan = parseSnapscanFlag(
    formString(formData, "paymentRequired") || "true",
  );
  if (snapscan == null) fieldErrors.paymentRequired = "Choose SnapScan Yes or No.";

  const showPlayingHandicaps = parseShowPlayingHandicapsFlag(
    formString(formData, "showPlayingHandicaps") || "true",
  );
  if (showPlayingHandicaps == null) {
    fieldErrors.showPlayingHandicaps =
      "Choose whether to show red/yellow playing handicaps.";
  }

  const feeRaw = formString(formData, "entryFee");
  const entryFee = sponsor
    ? feeRaw.trim() === ""
      ? defaultEntryFeeRand(true)
      : parseEntryFeeRand(feeRaw)
    : SATURDAY_COMPETITION_FEES[0].amount;
  if (sponsor && entryFee == null) {
    fieldErrors.entryFee = "Enter the entry fee in whole rand, with no cents.";
  }

  return {
    fieldErrors,
    playerCount: playerCount ?? 4,
    handicapAllowance: handicapAllowance ?? 100,
    handicapAllowances: allowances,
    paymentRequired: snapscan ?? true,
    showPlayingHandicaps: showPlayingHandicaps ?? true,
    entryFee: entryFee ?? defaultEntryFeeRand(Boolean(sponsor)),
  };
}

export async function previewSlots(formData: FormData): Promise<
  ActionResult & { times?: string[]; rows?: string[] }
> {
  await requireAdmin();
  const sheetFormat = String(formData.get("sheetFormat") ?? "TEE_TIMES");
  try {
    const format = resolveFormat(sheetFormat);
    if (format === PlayingDayFormat.SHOTGUN) {
      const wave1 = String(formData.get("firstTeeTime") ?? "10:30");
      const wave2Raw = String(formData.get("secondTeeTime") ?? "").trim();
      const slots = generateDefaultShotgunSlots(
        wave1,
        wave2Raw || undefined,
      );
      return {
        ok: true,
        rows: slots.map((s) => `${s.startTime} · Tee ${s.teeNumber}`),
        times: slots.map((s) => s.startTime),
      };
    }
    const first = String(formData.get("firstTeeTime") ?? "10:00");
    const slotCount = Number(formData.get("slotCount") || 10);
    const times = generateTeeTimeSlots(first, slotCount, 10);
    return { ok: true, times, rows: times.map((t) => `${t} · Tee 1`) };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not generate slots.",
    };
  }
}

const editDaySchema = z.object({
  dayId: z.string().min(1),
  title: z.string().min(1).max(120),
  date: clubDateSchema,
  sponsor: z.string().max(120).optional(),
  formatLabel: z.string().min(1).max(80),
  notes: z.string().max(2000).optional(),
});

/** Edit playing-day date, name, sponsor, format of play, and notes (keeps slots/bookings). */
export async function updatePlayingDayDetails(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const parsed = editDaySchema.safeParse({
    dayId: formData.get("dayId"),
    title: formData.get("title"),
    date: formData.get("date"),
    sponsor: formData.get("sponsor") || undefined,
    formatLabel: formData.get("formatLabel"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFromZod(parsed.error);
    const dateError = clubDateFieldError(formString(formData, "date"));
    if (dateError) fieldErrors.date = dateError;
    return dayFormFailure(
      formData,
      EDIT_DAY_FORM_KEYS,
      fieldErrors,
      "Please correct the highlighted fields.",
    );
  }

  const day = await prisma.playingDay.findUnique({
    where: { id: parsed.data.dayId },
    include: {
      slots: { select: { id: true, startsAt: true } },
    },
  });
  if (!day) return { ok: false, error: "Tee sheet not found." };

  const settings = await getClubSettings();
  let nextDate: Date;
  try {
    nextDate = parseClubDateInput(parsed.data.date);
  } catch {
    return dayFormFailure(formData, EDIT_DAY_FORM_KEYS, {
      date: "Enter a valid calendar date.",
    });
  }
  const prevDateKey = formatClubDateInput(day.date, settings.timezone);
  const dateChanged = prevDateKey !== parsed.data.date;
  const title = parsed.data.title.trim();
  const sponsor = parsed.data.sponsor?.trim() || null;
  const formatLabel = parsed.data.formatLabel.trim();
  const notes = parsed.data.notes?.trim() || null;
  const settingsFields = readDaySettings(formData, sponsor);
  if (Object.keys(settingsFields.fieldErrors).length > 0) {
    return dayFormFailure(
      formData,
      EDIT_DAY_FORM_KEYS,
      settingsFields.fieldErrors,
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.playingDay.update({
      where: { id: day.id },
      data: {
        title,
        date: nextDate,
        sponsor,
        formatLabel,
        notes,
        playerCount: settingsFields.playerCount,
        handicapAllowance: settingsFields.handicapAllowance,
        handicapAllowances: settingsFields.handicapAllowances,
        paymentRequired: settingsFields.paymentRequired,
        showPlayingHandicaps: settingsFields.showPlayingHandicaps,
        entryFee: settingsFields.entryFee,
      },
    });
    if (dateChanged) {
      for (const slot of day.slots) {
        const wallTime = formatClubTimeHhMm(slot.startsAt, settings.timezone);
        await tx.teeSlot.update({
          where: { id: slot.id },
          data: {
            startsAt: combineDateAndTimeUtc(
              nextDate,
              wallTime,
              settings.timezone,
            ),
          },
        });
      }
    }
  });

  await writeAudit({
    actorId: session.user.id,
    action: "playing_day.edit",
    entityType: "PlayingDay",
    entityId: day.id,
    metadata: {
      dayId: day.id,
      title,
      date: parsed.data.date,
      sponsor,
      formatLabel,
      notes,
      dateChanged,
      slotsShifted: dateChanged ? day.slots.length : 0,
      playerCount: settingsFields.playerCount,
      handicapAllowance: settingsFields.handicapAllowance,
      paymentRequired: settingsFields.paymentRequired,
      showPlayingHandicaps: settingsFields.showPlayingHandicaps,
      entryFee: settingsFields.entryFee,
    },
  });

  revalidatePath("/admin");
  revalidatePath(`/admin/days/${day.id}`);
  revalidatePath(`/admin/days/${day.id}/edit`);
  revalidatePath("/days");
  revalidatePath(`/days/${day.id}`);
  redirect(`/admin/days/${day.id}`);
}

export async function createPlayingDay(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult & { dayId?: string }> {
  const session = await requireAdmin();
  const parsed = baseDaySchema.safeParse({
    title: formData.get("title") || undefined,
    date: formData.get("date"),
    type: formData.get("type") || "NORMAL",
    sheetFormat: formData.get("sheetFormat") || "TEE_TIMES",
    formatLabel: formData.get("formatLabel") || undefined,
    sponsor: formData.get("sponsor") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFromZod(parsed.error);
    const dateError = clubDateFieldError(formString(formData, "date"));
    if (dateError) fieldErrors.date = dateError;
    return dayFormFailure(
      formData,
      CREATE_DAY_FORM_KEYS,
      fieldErrors,
      "Invalid day details — check the date and format. Please correct the highlighted fields.",
    );
  }

  const settings = await getClubSettings();
  // Calendar day the admin picked (noon UTC anchor — see parseClubDateInput).
  // Any weekday is allowed; only impossible calendar dates are rejected.
  let date: Date;
  try {
    date = parseClubDateInput(parsed.data.date);
  } catch {
    return dayFormFailure(formData, CREATE_DAY_FORM_KEYS, {
      date: "Enter a valid calendar date.",
    });
  }
  const format = resolveFormat(parsed.data.sheetFormat);
  const sponsor = parsed.data.sponsor?.trim() || null;
  const settingsFields = readDaySettings(formData, sponsor);
  if (Object.keys(settingsFields.fieldErrors).length > 0) {
    return dayFormFailure(
      formData,
      CREATE_DAY_FORM_KEYS,
      settingsFields.fieldErrors,
    );
  }

  let firstTeeTime = "10:00";
  let lastTeeTime = "09:00";
  let intervalMinutes = 10;
  let slotCreates: { startsAt: Date; capacity: number; teeNumber: number }[] = [];

  try {
    if (format === PlayingDayFormat.SHOTGUN) {
      firstTeeTime = String(formData.get("firstTeeTime") ?? "10:30");
      const wave2Raw = String(formData.get("secondTeeTime") ?? "").trim();
      const wave1Error = teeTimeFieldError(firstTeeTime, "Wave 1 start time");
      const wave2Error = wave2Raw
        ? teeTimeFieldError(wave2Raw, "Wave 2 start time")
        : null;
      if (wave1Error || wave2Error) {
        return dayFormFailure(formData, CREATE_DAY_FORM_KEYS, {
          ...(wave1Error ? { firstTeeTime: wave1Error } : {}),
          ...(wave2Error ? { secondTeeTime: wave2Error } : {}),
        });
      }
      const slots = generateDefaultShotgunSlots(
        firstTeeTime,
        wave2Raw || undefined,
      );
      const mins = slots.map((s) => parseTimeToMinutes(s.startTime));
      lastTeeTime = minutesToTime(Math.max(...mins));
      intervalMinutes = 12;
      slotCreates = slots.map((s) => ({
        startsAt: combineDateAndTimeUtc(date, s.startTime, settings.timezone),
        capacity: 4,
        teeNumber: s.teeNumber,
      }));
    } else {
      firstTeeTime = String(formData.get("firstTeeTime") ?? "10:00");
      const slotCountRaw = String(formData.get("slotCount") || 10);
      const slotCount = Number(slotCountRaw);
      const timeError = teeTimeFieldError(firstTeeTime, "First start time");
      const countError = slotCountFieldError(slotCountRaw);
      if (timeError || countError) {
        return dayFormFailure(formData, CREATE_DAY_FORM_KEYS, {
          ...(timeError ? { firstTeeTime: timeError } : {}),
          ...(countError ? { slotCount: countError } : {}),
        });
      }
      intervalMinutes = 10;
      const times = generateTeeTimeSlots(
        firstTeeTime,
        slotCount,
        intervalMinutes,
      );
      lastTeeTime = times[times.length - 1]!;
      slotCreates = times.map((t) => ({
        startsAt: combineDateAndTimeUtc(date, t, settings.timezone),
        capacity: 4,
        teeNumber: 1,
      }));
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "Invalid tee times.";
    const fieldErrors: Record<string, string> = {};
    if (/wave 2/i.test(message)) fieldErrors.secondTeeTime = message;
    else if (/slot/i.test(message)) fieldErrors.slotCount = message;
    else fieldErrors.firstTeeTime = message;
    return dayFormFailure(
      formData,
      CREATE_DAY_FORM_KEYS,
      fieldErrors,
      message,
    );
  }

  const dateTitle = formatClubDate(date, settings.timezone);
  const title =
    (parsed.data.title && parsed.data.title.trim() && parsed.data.title.trim() !== "Club day"
      ? parsed.data.title.trim()
      : dateTitle);

  const day = await prisma.playingDay.create({
    data: {
      title,
      date,
      type: parsed.data.type as PlayingDayType,
      format,
      formatLabel: parsed.data.formatLabel?.trim() || "IPS",
      sponsor,
      notes: parsed.data.notes || null,
      firstTeeTime,
      lastTeeTime,
      intervalMinutes,
      status: PlayingDayStatus.DRAFT,
      playerCount: settingsFields.playerCount,
      handicapAllowance: settingsFields.handicapAllowance,
      handicapAllowances: settingsFields.handicapAllowances,
      paymentRequired: settingsFields.paymentRequired,
      showPlayingHandicaps: settingsFields.showPlayingHandicaps,
      entryFee: settingsFields.entryFee,
      slots: { create: slotCreates },
    },
  });

  await writeAudit({
    actorId: session.user.id,
    action: "playing_day.create",
    entityType: "PlayingDay",
    entityId: day.id,
    metadata: {
      dayId: day.id,
      title: day.title,
      date: parsed.data.date,
      format,
      slots: slotCreates.length,
    },
  });

  revalidatePath("/admin");
  revalidatePath(`/admin/days/${day.id}`);
  redirect(`/admin/days/${day.id}`);
}

export async function setPlayingDayStatus(
  dayId: string,
  status: PlayingDayStatus,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const day = await prisma.playingDay.update({
    where: { id: dayId },
    data: { status },
  });
  await writeAudit({
    actorId: session.user.id,
    action: `playing_day.${status.toLowerCase()}`,
    entityType: "PlayingDay",
    entityId: day.id,
    metadata: { dayId: day.id, status },
  });
  revalidatePath("/admin");
  revalidatePath(`/admin/days/${dayId}`);
  revalidatePath("/days");
  revalidatePath(`/days/${dayId}`);
  return { ok: true, message: `Day marked ${status}.` };
}

/** Form action: set status CLOSED. */
export async function closePlayingDayAction(formData: FormData): Promise<void> {
  const dayId = String(formData.get("dayId") ?? "");
  if (!dayId) return;
  await setPlayingDayStatus(dayId, PlayingDayStatus.CLOSED);
}

/** Form action: set status CANCELLED. */
export async function cancelPlayingDayAction(formData: FormData): Promise<void> {
  const dayId = String(formData.get("dayId") ?? "");
  if (!dayId) return;
  await setPlayingDayStatus(dayId, PlayingDayStatus.CANCELLED);
}

/**
 * Delete a tee sheet and its slots. Clears booking places first (slot FK is Restrict).
 * Bookings that only lived on this sheet are removed.
 */
export async function deletePlayingDay(dayId: string): Promise<ActionResult> {
  const session = await requireAdmin();
  const day = await prisma.playingDay.findUnique({
    where: { id: dayId },
    include: { slots: { select: { id: true } } },
  });
  if (!day) return { ok: false, error: "Tee sheet not found." };

  const slotIds = day.slots.map((s) => s.id);
  const placesBefore =
    slotIds.length > 0
      ? await prisma.bookingPlace.findMany({
          where: { slotId: { in: slotIds } },
          select: { bookingId: true, playerName: true },
        })
      : [];
  const playerNames = placesBefore.map((p) => p.playerName);

  const { preserveCompetitionHistoryForPlayingDay } = await import(
    "@/lib/entry-fee-day"
  );
  await preserveCompetitionHistoryForPlayingDay(dayId);

  await prisma.$transaction(async (tx) => {
    if (slotIds.length > 0) {
      const bookingIds = [...new Set(placesBefore.map((p) => p.bookingId))];
      await tx.bookingPlace.deleteMany({
        where: { slotId: { in: slotIds } },
      });
      if (bookingIds.length > 0) {
        await tx.booking.deleteMany({ where: { id: { in: bookingIds } } });
      }
    }
    await tx.playingDay.delete({ where: { id: dayId } });
  });

  await writeAudit({
    actorId: session.user.id,
    action: "playing_day.delete",
    entityType: "PlayingDay",
    entityId: dayId,
    metadata: { dayId, title: day.title, playerNames },
  });

  revalidatePath("/admin");
  revalidatePath("/days");
  return { ok: true, message: "Tee sheet deleted." };
}

export async function deletePlayingDayAction(formData: FormData): Promise<void> {
  const dayId = String(formData.get("dayId") ?? "");
  if (!dayId) return;
  const result = await deletePlayingDay(dayId);
  if (!result.ok) return;
  redirect("/admin");
}

export async function decideGuest(
  userId: string,
  decision: "APPROVE" | "REJECT",
): Promise<ActionResult> {
  const session = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== Role.GUEST) {
    return { ok: false, error: "Guest not found." };
  }
  if (!user.emailVerifiedAt && decision === "APPROVE") {
    return { ok: false, error: "Guest must verify email before approval." };
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      status:
        decision === "APPROVE"
          ? AccountStatus.ACTIVE
          : AccountStatus.REJECTED,
    },
  });

  await writeAudit({
    actorId: session.user.id,
    action: decision === "APPROVE" ? "guest.approve" : "guest.reject",
    entityType: "User",
    entityId: userId,
  });

  revalidatePath("/admin/guests");
  return {
    ok: true,
    message: decision === "APPROVE" ? "Guest approved." : "Guest rejected.",
  };
}

export async function adminAddPlayers(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const slotId = String(formData.get("slotId") ?? "");
  const ownerId = String(formData.get("ownerId") ?? session.user.id);
  const names = [
    String(formData.get("player1") ?? ""),
    String(formData.get("player2") ?? ""),
    String(formData.get("player3") ?? ""),
    String(formData.get("player4") ?? ""),
  ].filter((n) => n.trim());

  try {
    await createBooking({
      ownerId,
      slotId,
      playerNames: names,
      actorId: session.user.id,
      actorRole: session.user.role,
      bypassWindow: true,
    });
    revalidatePath("/admin", "layout");
    revalidatePath("/days", "layout");
    return { ok: true, message: "Players added." };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof BookingError ? e.message : "Could not add players.",
    };
  }
}

export async function adminCancelBooking(bookingId: string): Promise<ActionResult> {
  const session = await requireAdmin();
  try {
    await cancelBooking({
      bookingId,
      actorId: session.user.id,
      asAdmin: true,
    });
    revalidatePath("/admin");
    return { ok: true, message: "Booking removed." };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof BookingError ? e.message : "Could not cancel.",
    };
  }
}

export async function updatePlayingDayTimes(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireAdmin();
  const dayId = String(formData.get("dayId") ?? "");
  const confirm = String(formData.get("confirmResolve") ?? "") === "yes";
  const firstTeeTime = String(formData.get("firstTeeTime") ?? "");
  const lastTeeTime = String(formData.get("lastTeeTime") ?? "");
  const intervalMinutes = Number(formData.get("intervalMinutes") || 10);

  const day = await prisma.playingDay.findUnique({
    where: { id: dayId },
    include: {
      slots: {
        include: {
          places: { where: { booking: { cancelledAt: null } } },
        },
      },
    },
  });
  if (!day) return { ok: false, error: "Day not found." };

  const hasBookings = day.slots.some((s) => s.places.length > 0);
  if (hasBookings && !confirm) {
    return {
      ok: false,
      error:
        "This day has bookings. Cancel or move them first, then resubmit with confirmResolve=yes after resolving.",
    };
  }

  let times: string[];
  try {
    times = generateSlotTimes(firstTeeTime, lastTeeTime, intervalMinutes);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Invalid times.",
    };
  }

  const settings = await getClubSettings();

  const clearedPlayerNames =
    hasBookings && confirm
      ? day.slots.flatMap((s) => s.places.map((p) => p.playerName))
      : [];

  await prisma.$transaction(async (tx) => {
    if (hasBookings && confirm) {
      // Remove active places/bookings so slots can be regenerated.
      const bookingIds = [
        ...new Set(
          day.slots.flatMap((s) => s.places.map((p) => p.bookingId)),
        ),
      ];
      await tx.bookingPlace.deleteMany({
        where: { bookingId: { in: bookingIds } },
      });
      await tx.booking.updateMany({
        where: { id: { in: bookingIds } },
        data: { cancelledAt: new Date() },
      });
    }
    await tx.teeSlot.deleteMany({ where: { dayId } });
    await tx.playingDay.update({
      where: { id: dayId },
      data: {
        firstTeeTime,
        lastTeeTime,
        intervalMinutes,
        slots: {
          create: times.map((t) => ({
            startsAt: combineDateAndTimeUtc(day.date, t, settings.timezone),
            capacity: 4,
            teeNumber: day.format === "SHOTGUN" ? 1 : 1,
          })),
        },
      },
    });
  });

  await writeAudit({
    actorId: session.user.id,
    action: "playing_day.regenerate_slots",
    entityType: "PlayingDay",
    entityId: dayId,
    metadata: {
      dayId,
      clearedBookings: hasBookings && confirm,
      playerNames: clearedPlayerNames,
    },
  });

  revalidatePath("/admin", "layout");
  revalidatePath(`/admin/days/${dayId}`);
  revalidatePath("/days", "layout");
  return { ok: true, message: "Tee sheet regenerated." };
}
