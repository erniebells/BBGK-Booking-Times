import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";
import {
  readSnapscanWebhookPayload,
  verifySnapscanWebhookSignature,
} from "./snapscan-webhook";

describe("SnapScan webhook request", () => {
  it("reads the documented form payload", async () => {
    const payment = {
      id: 42,
      status: "completed",
      merchantReference: "TB-ABC123",
      totalAmount: 0,
      transactionType: "payment",
    };
    const rawBody = new URLSearchParams({
      payload: JSON.stringify(payment),
    }).toString();
    const request = new Request("http://localhost:3025/api/snapscan/webhook", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: rawBody,
    });
    const parsed = await readSnapscanWebhookPayload(request);
    expect(parsed.payload?.merchantReference).toBe("TB-ABC123");
    expect(parsed.payload?.status).toBe("completed");
  });

  it("accepts a matching SnapScan signature and rejects a wrong one", () => {
    const rawBody = "payload=%7B%22status%22%3A%22completed%22%7D";
    const key = "local-test-key";
    const signature = `SnapScan signature=${createHmac("sha256", key)
      .update(rawBody)
      .digest("hex")}`;
    expect(verifySnapscanWebhookSignature(rawBody, signature, key)).toBe(true);
    expect(
      verifySnapscanWebhookSignature(rawBody, "SnapScan signature=deadbeef", key),
    ).toBe(false);
    expect(verifySnapscanWebhookSignature(rawBody, null, "")).toBe(true);
  });
});
