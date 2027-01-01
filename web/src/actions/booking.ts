"use server";

import { revalidatePath } from "next/cache";
import { auth, canBookSession } from "@/lib/auth";
import {
  BookingError,
  adminClearPlace,
  bookEmptyPlace,
  cancelBooking,
  clearBookingPlace,
  updateBookingPlaceName,
} from "@/lib/booking";
import { prisma } from "@/lib/prisma";
import {
  buildBookingThanksEmailText,
  buildDaySheetSummary,
} from "@/lib/sheet-summary";
import {
  formatNotifyDetails,
  notifyHadHardFailure,
  notifyHadRealDelivery,
  sendBookingConfirmation,
  type EmailAttachment,
} from "@/lib/notify";
import { buildTeeSheetJpegModel } from "@/lib/teesheet-jpeg";
import { renderTeeSheetJpegBuffer } from "@/lib/teesheet-jpeg-server";
import { writeAudit } from "@/lib/audit";
import type { ActionResult } from "./auth";
import {
  bookerPaymentLabel,
  parsePayCover,
  parsePayMethod,
  sheetFeeNote,
  sheetShowsBookerPayment,
} from "@/lib/booker-payment";
import { decimalToNumber } from "@/lib/playing-day-settings";
import { payableAmountCentsForBooking } from "@/lib/booking-payable-amount";

async function tryTeeSheetJpegAttachment(
  dayId: string,
): Promise<EmailAttachment | null> {
  try {
    const model = await buildTeeSheetJpegModel(dayId);
    if (!model) return null;
    const jpeg = await renderTeeSheetJpegBuffer(model);
    return {
      filename: jpeg.filename,
      content: jpeg.content,
      contentType: jpeg.contentType,
    };
  } catch (e) {
    console.error(`[notify] tee-sheet JPEG render failed for day=${dayId}:`, e);
    return null;
  }
}

async function notifyPlayerSheet(
  userId: string,
  dayId: string,
  auditAction: string,
) {
  // Pass forUserId so the message highlights their fourball with all names.
  const summary = await buildDaySheetSummary(dayId, { forUserId: userId });
  if (!summary) {
    return { ok: false as const, error: "Tee sheet not found." };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, whatsapp: true, phone: true, name: true },
  });
  if (!user) {
    return { ok: false as const, error: "Player profile not found." };
  }

  const whatsapp = user.whatsapp || user.phone;
  const jpegAttachment = await tryTeeSheetJpegAttachment(dayId);
  const emailText = buildBookingThanksEmailText({
    playerName: user.name,
    bookedTimeLabel: summary.whatsappTemplate?.param1 ?? null,
    sheetText: summary.text,
    jpegAttached: Boolean(jpegAttachment),
  });
  console.info(
    `[notify] notifyPlayerSheet user=${userId} day=${dayId} email=${user.email} whatsapp=${whatsapp ?? "(none)"} jpeg=${jpegAttachment ? jpegAttachment.filename : "(none)"}`,
  );
  const results = await sendBookingConfirmation({
    email: user.email,
    whatsapp,
    subject: summary.subject,
    // WhatsApp free-form keeps existing full sheet text; email gets thanks + JPEG.
    text: summary.text,
    emailText,
    // Meta {{1}} date+time, {{2}} fourball — unchanged.
    templateBody: summary.whatsappTemplate,
    emailAttachments: jpegAttachment ? [jpegAttachment] : undefined,
  });

  await writeAudit({
    actorId: userId,
    action: auditAction,
    entityType: "PlayingDay",
    entityId: dayId,
    metadata: {
      email: user.email,
      whatsapp: whatsapp ?? null,
      jpegAttached: Boolean(jpegAttachment),
      jpegFilename: jpegAttachment?.filename ?? null,
      channels: results.map((r) => ({
        channel: r.channel,
        mode: r.mode,
        detail: r.detail.slice(0, 240),
      })),
    },
  });

  const detail = formatNotifyDetails(results);
  const real = notifyHadRealDelivery(results);
  const hardFail = notifyHadHardFailure(results);
  // Console-only (providers unset) is ok for local; hard failures must surface.
  if (hardFail && !real) {
    return { ok: false as const, error: `Could not send sheet. ${detail}` };
  }
  if (hardFail && real) {
    return {
      ok: true as const,
      detail: `Partial send. ${detail}`,
      results,
      partial: true as const,
    };
  }
  return { ok: true as const, detail, results, partial: false as const };
}

/** Book a single empty player cell (Player 1–4). Any name allowed. */
export async function bookPlayerCell(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<
  ActionResult & {
    reference?: string;
    amountCents?: number | null;
    notifyOk?: boolean;
    notifyDetail?: string;
  }
> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in to book." };
  if (session.user.status === "DISABLED") {
    return { ok: false, error: "Your account is banned." };
  }
  if (!canBookSession(session.user)) {
    return {
      ok: false,
      error: "Complete My Details before booking. View-only until then.",
    };
  }

  const slotId = String(formData.get("slotId") ?? "");
  const position = Number(formData.get("position") ?? 0);
  const playerName = String(formData.get("playerName") ?? "").trim();

  if (!slotId) return { ok: false, error: "Missing tee time." };
  if (!playerName) return { ok: false, error: "Enter a player name." };

  try {
    const slot = await prisma.teeSlot.findUnique({
      where: { id: slotId },
      select: {
        dayId: true,
        day: {
          select: {
            paymentRequired: true,
            sponsor: true,
            entryFee: true,
          },
        },
      },
    });
    if (!slot) return { ok: false, error: "Tee time not found." };

    const paymentOn = sheetShowsBookerPayment(slot.day.paymentRequired);
    const payCover = parsePayCover(String(formData.get("payCover") ?? ""));
    const payMethod = parsePayMethod(String(formData.get("payMethod") ?? ""));
    if (paymentOn && (!payCover || !payMethod)) {
      return {
        ok: false,
        error: "Choose who you are paying for, and whether you will pay at the club or via SnapScan.",
      };
    }
    const payFeeNote = paymentOn
      ? sheetFeeNote(slot.day.sponsor, Math.round(decimalToNumber(slot.day.entryFee)))
      : null;

    const booking = await bookEmptyPlace({
      ownerId: session.user.id,
      slotId,
      position,
      playerName,
      actorId: session.user.id,
      actorRole: session.user.role,
      asAdmin: session.user.role === "ADMIN",
      payCover: paymentOn ? payCover : null,
      payMethod: paymentOn ? payMethod : null,
      payFeeNote: paymentOn ? payFeeNote : null,
      feeCategoryCode: String(formData.get("feeCategory") ?? "").trim() || null,
    });

    // Always await email + WhatsApp on book (My Details contacts).
    const notify = await notifyPlayerSheet(
      session.user.id,
      slot.dayId,
      "booking.confirm_notify",
    );

    // Do NOT revalidate /days layout here — it remounts the cell and hides the
    // notify status message. Bookings list can refresh; sheet uses Finished/Refresh.
    revalidatePath("/bookings");

    const notifyMsg = notify.ok
      ? ` Notify: ${notify.detail}`
      : ` Notify FAILED: ${notify.error}`;
    const paymentLabel = bookerPaymentLabel({
      payCover: booking.payCover,
      payMethod: booking.payMethod,
      payFeeNote: booking.payFeeNote,
    });
    const paymentMsg = paymentLabel ? ` ${paymentLabel}.` : "";

    let amountCents: number | null = null;
    if (parsePayMethod(booking.payMethod) === "snapscan") {
      try {
        amountCents = await payableAmountCentsForBooking(booking.id);
      } catch (e) {
        console.error("[booking] SnapScan amount lookup failed (booking kept):", e);
      }
    }

    return {
      ok: true,
      message: `Place booked.${paymentMsg}${notifyMsg} Use “Finished — email / WhatsApp me this sheet” to resend, then Refresh sheet.`,
      reference: booking.reference,
      amountCents,
      notifyOk: notify.ok,
      notifyDetail: notify.ok ? notify.detail : notify.error,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof BookingError ? e.message : "Could not complete booking.",
    };
  }
}

/**
 * Resend full day tee sheet to the player's email + WhatsApp (My Details).
 * Also runs automatically on each successful bookPlayerCell.
 */
export async function finishBookingNotify(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };

  const dayId = String(formData.get("dayId") ?? "").trim();
  if (!dayId) return { ok: false, error: "Missing tee sheet." };

  const notify = await notifyPlayerSheet(
    session.user.id,
    dayId,
    "booking.sheet_notify",
  );
  if (!notify.ok) {
    return { ok: false, error: notify.error };
  }
  return {
    ok: true,
    message: `Finished — sheet sent. ${notify.detail}`,
  };
}

/** Kept for older forms — redirects to single-cell rules via createBooking wrapper. */
export async function bookTeeTime(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult & { reference?: string }> {
  // Prefer explicit position if present.
  if (formData.get("position")) {
    return bookPlayerCell(_prev, formData);
  }
  return {
    ok: false,
    error: "Click an empty Player cell on the sheet to book that space.",
  };
}

export async function cancelMyBooking(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) return { ok: false, error: "Missing booking." };

  try {
    await cancelBooking({
      bookingId,
      actorId: session.user.id,
      asAdmin: session.user.role === "ADMIN",
    });
    revalidatePath("/bookings");
    revalidatePath("/days");
    revalidatePath("/admin");
    return { ok: true, message: "Booking cancelled." };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof BookingError ? e.message : "Could not cancel.",
    };
  }
}

/** Clear a player cell — admin any, member own bookings or only their own name. */
export async function clearPlayerCell(placeId: string): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };
  const asAdmin = session.user.role === "ADMIN";
  try {
    if (asAdmin) {
      await adminClearPlace({ placeId, actorId: session.user.id });
    } else {
      await clearBookingPlace({
        placeId,
        actorId: session.user.id,
        asAdmin: false,
      });
    }
    revalidatePath("/admin", "layout");
    revalidatePath("/days", "layout");
    revalidatePath("/bookings");
    return { ok: true, message: "Player cell cleared." };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof BookingError ? e.message : "Could not clear.",
    };
  }
}

/** @deprecated Prefer clearPlayerCell — kept for older admin UI call sites. */
export async function adminClearPlayerCell(
  placeId: string,
): Promise<ActionResult> {
  return clearPlayerCell(placeId);
}

/** Rename a player cell — admin any, member only own bookings. */
export async function updatePlayerCell(
  placeId: string,
  playerName: string,
  visitorFromOtherClub?: boolean,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in required." };
  try {
    await updateBookingPlaceName({
      placeId,
      playerName,
      actorId: session.user.id,
      asAdmin: session.user.role === "ADMIN",
    });
    if (
      typeof visitorFromOtherClub === "boolean" &&
      session.user.role === "ADMIN"
    ) {
      const { matchPlayerHandicap } = await import("@/lib/handicap-place");
      const match = await matchPlayerHandicap(playerName);
      await prisma.bookingPlace.update({
        where: { id: placeId },
        data: {
          visitorFromOtherClub: match.canFlagVisitor
            ? visitorFromOtherClub
            : false,
        },
      });
    }
    revalidatePath("/admin", "layout");
    revalidatePath("/days", "layout");
    revalidatePath("/bookings");
    return { ok: true, message: "Player name updated." };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof BookingError ? e.message : "Could not update name.",
    };
  }
}
