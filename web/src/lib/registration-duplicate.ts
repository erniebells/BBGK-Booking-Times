import { prisma } from "./prisma";
import { normalizePlayerNameKey } from "./player-name";
import { presentPlayerName } from "./player-directory";

export const ALREADY_REGISTERED_WARNING =
  "You are already registered. Sign in with your existing account.";

export type RegistrationAccountMatch = {
  id: string;
  email: string;
  profileComplete: boolean;
};

export function registrationMatchIsBlocking(params: {
  match: RegistrationAccountMatch;
  submittedEmail: string;
  provisional: boolean;
  currentUserId: string | null;
}): boolean {
  if (params.currentUserId && params.match.id === params.currentUserId) {
    return false;
  }
  if (
    params.provisional &&
    !params.match.profileComplete &&
    params.match.email.toLowerCase() === params.submittedEmail.toLowerCase()
  ) {
    return false;
  }
  return true;
}

function samePhone(
  stored: string | null | undefined,
  submitted: string,
): boolean {
  if (!stored) return false;
  return stored.trim() === submitted.trim();
}

function sameHna(
  stored: string | null | undefined,
  submitted: string | null,
): boolean {
  if (!stored || !submitted) return false;
  return stored.trim().toLowerCase() === submitted.trim().toLowerCase();
}

export async function findBlockingRegistrationDuplicate(params: {
  email: string;
  whatsappE164: string;
  idNumberHash: string;
  hnaMembershipNumber: string | null;
  clubMemberName: string | null;
  provisional: boolean;
  currentUserId: string | null;
}): Promise<RegistrationAccountMatch | null> {
  const email = params.email.toLowerCase().trim();
  const users = await prisma.user.findMany({
    where: { role: { not: "ADMIN" } },
    select: {
      id: true,
      email: true,
      name: true,
      bookingName: true,
      whatsapp: true,
      phone: true,
      idNumberHash: true,
      hnaMembershipNumber: true,
      golfMembershipNumber: true,
      profileComplete: true,
    },
  });

  const listing = params.clubMemberName
    ? await prisma.regularPlayer.findMany({
        select: {
          displayName: true,
          bookingName: true,
          dotgolfName: true,
          membershipNumber: true,
          userId: true,
        },
      })
    : [];

  const clubKey = params.clubMemberName
    ? normalizePlayerNameKey(params.clubMemberName)
    : "";
  const listingHit = clubKey
    ? listing.find((row) =>
        [row.displayName, row.bookingName, row.dotgolfName]
          .filter(Boolean)
          .some((value) => {
            const raw = String(value);
            return (
              normalizePlayerNameKey(raw) === clubKey ||
              normalizePlayerNameKey(presentPlayerName(raw)) === clubKey
            );
          }),
      )
    : null;

  for (const user of users) {
    const emailHit = user.email.toLowerCase() === email;
    const phoneHit =
      samePhone(user.whatsapp, params.whatsappE164) ||
      samePhone(user.phone, params.whatsappE164);
    const idHit = Boolean(user.idNumberHash) && user.idNumberHash === params.idNumberHash;
    const hnaHit =
      sameHna(user.hnaMembershipNumber, params.hnaMembershipNumber) ||
      sameHna(user.golfMembershipNumber, params.hnaMembershipNumber) ||
      sameHna(listingHit?.membershipNumber, user.hnaMembershipNumber) ||
      sameHna(listingHit?.membershipNumber, user.golfMembershipNumber);
    const clubHit = Boolean(
      clubKey &&
        (normalizePlayerNameKey(user.name) === clubKey ||
          normalizePlayerNameKey(user.bookingName ?? "") === clubKey ||
          (listingHit?.userId && listingHit.userId === user.id)),
    );
    if (!(emailHit || phoneHit || idHit || hnaHit || clubHit)) continue;
    if (
      registrationMatchIsBlocking({
        match: user,
        submittedEmail: email,
        provisional: params.provisional,
        currentUserId: params.currentUserId,
      })
    ) {
      return user;
    }
  }
  return null;
}
