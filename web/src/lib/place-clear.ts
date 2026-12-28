import { PlayingDayStatus } from "@prisma/client";
import { normalizePlayerNameKey } from "./player-name";

export type ClearActor = {
  id: string;
  name: string;
  bookingName?: string | null;
};

export type ClearMember = {
  id: string;
  name: string;
  bookingName?: string | null;
};

function exactFullNameKeys(
  ...values: Array<string | null | undefined>
): string[] {
  const keys = new Set<string>();
  for (const value of values) {
    const key = normalizePlayerNameKey(value ?? "");
    if (key) keys.add(key);
  }
  return [...keys];
}

function memberExactNameKeys(member: ClearMember): string[] {
  return exactFullNameKeys(member.name, member.bookingName);
}

/**
 * True when this booked place is the signed-in member.
 * Prefer `playerUserId`. When that is missing, allow only an unambiguous
 * normalized exact full-name match — never a partial or nickname match.
 */
export function placeBelongsToMember(params: {
  actor: ClearActor;
  placePlayerName: string;
  placePlayerUserId?: string | null;
  members: ClearMember[];
}): boolean {
  const { actor, placePlayerName, placePlayerUserId, members } = params;
  if (placePlayerUserId) {
    return placePlayerUserId === actor.id;
  }

  const placeKey = normalizePlayerNameKey(placePlayerName);
  if (!placeKey) return false;

  const actorKeys = memberExactNameKeys(actor);
  if (!actorKeys.includes(placeKey)) return false;

  const hits = members.filter((member) =>
    memberExactNameKeys(member).includes(placeKey),
  );
  const hitIds = new Set(hits.map((member) => member.id));
  if (hitIds.size === 0) return true;
  return hitIds.size === 1 && hitIds.has(actor.id);
}

/**
 * Member may clear a place they do not own only when it is their own name,
 * the sheet is still published, and the member change window is open.
 */
export function memberMayClearOwnPlace(params: {
  memberChangesOpen: boolean;
  dayStatus: PlayingDayStatus | string;
  actor: ClearActor;
  placePlayerName: string;
  placePlayerUserId?: string | null;
  members: ClearMember[];
}): boolean {
  if (!params.memberChangesOpen) return false;
  if (params.dayStatus !== PlayingDayStatus.PUBLISHED) return false;
  return placeBelongsToMember({
    actor: params.actor,
    placePlayerName: params.placePlayerName,
    placePlayerUserId: params.placePlayerUserId,
    members: params.members,
  });
}

/** Admin, booking owner, or the named member may clear this single place. */
export function memberMayClearPlace(params: {
  asAdmin: boolean;
  memberChangesOpen: boolean;
  dayStatus: PlayingDayStatus | string;
  actor: ClearActor;
  ownerId: string;
  placePlayerName: string;
  placePlayerUserId?: string | null;
  members: ClearMember[];
}): boolean {
  if (params.asAdmin) return true;
  if (!params.memberChangesOpen) return false;
  if (params.ownerId === params.actor.id) return true;
  return memberMayClearOwnPlace({
    memberChangesOpen: params.memberChangesOpen,
    dayStatus: params.dayStatus,
    actor: params.actor,
    placePlayerName: params.placePlayerName,
    placePlayerUserId: params.placePlayerUserId,
    members: params.members,
  });
}
