/** Canonical public booking site (share / QR / WhatsApp). */
export const PUBLIC_BOOKINGS_URL = "https://bookings.boggomsgolf.co.za";

export function shareWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function memberInviteMessage(url: string = PUBLIC_BOOKINGS_URL): string {
  return `Book your Boggomsbaai Golf Club tee time online:\n${url}`;
}

export function bookingShareMessage(params: {
  dateLabel: string;
  timeLabel: string;
  teeLabel?: string;
  players: string;
  url?: string;
}): string {
  const site = params.url ?? PUBLIC_BOOKINGS_URL;
  const tee = params.teeLabel ? ` · ${params.teeLabel}` : "";
  return `I'm booked at Boggomsbaai Golf Club.\n${params.dateLabel}, ${params.timeLabel}${tee}\n${params.players}\n${site}`;
}
