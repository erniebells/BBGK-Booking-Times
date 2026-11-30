import Link from "next/link";
import { CopyableLink } from "@/components/CopyableLink";
import { ShareQr } from "@/components/ShareQr";
import { ShareWhatsAppButton } from "@/components/ShareWhatsAppButton";
import {
  PUBLIC_BOOKINGS_URL,
  memberInviteMessage,
} from "@/lib/public-url";

export const metadata = {
  title: "Share — BBGK Bookings",
  description: "Share the Boggomsbaai tee booking link",
};

export default function SharePage() {
  const url = PUBLIC_BOOKINGS_URL;
  const message = memberInviteMessage(url);

  return (
    <div className="mx-auto max-w-md card-stack">
      <h1 className="font-display text-3xl text-emerald-950">Share bookings</h1>
      <p className="text-sm text-emerald-950/75">
        Scan the QR or send the link so members can open BBGK Bookings on their
        phone.
      </p>

      <ShareQr url={url} />
      <CopyableLink url={url} />

      <ShareWhatsAppButton
        text={message}
        label="Share via WhatsApp"
        className="btn tap-target w-full"
      />

      <p className="rounded-lg border border-emerald-900/10 bg-white/80 p-3 text-sm text-emerald-950/80 whitespace-pre-wrap">
        {message}
      </p>

      <Link href="/" className="text-sm text-emerald-800 underline">
        Home
      </Link>
    </div>
  );
}
