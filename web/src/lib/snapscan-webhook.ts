import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "./prisma";
import {
  parsePayCover,
  parseSnapscanWebhookPayload,
  snapscanPaymentCompleted,
  type SnapscanPaymentPayload,
} from "./booker-payment";

export function snapscanWebhookAuthKey(): string {
  return (process.env.SNAPSCAN_WEBHOOK_AUTH_KEY ?? "").trim();
}

export function verifySnapscanWebhookSignature(
  rawBody: string,
  authorization: string | null,
  key: string,
): boolean {
  if (!key) return true;
  const expected = `SnapScan signature=${createHmac("sha256", key)
    .update(rawBody)
    .digest("hex")}`;
  const got = (authorization ?? "").trim();
  const a = Buffer.from(expected);
  const b = Buffer.from(got);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function readSnapscanWebhookPayload(
  request: Request,
): Promise<{ rawBody: string; payload: SnapscanPaymentPayload | null }> {
  const rawBody = await request.text();
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return { rawBody, payload: parseSnapscanWebhookPayload(rawBody) };
  }
  const params = new URLSearchParams(rawBody);
  const payloadRaw = params.get("payload");
  if (payloadRaw) {
    return { rawBody, payload: parseSnapscanWebhookPayload(payloadRaw) };
  }
  return { rawBody, payload: parseSnapscanWebhookPayload(rawBody) };
}

export function snapscanApiKey(): string {
  return (process.env.SNAPSCAN_API_KEY ?? "").trim();
}

async function confirmSnapscanPaymentWithApi(
  payload: SnapscanPaymentPayload,
): Promise<SnapscanPaymentPayload | null> {
  const key = snapscanApiKey();
  if (!key || payload.id == null || payload.id === "") return payload;
  const auth = Buffer.from(`${key}:`).toString("base64");
  const res = await fetch(
    `https://pos.snapscan.io/merchant/api/v1/payments/${encodeURIComponent(String(payload.id))}`,
    { headers: { Authorization: `Basic ${auth}` } },
  );
  if (!res.ok) return null;
  const confirmed = (await res.json()) as SnapscanPaymentPayload;
  if (
    confirmed.merchantReference &&
    payload.merchantReference &&
    confirmed.merchantReference !== payload.merchantReference
  ) {
    return null;
  }
  return { ...payload, ...confirmed };
}

export async function markSnapscanPaymentPaid(
  payload: SnapscanPaymentPayload,
): Promise<{ matched: boolean; bookingIds: string[] }> {
  const confirmed = await confirmSnapscanPaymentWithApi(payload);
  if (!confirmed || !snapscanPaymentCompleted(confirmed)) {
    return { matched: false, bookingIds: [] };
  }
  payload = confirmed;
  const merchantReference = (payload.merchantReference ?? "").trim();
  if (!merchantReference) return { matched: false, bookingIds: [] };

  const booking = await prisma.booking.findUnique({
    where: { reference: merchantReference },
    include: {
      places: {
        take: 1,
        include: { slot: { select: { dayId: true } } },
      },
    },
  });
  if (!booking || booking.cancelledAt) {
    return { matched: false, bookingIds: [] };
  }

  const paidAt = new Date();
  const cover = parsePayCover(booking.payCover);
  const dayId = booking.places[0]?.slot.dayId;
  const ids =
    cover === "party" && dayId
      ? (
          await prisma.booking.findMany({
            where: {
              ownerId: booking.ownerId,
              cancelledAt: null,
              payCover: "party",
              places: { some: { slot: { dayId } } },
            },
            select: { id: true },
          })
        ).map((row) => row.id)
      : [booking.id];

  await prisma.booking.updateMany({
    where: { id: { in: ids } },
    data: { paidAt },
  });
  return { matched: true, bookingIds: ids };
}
