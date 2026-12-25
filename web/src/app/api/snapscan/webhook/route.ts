import { NextResponse } from "next/server";
import {
  markSnapscanPaymentPaid,
  readSnapscanWebhookPayload,
  snapscanWebhookAuthKey,
  verifySnapscanWebhookSignature,
} from "@/lib/snapscan-webhook";

export async function POST(request: Request) {
  const { rawBody, payload } = await readSnapscanWebhookPayload(request);
  const key = snapscanWebhookAuthKey();
  if (
    key &&
    !verifySnapscanWebhookSignature(
      rawBody,
      request.headers.get("authorization"),
      key,
    )
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!payload) {
    return NextResponse.json({ error: "Missing payload" }, { status: 400 });
  }
  if (payload.type) {
    return new NextResponse(null, { status: 200 });
  }
  await markSnapscanPaymentPaid(payload);
  return new NextResponse(null, { status: 200 });
}
