import { isBoggomsbaaiHomeClub } from "./club-members";

/** Accounts list heading: visitors stay visitors even when the stored role is MEMBER. */
export function accountHeadingRole(user: {
  role: string;
  nonHandicapped: boolean;
  homeClub: string | null;
}): string {
  if (user.role === "ADMIN") return user.role;
  if (user.role === "GUEST") return "VISITOR";
  if (user.nonHandicapped) return "VISITOR";
  if (user.homeClub && !isBoggomsbaaiHomeClub(user.homeClub)) return "VISITOR";
  return user.role;
}
