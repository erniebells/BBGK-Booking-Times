import { prisma } from "./prisma";

/** Canonical public club name — header, home, emails, seed, schema default. */
export const CLUB_DISPLAY_NAME = "Boggomsbaai Golf Club";

const LEGACY_CLUB_NAMES = new Set(["Demo Golf Club", "Demo Golf", ""]);

/** UI-safe name: never show legacy Demo branding. */
export function resolveClubDisplayName(clubName: string | null | undefined): string {
  const trimmed = (clubName ?? "").trim();
  if (!trimmed || LEGACY_CLUB_NAMES.has(trimmed)) return CLUB_DISPLAY_NAME;
  return trimmed;
}

/**
 * Club settings row. Migrates legacy "Demo Golf Club" → Boggomsbaai on read
 * so existing DBs fix header + home hero without waiting for a manual seed
 * (seed still upserts the same value; migrate also renames).
 */
export async function getClubSettings() {
  let settings = await prisma.clubSettings.findUnique({ where: { id: 1 } });
  if (!settings) {
    settings = await prisma.clubSettings.create({
      data: {
        id: 1,
        clubName: CLUB_DISPLAY_NAME,
        timezone: "Africa/Johannesburg",
        bookingWindowDays: 7,
        cancellationLeadHours: 24,
        prepaidMemberNames: "Jarno, Irma Dell, Olof, Heinie",
      },
    });
    return settings;
  }

  if (LEGACY_CLUB_NAMES.has(settings.clubName.trim())) {
    settings = await prisma.clubSettings.update({
      where: { id: 1 },
      data: { clubName: CLUB_DISPLAY_NAME },
    });
  }

  return settings;
}
