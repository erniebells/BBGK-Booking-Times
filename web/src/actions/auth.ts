"use server";

import { hash } from "bcryptjs";
import { AuthError } from "next-auth";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { auth, signIn, signOut } from "@/lib/auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { writeAudit } from "@/lib/audit";
import { hashSaId, isValidSaId, saIdLastFour } from "@/lib/sa-id";
import { parseInternationalMobile } from "@/lib/phone";
import { AccountStatus, Role } from "@prisma/client";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getInitialMemberPassword } from "@/lib/passwords";
import { normalizePlayerNameKey } from "@/lib/player-name";
import { normalizeHomeClub } from "@/lib/home-club";

export type ActionResult =
  | { ok: true; message?: string }
  | {
      ok: false;
      error: string;
      /** Per-field messages so the form can highlight the bad inputs. */
      fieldErrors?: Record<string, string>;
      /** Submitted values to restore after a failed round-trip. */
      values?: Record<string, string>;
    };

/** Guest registration removed — players use shared password + profile. */
export async function registerGuest(): Promise<ActionResult> {
  return {
    ok: false,
    error: "Guest registration is closed. Sign in with the club password, then complete My Details.",
  };
}

function safeInternalPath(raw: string): string {
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("://")) {
    return "/";
  }
  return raw;
}

function isCredentialsFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if (error instanceof AuthError) return true;
  const type = "type" in error ? String((error as { type?: unknown }).type ?? "") : "";
  return type === "CredentialsSignin" || type === "CallbackRouteError";
}

function isFailedSignInResult(result: unknown): boolean {
  if (typeof result === "string") {
    try {
      return new URL(result, "http://local.invalid").searchParams.has("error");
    } catch {
      return /[?&]error=/.test(result);
    }
  }
  if (result && typeof result === "object" && "error" in result) {
    return Boolean((result as { error?: unknown }).error);
  }
  return false;
}

export async function loginAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim();
  const password = String(formData.get("password") ?? "");
  const rememberMe = String(formData.get("rememberMe") ?? "") === "on";
  const requestedRedirect = safeInternalPath(
    String(formData.get("callbackUrl") ?? formData.get("redirectTo") ?? ""),
  );

  const rl = await consumeRateLimit(
    `login:${email || password.slice(0, 8) || "unknown"}`,
    20,
    15 * 60 * 1000,
  );
  if (!rl.ok) {
    return { ok: false, error: `Too many attempts. Try again in ${rl.retryAfterSec}s.` };
  }

  // Resolve destination WITHOUT calling auth() in this same request —
  // the new session cookie is often not visible to auth() until the next request.
  const { authenticateCredentials } = await import("@/lib/authenticate");
  const identified = await authenticateCredentials(email, password);
  if (!identified) {
    return {
      ok: false,
      error:
        "Invalid email or password. First visit: club password only (leave email blank). After My Details: your email + last 4 of your SA ID.",
    };
  }

  try {
    const result = await signIn("credentials", {
      email,
      password,
      rememberMe: rememberMe ? "1" : "",
      redirect: false,
      redirectTo:
        identified.role === "ADMIN"
          ? "/admin"
          : identified.provisional || !identified.profileComplete
            ? "/account/details"
            : requestedRedirect || "/days",
    });
    if (isFailedSignInResult(result)) {
      return {
        ok: false,
        error:
          "Sign-in failed after password check. If you use http://localhost, ensure AUTH_URL=http://localhost:3025 (not https) so the session cookie is not Secure-only.",
      };
    }
  } catch (e) {
    if (isCredentialsFailure(e)) {
      return {
        ok: false,
        error:
          "Sign-in failed. Check ADMIN_PASSWORD / INITIAL_MEMBER_PASSWORD in web/.env and restart the app.",
      };
    }
    throw e;
  }

  if (identified.role === "ADMIN") {
    redirect(
      requestedRedirect && requestedRedirect.startsWith("/admin")
        ? requestedRedirect
        : "/admin",
    );
  }
  if (identified.provisional || !identified.profileComplete) {
    redirect("/account/details");
  }
  redirect(requestedRedirect || "/days");
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}

const profileSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email("Enter a valid email address (e.g. name@example.com)."),
  whatsapp: z.string().min(8).max(20),
  idNumber: z.string().min(13).max(13),
  /** Optional; blank OK. Trimmed when present — no format rules. */
  hnaMembershipNumber: z.string().optional(),
  /** Optional visitor home club; blank / none OK. */
  homeClub: z.string().optional(),
  /** Checkbox: player indicated they have no home club. */
  noHomeClub: z.boolean().optional(),
});

/** Trim optional HNA number; empty / whitespace → null (not compulsory). */
function normalizeHnaMembershipNumber(raw: string | undefined | null): string | null {
  const trimmed = (raw ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Complete My Details after shared-password login.
 * Sets password to last 4 of SA ID; stores only ID hash + last four for display.
 */
export async function completeProfileAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Sign in first." };

  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    whatsapp: formData.get("whatsapp"),
    idNumber: formData.get("idNumber"),
    hnaMembershipNumber: formData.get("hnaMembershipNumber") || undefined,
    homeClub: formData.get("homeClub") || undefined,
    noHomeClub: String(formData.get("noHomeClub") ?? "") === "on",
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message;
    return {
      ok: false,
      error:
        first ||
        "Enter playing name, a valid email, international mobile (+27…), and a 13-digit SA ID.",
    };
  }

  const hnaMembershipNumber = normalizeHnaMembershipNumber(
    parsed.data.hnaMembershipNumber,
  );
  const homeClub = normalizeHomeClub(
    parsed.data.homeClub,
    parsed.data.noHomeClub,
  );

  const email = parsed.data.email.toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      error: "Enter a valid email address (name@domain), in the correct order.",
    };
  }

  const mobile = parseInternationalMobile(parsed.data.whatsapp);
  if (!mobile.ok) {
    return { ok: false, error: mobile.error };
  }

  const idNumber = parsed.data.idNumber.trim();
  if (!/^\d{13}$/.test(idNumber)) {
    return { ok: false, error: "SA ID must be exactly 13 digits." };
  }
  if (!isValidSaId(idNumber)) {
    return {
      ok: false,
      error: "SA ID checksum is invalid. Check the 13 digits and try again.",
    };
  }
  const lastFour = saIdLastFour(idNumber);
  const idNumberHash = hashSaId(idNumber);
  const passwordHash = await hash(lastFour, 12);
  const whatsappE164 = mobile.e164;

  const rl = await consumeRateLimit(`profile:${email}`, 10, 15 * 60 * 1000);
  if (!rl.ok) {
    return { ok: false, error: `Too many attempts. Try again in ${rl.retryAfterSec}s.` };
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role === Role.ADMIN) {
    return { ok: false, error: "That email belongs to an administrator." };
  }
  if (existing && existing.status === AccountStatus.DISABLED) {
    return {
      ok: false,
      error: "This account is banned and cannot register or complete My Details.",
    };
  }
  if (
    existing &&
    !session.user.provisional &&
    existing.id !== session.user.id
  ) {
    return { ok: false, error: "An account with that email already exists." };
  }

  // Banned playing name cannot be re-used to register a new profile.
  const playingName = parsed.data.name.trim();
  const bannedSameName = await prisma.user.findMany({
    where: { status: AccountStatus.DISABLED, role: { not: Role.ADMIN } },
    select: { id: true, name: true },
  });
  const nameKey = normalizePlayerNameKey(playingName);
  if (
    bannedSameName.some(
      (u) =>
        u.id !== session.user.id &&
        normalizePlayerNameKey(u.name) === nameKey,
    )
  ) {
    return {
      ok: false,
      error: "That playing name is banned and cannot register.",
    };
  }

  let userId: string;
  if (session.user.provisional || session.user.id === "provisional-viewer") {
    if (existing) {
      // Re-activating after admin reset, or reclaiming email after shared login.
      const user = await prisma.user.update({
        where: { id: existing.id },
        data: {
          name: parsed.data.name.trim(),
          whatsapp: whatsappE164,
          phone: whatsappE164,
          passwordHash,
          idNumberHash,
          idLastFour: lastFour,
          hnaMembershipNumber,
          homeClub,
          profileComplete: true,
          role: Role.MEMBER,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });
      userId = user.id;
    } else {
      const user = await prisma.user.create({
        data: {
          email,
          name: parsed.data.name.trim(),
          whatsapp: whatsappE164,
          phone: whatsappE164,
          passwordHash,
          idNumberHash,
          idLastFour: lastFour,
          hnaMembershipNumber,
          homeClub,
          profileComplete: true,
          role: Role.MEMBER,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });
      userId = user.id;
    }
  } else {
    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        email,
        name: parsed.data.name.trim(),
        whatsapp: whatsappE164,
        phone: whatsappE164,
        passwordHash,
        idNumberHash,
        idLastFour: lastFour,
        hnaMembershipNumber,
        homeClub,
        profileComplete: true,
        status: AccountStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    userId = user.id;
  }

  await writeAudit({
    actorId: userId,
    action: "player.profile_complete",
    entityType: "User",
    entityId: userId,
    metadata: { idLastFour: lastFour },
  });

  // Re-sign in as the real user with last-4 password.
  await signIn("credentials", {
    email,
    password: lastFour,
    redirect: false,
  });

  revalidatePath("/");
  redirect("/days");
}

/** Admin: reset player so they must use shared password and complete profile again. */
export async function adminResetPlayerProfile(userId: string): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return { ok: false, error: "Admin only." };
  }
  // Same normalizer as club-password login (strip BOM/quotes) — raw trim alone
  // hashed a different secret than authenticateCredentials when .env used quotes.
  const initial = getInitialMemberPassword();
  if (!initial) {
    return { ok: false, error: "INITIAL_MEMBER_PASSWORD is not set." };
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role === "ADMIN") {
    return { ok: false, error: "Player not found." };
  }
  const passwordHash = await hash(initial, 12);
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      profileComplete: false,
      idNumberHash: null,
      idLastFour: null,
    },
  });
  await writeAudit({
    actorId: session.user.id,
    action: "player.profile_reset",
    entityType: "User",
    entityId: userId,
  });
  revalidatePath("/admin/accounts");
  return {
    ok: true,
    message: "Player reset — they must sign in with the club password and complete My Details.",
  };
}

/**
 * ActionForm entrypoint for /admin/accounts.
 * Uses a hidden `userId` field instead of an inline `"use server"` closure —
 * closed-over ids break after Docker rebuilds without a stable
 * NEXT_SERVER_ACTIONS_ENCRYPTION_KEY, and the old page ignored ActionResult so
 * env/auth failures looked like a dead button.
 */
export async function adminResetPlayerProfileAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const userId = String(formData.get("userId") ?? "").trim();
  if (!userId) {
    return { ok: false, error: "Missing player id." };
  }
  return adminResetPlayerProfile(userId);
}

const adminProfileSchema = z.object({
  userId: z.string().min(1),
  name: z.string().min(2).max(80),
  email: z.string().email("Enter a valid email address (e.g. name@example.com)."),
  whatsapp: z.string().min(8).max(20),
  /** Empty = keep existing ID hash / last-4 password. */
  idNumber: z.string().optional(),
  /** Optional; blank clears. Trimmed when present — no format rules. */
  hnaMembershipNumber: z.string().optional(),
  /** Optional visitor home club; blank / none clears. */
  homeClub: z.string().optional(),
  noHomeClub: z.boolean().optional(),
});

/**
 * Admin: edit the same My Details fields (name, email, WhatsApp, optional SA ID).
 * Providing a new 13-digit SA ID updates the ID hash and sets password to last 4.
 */
export async function adminUpdatePlayerProfileAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return { ok: false, error: "Admin only." };
  }

  const parsed = adminProfileSchema.safeParse({
    userId: formData.get("userId"),
    name: formData.get("name"),
    email: formData.get("email"),
    whatsapp: formData.get("whatsapp"),
    idNumber: formData.get("idNumber") || undefined,
    hnaMembershipNumber: formData.get("hnaMembershipNumber") ?? undefined,
    homeClub: formData.get("homeClub") ?? undefined,
    noHomeClub: String(formData.get("noHomeClub") ?? "") === "on",
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message;
    return {
      ok: false,
      error:
        first ||
        "Enter playing name, a valid email, and international mobile (+27…). SA ID is optional.",
    };
  }

  const hnaMembershipNumber = normalizeHnaMembershipNumber(
    parsed.data.hnaMembershipNumber,
  );
  const homeClub = normalizeHomeClub(
    parsed.data.homeClub,
    parsed.data.noHomeClub,
  );

  const userId = parsed.data.userId.trim();
  const email = parsed.data.email.toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      ok: false,
      error: "Enter a valid email address (name@domain), in the correct order.",
    };
  }

  const mobile = parseInternationalMobile(parsed.data.whatsapp);
  if (!mobile.ok) {
    return { ok: false, error: mobile.error };
  }
  const whatsappE164 = mobile.e164;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role === "ADMIN") {
    return { ok: false, error: "Player not found." };
  }

  const emailOwner = await prisma.user.findUnique({ where: { email } });
  if (emailOwner && emailOwner.id !== userId) {
    if (emailOwner.role === Role.ADMIN) {
      return { ok: false, error: "That email belongs to an administrator." };
    }
    return { ok: false, error: "An account with that email already exists." };
  }

  const idRaw = (parsed.data.idNumber ?? "").trim();
  const data: {
    name: string;
    email: string;
    whatsapp: string;
    phone: string;
    hnaMembershipNumber: string | null;
    homeClub: string | null;
    passwordHash?: string;
    idNumberHash?: string;
    idLastFour?: string;
    profileComplete?: boolean;
    emailVerifiedAt?: Date;
  } = {
    name: parsed.data.name.trim(),
    email,
    whatsapp: whatsappE164,
    phone: whatsappE164,
    hnaMembershipNumber,
    homeClub,
  };

  let idLastFourForAudit: string | undefined;
  if (idRaw) {
    if (!/^\d{13}$/.test(idRaw)) {
      return { ok: false, error: "SA ID must be exactly 13 digits." };
    }
    if (!isValidSaId(idRaw)) {
      return {
        ok: false,
        error: "SA ID checksum is invalid. Check the 13 digits and try again.",
      };
    }
    const lastFour = saIdLastFour(idRaw);
    data.passwordHash = await hash(lastFour, 12);
    data.idNumberHash = hashSaId(idRaw);
    data.idLastFour = lastFour;
    data.profileComplete = true;
    // Ban/Unban owns status — do not reactivate a banned player via Save.
    data.emailVerifiedAt = user.emailVerifiedAt ?? new Date();
    idLastFourForAudit = lastFour;
  }

  await prisma.user.update({
    where: { id: userId },
    data,
  });

  await writeAudit({
    actorId: session.user.id,
    action: "player.profile_admin_update",
    entityType: "User",
    entityId: userId,
    metadata: {
      email,
      whatsapp: whatsappE164,
      ...(idLastFourForAudit ? { idLastFour: idLastFourForAudit } : {}),
    },
  });

  revalidatePath("/admin/accounts");
  return {
    ok: true,
    message: idLastFourForAudit
      ? "Player updated — password is now the last 4 of the new SA ID."
      : "Player details saved.",
  };
}

/** Admin: ban player — cannot sign in, register, or be placed on a tee sheet. */
export async function adminBanPlayer(
  userId: string,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return { ok: false, error: "Admin only." };
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role === "ADMIN") {
    return { ok: false, error: "Player not found." };
  }
  if (user.status === AccountStatus.DISABLED) {
    return { ok: true, message: "Player is already banned." };
  }
  await prisma.user.update({
    where: { id: userId },
    data: { status: AccountStatus.DISABLED },
  });
  await writeAudit({
    actorId: session.user.id,
    action: "player.ban",
    entityType: "User",
    entityId: userId,
    metadata: { name: user.name, email: user.email },
  });
  revalidatePath("/admin/accounts");
  return {
    ok: true,
    message:
      "Player banned — cannot sign in, register, or be booked on the tee sheet.",
  };
}

export async function adminBanPlayerAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const userId = String(formData.get("userId") ?? "").trim();
  if (!userId) return { ok: false, error: "Missing player id." };
  return adminBanPlayer(userId);
}

/** Admin: unban player — restores ACTIVE so they can sign in / book again. */
export async function adminUnbanPlayer(
  userId: string,
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return { ok: false, error: "Admin only." };
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role === "ADMIN") {
    return { ok: false, error: "Player not found." };
  }
  if (user.status !== AccountStatus.DISABLED) {
    return { ok: true, message: "Player is not banned." };
  }
  await prisma.user.update({
    where: { id: userId },
    data: { status: AccountStatus.ACTIVE },
  });
  await writeAudit({
    actorId: session.user.id,
    action: "player.unban",
    entityType: "User",
    entityId: userId,
    metadata: { name: user.name, email: user.email },
  });
  revalidatePath("/admin/accounts");
  return {
    ok: true,
    message: "Player unbanned — they can sign in and book again.",
  };
}

export async function adminUnbanPlayerAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const userId = String(formData.get("userId") ?? "").trim();
  if (!userId) return { ok: false, error: "Missing player id." };
  return adminUnbanPlayer(userId);
}
