import { normalizePlayerNameKey } from "./player-name";

export type RenameActor = {
  id: string;
  name: string;
  bookingName?: string | null;
};

export type RenameMember = {
  id: string;
  name: string;
  bookingName?: string | null;
};

function nameKeys(...values: Array<string | null | undefined>): string[] {
  const keys = new Set<string>();
  for (const value of values) {
    const key = normalizePlayerNameKey(value ?? "");
    if (key) keys.add(key);
  }
  return [...keys];
}

function nameTokens(value: string): string[] {
  return normalizePlayerNameKey(value)
    .replace(/[.]/g, " ")
    .split(" ")
    .filter(Boolean);
}

function memberNameKeys(member: RenameMember): string[] {
  return nameKeys(member.name, member.bookingName);
}

/** True when this signed-in player is the person named in the block. */
export function actorIsNamedPlayer(params: {
  actor: RenameActor;
  placePlayerName: string;
  placePlayerUserId?: string | null;
  members: RenameMember[];
}): boolean {
  const { actor, placePlayerName, placePlayerUserId, members } = params;
  if (placePlayerUserId && placePlayerUserId === actor.id) return true;

  const placeKey = normalizePlayerNameKey(placePlayerName);
  if (!placeKey) return false;

  const actorKeys = memberNameKeys(actor);
  if (actorKeys.includes(placeKey)) return true;

  const placeTokens = nameTokens(placePlayerName);
  if (placeTokens.length !== 1) return false;

  const token = placeTokens[0]!;
  const hits = members.filter((member) =>
    memberNameKeys(member).some((key) => nameTokens(key).includes(token)),
  );
  if (hits.length === 0) return false;
  if (!hits.some((member) => member.id === actor.id)) return false;

  const actorFullName = normalizePlayerNameKey(actor.name);
  return hits.every(
    (member) => normalizePlayerNameKey(member.name) === actorFullName,
  );
}

export function memberMayRenamePlace(params: {
  asAdmin: boolean;
  memberChangesOpen: boolean;
  actor: RenameActor;
  ownerId: string;
  placePlayerName: string;
  placePlayerUserId?: string | null;
  members: RenameMember[];
}): boolean {
  if (params.asAdmin) return true;
  if (!params.memberChangesOpen) return false;
  if (params.ownerId === params.actor.id) return true;
  return actorIsNamedPlayer({
    actor: params.actor,
    placePlayerName: params.placePlayerName,
    placePlayerUserId: params.placePlayerUserId,
    members: params.members,
  });
}
