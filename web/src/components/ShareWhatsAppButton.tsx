"use client";

import { shareWhatsAppUrl } from "@/lib/public-url";

export function ShareWhatsAppButton({
  text,
  label = "Share via WhatsApp",
  className = "btn tap-target",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const href = shareWhatsAppUrl(text);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {label}
    </a>
  );
}
