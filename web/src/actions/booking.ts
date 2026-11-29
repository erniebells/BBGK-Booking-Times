"use server";

import { revalidatePath } from "next/cache";
import { auth, canBookSession } from "@/lib/auth";
import {
  BookingError,
  adminClearPlace,
  bookEmptyPlace,
  cancelBooking,
} from "@/lib/booking";
import { prisma } from "@/lib/prisma";
import { buildDaySheetSummary } from "@/lib/sheet-summary";
import {
  formatNotifyDetails,
  sendBookingConfirmation,
} from "@/lib/notify";
import { writeAudit } from "@/lib/audit";
import type { ActionResult } from "./auth";

async function notifyPlayerSheet(
  userId: string,
  dayId: string,
  auditAction: string,
) {
  const summary = await buildDaySheetSummary(dayId);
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
  const results = await sendBookingConfirmation({
    email: user.email,
    whatsapp,
    subject: summary.subject,
    text: summary.text,
  });

  await writeAudit({
    actorId: userId,
    action: auditAction,
    entityType: "PlayingDay",
    entityId: dayId,
    metadata: {
      email: user.email,
      whatsapp: whatsapp ?? null,
      channels: results.map((r) => ({
        channel: r.channel,
        mode: r.mode,
      })),
    },
  });

  const detail = formatNotifyDetails(results);
  const failed = results.filter((r) => r.mode === "error");
  const delivered = results.filter((r) => r.mode === "sent" || r.mode === "console");
  if (delivered.length === 0 && failed.length > 0) {
    return { ok: false as const, error: `Could not send sheet. ${detail}` };
  }
  return { ok: true as const, detail, results };
}

/** Book a single empty player cell (Player 1–4). Any name allowed. */
export async function bookPlayerCell(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult & { reference?: string }> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in to book." };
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
      select: { dayId: true },
    });
    if (!slot) return { ok: false, error: "Tee time not found." };

    const booking = await bookEmptyPlace({
      ownerId: session.user.id,
      slotId,
      position,
      playerName,
      actorId: session.user.id,
      asAdmin: session.user.role === "ADMIN",
    });

    // Always attempt email + WhatsApp on book (My Details contacts).
    // Finished remains a resend — revalidate used to unmount Finished before click.
    const notify = await notifyPlayerSheet(
      session.user.id,
      slot.dayId,
      "booking.confirm_notify",
    );

    revalidatePath("/days", "layout");
    revalidatePath("/bookings");
    revalidatePath("/admin", "layout");

    const notifyMsg = notify.ok
      ? ` Sheet sent: ${notify.detail}`
      : ` Sheet notify: ${notify.error}`;

    return {
      ok: true,
      message: `Place booked.${notifyMsg} You can use Finished to resend.`,
      reference: booking.reference,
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

export async function adminClearPlayerCell(
  placeId: string,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return { ok: false, error: "Admin only." };
  }
  try {
    await adminClearPlace({ placeId, actorId: session.user.id });
    revalidatePath("/admin", "layout");
    revalidatePath("/days", "layout");
    return { ok: true, message: "Player cell cleared." };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof BookingError ? e.message : "Could not clear.",
    };
  }
}
