/** Club-admin WhatsApp alerts are for member actions, not admin-area actions. */
export function shouldSendClubAdminBookingWhatsApp(
  actorRole: string | null | undefined,
): boolean {
  return actorRole !== "ADMIN";
}
