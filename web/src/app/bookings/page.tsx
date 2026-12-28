import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatClubDate, formatClubTime } from "@/lib/slots";
import { ShareWhatsAppButton } from "@/components/ShareWhatsAppButton";
import { bookingShareMessage } from "@/lib/public-url";
import { getClubSettings } from "@/lib/club";
import {
  bookerPaymentLabel,
  parsePayMethod,
  snapscanAmountCents,
  snapscanPayUrl,
} from "@/lib/booker-payment";
import { payableAmountCentsForBooking } from "@/lib/booking-payable-amount";

export default async function MyBookingsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.provisional || session.user.id === "provisional-viewer") {
    redirect("/account/details");
  }

  const settings = await getClubSettings();
  const bookings = await prisma.booking.findMany({
    where: { ownerId: session.user.id, cancelledAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      places: {
        include: { slot: { include: { day: true } } },
        orderBy: { position: "asc" },
      },
    },
  });

  return (
    <div className="card-stack">
      <h1 className="font-display text-3xl text-emerald-950">My bookings</h1>
      <p className="text-sm text-emerald-950/70">
        You may book up to 8 players on a day. Open the sheet to change or
        delete names you booked until 17:00 the day before that tee sheet.
        You can also correct your own name in a block, or remove only your
        own name if somebody else booked you. After that, contact
        the club office / admin.
      </p>
      {bookings.length === 0 ? (
        <p className="text-emerald-950/70">No active bookings.</p>
      ) : (
        <ul className="grid gap-3">
          {await Promise.all(bookings.map(async (b) => {
            const payableAmountCents =
              !b.paidAt && parsePayMethod(b.payMethod) === "snapscan"
                ? await payableAmountCentsForBooking(b.id)
                : null;
            const snapscanAmount = snapscanAmountCents({
              payableAmountCents,
              feeNote: b.payFeeNote,
            });
            const snapscanHref = snapscanPayUrl({
              reference: b.reference,
              amountCents: snapscanAmount,
            });
            const slot = b.places[0]?.slot;
            const dateLabel = slot
              ? formatClubDate(slot.day.date, settings.timezone)
              : "—";
            const timeLabel = slot
              ? formatClubTime(slot.startsAt, settings.timezone)
              : "—";
            const teeLabel = slot ? `Tee ${slot.teeNumber}` : undefined;
            const players = b.places
              .map((p) => `P${p.position}: ${p.playerName}`)
              .join(" · ");
            const shareText = bookingShareMessage({
              dateLabel,
              timeLabel,
              teeLabel,
              players,
            });
            const paymentLabel = bookerPaymentLabel({
              payCover: b.payCover,
              payMethod: b.payMethod,
              payFeeNote: b.payFeeNote,
            });
            return (
              <li
                key={b.id}
                className={`rounded-xl border p-4 ${
                  b.paidAt
                    ? "border-emerald-700/30 bg-emerald-200"
                    : "border-emerald-900/10 bg-white/80"
                }`}
              >
                <p className="font-semibold text-emerald-950">
                  {slot?.day.title ?? "Tee time"}
                </p>
                <p className="text-sm text-emerald-950/70">
                  {dateLabel}
                  {slot ? `, ${timeLabel}` : ""}
                  {teeLabel ? ` · ${teeLabel}` : ""}
                </p>
                <p className="mt-1 text-xs text-emerald-900/50">
                  Ref {b.reference}
                </p>
                <p className="mt-2 text-sm">{players}</p>
                {paymentLabel ? (
                  <p className="mt-1 text-xs text-emerald-950/70">{paymentLabel}</p>
                ) : null}
                {b.paidAt ? (
                  <p className="mt-1 text-xs font-semibold text-emerald-950">Paid</p>
                ) : parsePayMethod(b.payMethod) === "snapscan" ? (
                  <p className="mt-1 text-xs text-emerald-950/70">
                    Pay via SnapScan:{" "}
                    <a
                      href={snapscanHref}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      {snapscanHref}
                    </a>
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {slot ? (
                    <Link
                      href={`/days/${slot.dayId}`}
                      className="btn btn-secondary tap-target"
                    >
                      Open sheet
                    </Link>
                  ) : null}
                  <ShareWhatsAppButton
                    text={shareText}
                    label="Share booking on WhatsApp"
                    className="btn tap-target"
                  />
                </div>
              </li>
            );
          }))}
        </ul>
      )}
      <Link href="/days" className="btn tap-target w-full sm:w-auto">
        Browse tee sheets
      </Link>
    </div>
  );
}
