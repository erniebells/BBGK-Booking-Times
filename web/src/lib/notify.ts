/**
 * Email (SMTP) + WhatsApp delivery for booking confirmations / Finished sheet.
 * When providers are unset: log to console and return mode "console".
 *
 * Meta Cloud: free-form text only works inside a 24h user-care window.
 * Outside that window Meta rejects plain text — set WHATSAPP_TEMPLATE_NAME
 * (+ WHATSAPP_TEMPLATE_LANG) to send an approved template instead.
 */

import nodemailer from "nodemailer";
import { e164Digits } from "./phone";

export type NotifyResult = {
  channel: "email" | "whatsapp";
  mode: "console" | "sent" | "skipped" | "error";
  detail: string;
};

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function isSmtpConfigured(): boolean {
  return Boolean(env("SMTP_HOST"));
}

export function isWhatsAppConfigured(): boolean {
  const hasMeta =
    Boolean(env("WHATSAPP_TOKEN")) &&
    Boolean(env("WHATSAPP_PHONE_ID") || env("WHATSAPP_PHONE_NUMBER_ID"));
  const hasTwilio =
    Boolean(env("TWILIO_SID")) &&
    Boolean(env("TWILIO_TOKEN")) &&
    Boolean(env("TWILIO_WHATSAPP_FROM"));
  return hasMeta || hasTwilio;
}

/** Normalize SA / international numbers to E.164 digits (no +, no whatsapp:). */
export function normalizeWhatsAppDigits(raw: string): string {
  let s = raw.trim();
  if (s.toLowerCase().startsWith("whatsapp:")) {
    s = s.slice("whatsapp:".length).trim();
  }
  let digits = e164Digits(s);
  // Legacy profiles stored as local 0XXXXXXXXX → 27XXXXXXXXX
  if (digits.length === 10 && digits.startsWith("0")) {
    digits = `27${digits.slice(1)}`;
  }
  return digits;
}

function truncateParam(text: string, max = 900): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

/**
 * Extra UI/log hint for common Meta Graph failures (no secrets).
 * Wraps around the raw Graph body — does not replace it.
 */
export function metaWhatsAppErrorHint(graphBody: string): string {
  // OAuthException code 200 + "API access blocked" / subcode 5258005:
  // Meta-side app/account block — not a bad template name.
  if (
    /API access blocked/i.test(graphBody) ||
    /5258005/.test(graphBody) ||
    /"code"\s*:\s*200\b/.test(graphBody)
  ) {
    return (
      " Meta blocked API access (OAuth code 200 / often subcode 5258005) — " +
      "not a template-name mismatch. Check Business/identity verification, " +
      "app Live vs Dev, System User token + WABA/phone asset access, " +
      "and payment method. Regenerating the token alone often does not clear this."
    );
  }
  if (/131047|130472|(#?\s*131047)|outside.*24|session/i.test(graphBody)) {
    return (
      " Free-form text only works within Meta's 24h window — " +
      "set WHATSAPP_TEMPLATE_NAME (+ WHATSAPP_TEMPLATE_LANG) for business-initiated messages."
    );
  }
  return "";
}

export type EmailAttachment = {
  filename: string;
  content: Buffer | string;
  contentType?: string;
};

export async function sendSmtpEmail(params: {
  to: string;
  subject: string;
  text: string;
  /** Optional SMTP attachments (e.g. tee-sheet JPEG). */
  attachments?: EmailAttachment[];
}): Promise<NotifyResult> {
  const to = params.to.trim();
  if (!to) {
    return {
      channel: "email",
      mode: "skipped",
      detail: "No email address on the player profile.",
    };
  }

  const attachmentCount = params.attachments?.length ?? 0;
  const host = env("SMTP_HOST");
  if (!host) {
    console.info(
      `[notify:email] SMTP_HOST unset — console only. To: ${to}\nSubject: ${params.subject}\nAttachments: ${attachmentCount}\n\n${params.text}`,
    );
    return {
      channel: "email",
      mode: "console",
      detail: `Email logged to console (SMTP_HOST unset) for ${to}. Set SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/FROM_EMAIL in web/.env and rebuild.`,
    };
  }

  const port = Number(env("SMTP_PORT") || "587");
  const user = env("SMTP_USER");
  const pass = env("SMTP_PASS");
  const from = env("FROM_EMAIL");
  if (!from) {
    console.error(
      `[notify:email] FROM_EMAIL unset while SMTP_HOST=${host} — refusing send`,
    );
    return {
      channel: "email",
      mode: "error",
      detail:
        "FROM_EMAIL is required when SMTP_HOST is set. Add FROM_EMAIL to web/.env and rebuild.",
    };
  }
  if (!user || !pass) {
    console.error(
      `[notify:email] SMTP_USER/SMTP_PASS missing while SMTP_HOST=${host}`,
    );
    return {
      channel: "email",
      mode: "error",
      detail:
        "SMTP_USER and SMTP_PASS are required when SMTP_HOST is set. Check web/.env and rebuild.",
    };
  }

  console.info(
    `[notify:email] Sending via SMTP host=${host} port=${port} from=${from} user=${user} to=${to} attachments=${attachmentCount}`,
  );

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: { user, pass },
    });
    const info = await transporter.sendMail({
      from,
      to,
      subject: params.subject,
      text: params.text,
      attachments: params.attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      })),
    });
    console.info(
      `[notify:email] Sent to ${to} messageId=${info.messageId ?? "(none)"} response=${info.response ?? ""} attachments=${attachmentCount}`,
    );
    return {
      channel: "email",
      mode: "sent",
      detail:
        attachmentCount > 0
          ? `Email sent to ${to} with ${attachmentCount} attachment(s).`
          : `Email sent to ${to}.`,
    };
  } catch (e) {
    const err = e as {
      message?: string;
      response?: string;
      responseCode?: number;
      code?: string;
      command?: string;
    };
    const msg = [
      err.message ?? "SMTP send failed",
      err.code ? `code=${err.code}` : "",
      err.responseCode != null ? `responseCode=${err.responseCode}` : "",
      err.command ? `command=${err.command}` : "",
      err.response ? `response=${err.response}` : "",
    ]
      .filter(Boolean)
      .join(" | ");
    console.error(`[notify:email] Failed for ${to}:`, msg, e);
    return {
      channel: "email",
      mode: "error",
      detail: `Email failed for ${to}: ${msg}`,
    };
  }
}

/** @deprecated alias — use sendSmtpEmail */
export const sendEmailNotify = sendSmtpEmail;

export type WhatsAppTemplateBody = {
  /** {{1}} playing date + tee-off time */
  param1: string;
  /** {{2}} fourball names (Open for empty seats) */
  param2: string;
};

/**
 * Stated on the player's booking-confirm WhatsApp. Matches the 17:00
 * Africa/Johannesburg cutoff on the calendar day before the tee-sheet date.
 */
export const BOOKING_WHATSAPP_CHANGE_RULE =
  "You can change or delete the names you booked until 5 PM the day before the play.";

/** Append the change-rule sentence once (WhatsApp confirm / Finished resend). */
export function withBookingWhatsAppChangeRule(text: string): string {
  const trimmed = text.trimEnd();
  if (!trimmed) return BOOKING_WHATSAPP_CHANGE_RULE;
  if (trimmed.includes(BOOKING_WHATSAPP_CHANGE_RULE)) return trimmed;
  return `${trimmed}\n\n${BOOKING_WHATSAPP_CHANGE_RULE}`;
}

async function sendMetaWhatsAppTemplate(
  toDigits: string,
  templateBody: WhatsAppTemplateBody,
): Promise<NotifyResult> {
  const token = env("WHATSAPP_TOKEN");
  const phoneId = env("WHATSAPP_PHONE_ID") || env("WHATSAPP_PHONE_NUMBER_ID");
  const templateName = env("WHATSAPP_TEMPLATE_NAME");
  const templateLang = env("WHATSAPP_TEMPLATE_LANG") || "en";
  if (!token || !phoneId || !templateName) {
    return {
      channel: "whatsapp",
      mode: "skipped",
      detail: "Meta template env not set (WHATSAPP_TEMPLATE_NAME).",
    };
  }

  // Default 2 params: {{1}} date+time, {{2}} fourball — not subject+full sheet.
  const paramCount = Number(env("WHATSAPP_TEMPLATE_BODY_PARAMS") || "2");
  const p1 = truncateParam(templateBody.param1, 200);
  const p2 = truncateParam(templateBody.param2, 900);
  const bodyParams =
    paramCount <= 1
      ? [{ type: "text", text: truncateParam(`${p1}: ${p2}`, 900) }]
      : [
          { type: "text", text: p1 },
          { type: "text", text: p2 },
        ];

  const url = `https://graph.facebook.com/v21.0/${phoneId}/messages`;
  const payload = {
    messaging_product: "whatsapp",
    to: toDigits,
    type: "template",
    template: {
      name: templateName,
      language: { code: templateLang },
      components: [
        {
          type: "body",
          parameters: bodyParams,
        },
      ],
    },
  };
  console.info(
    `[notify:whatsapp:meta] TEMPLATE name=${templateName} lang=${templateLang} to=${toDigits} params=${bodyParams.length} {{1}}=${JSON.stringify(p1)} {{2}}=${JSON.stringify(p2.slice(0, 120))}`,
  );
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const body = await res.text();
  if (!res.ok) {
    console.error(`[notify:whatsapp:meta] template ${res.status} ${body}`);
    const short = body.length > 220 ? `${body.slice(0, 220)}…` : body;
    const hint = metaWhatsAppErrorHint(body);
    return {
      channel: "whatsapp",
      mode: "error",
      detail: `Meta WhatsApp template failed (${res.status}) for +${toDigits}: ${short}.${hint}`,
    };
  }
  console.info(
    `[notify:whatsapp:meta] template OK to=+${toDigits} ${body.slice(0, 120)}`,
  );
  return {
    channel: "whatsapp",
    mode: "sent",
    detail: `WhatsApp template "${templateName}" sent via Meta to +${toDigits}.`,
  };
}

async function sendMetaWhatsAppText(
  toDigits: string,
  text: string,
): Promise<NotifyResult> {
  const token = env("WHATSAPP_TOKEN");
  const phoneId = env("WHATSAPP_PHONE_ID") || env("WHATSAPP_PHONE_NUMBER_ID");
  if (!token || !phoneId) {
    return {
      channel: "whatsapp",
      mode: "skipped",
      detail: "Meta WhatsApp env not set.",
    };
  }

  const url = `https://graph.facebook.com/v21.0/${phoneId}/messages`;
  console.info(
    `[notify:whatsapp:meta] TEXT phone_id=${phoneId} to=${toDigits} chars=${text.length}`,
  );
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: toDigits,
      type: "text",
      text: { preview_url: false, body: text.slice(0, 4096) },
    }),
  });
  const body = await res.text();
  if (!res.ok) {
    console.error(`[notify:whatsapp:meta] text ${res.status} ${body}`);
    const short = body.length > 220 ? `${body.slice(0, 220)}…` : body;
    // Keep prior 24h hint; also surface Meta account/API blocks (5258005).
    const hint = metaWhatsAppErrorHint(body);
    return {
      channel: "whatsapp",
      mode: "error",
      detail: `Meta WhatsApp text failed (${res.status}) for +${toDigits}: ${short}.${hint}`,
    };
  }
  console.info(`[notify:whatsapp:meta] text OK to=+${toDigits}`);
  return {
    channel: "whatsapp",
    mode: "sent",
    detail: `WhatsApp text sent via Meta to +${toDigits}.`,
  };
}

async function sendMetaWhatsApp(
  toDigits: string,
  freeFormText: string,
  templateBody?: WhatsAppTemplateBody | null,
): Promise<NotifyResult> {
  const templateName = env("WHATSAPP_TEMPLATE_NAME");
  // Prefer template when configured (works outside 24h window).
  if (templateName && templateBody?.param1 && templateBody?.param2) {
    const templated = await sendMetaWhatsAppTemplate(toDigits, templateBody);
    if (templated.mode === "sent") return templated;
    // Fall through to text only if explicitly allowed.
    if (env("WHATSAPP_FALLBACK_TEXT").toLowerCase() !== "true") {
      return templated;
    }
    console.warn(
      `[notify:whatsapp:meta] template failed; WHATSAPP_FALLBACK_TEXT=true — trying free-form text`,
    );
  } else if (templateName && !templateBody?.param1) {
    console.warn(
      `[notify:whatsapp:meta] WHATSAPP_TEMPLATE_NAME set but no {{1}}/{{2}} params built — skipping template`,
    );
  }
  const textResult = await sendMetaWhatsAppText(toDigits, freeFormText);
  if (
    textResult.mode === "error" &&
    !templateName &&
    /24h|131047|template/i.test(textResult.detail)
  ) {
    return {
      ...textResult,
      detail: `${textResult.detail} Configure WHATSAPP_TEMPLATE_NAME in web/.env.`,
    };
  }
  return textResult;
}

async function sendTwilioWhatsApp(
  toDigits: string,
  text: string,
): Promise<NotifyResult> {
  const sid = env("TWILIO_SID");
  const token = env("TWILIO_TOKEN");
  let from = env("TWILIO_WHATSAPP_FROM");
  if (!sid || !token || !from) {
    return {
      channel: "whatsapp",
      mode: "skipped",
      detail: "Twilio WhatsApp env not set.",
    };
  }
  if (!from.startsWith("whatsapp:")) {
    from = `whatsapp:${from.startsWith("+") ? from : `+${from}`}`;
  }
  const to = `whatsapp:+${toDigits}`;
  const url = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`;
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const form = new URLSearchParams({
    From: from,
    To: to,
    Body: text.slice(0, 1600),
  });
  console.info(`[notify:whatsapp:twilio] to=${to} from=${from}`);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  const body = await res.text();
  if (!res.ok) {
    console.error(`[notify:whatsapp:twilio] ${res.status} ${body}`);
    const short = body.length > 220 ? `${body.slice(0, 220)}…` : body;
    return {
      channel: "whatsapp",
      mode: "error",
      detail: `Twilio WhatsApp failed (${res.status}) for +${toDigits}: ${short}`,
    };
  }
  return {
    channel: "whatsapp",
    mode: "sent",
    detail: `WhatsApp sent via Twilio to +${toDigits}.`,
  };
}

export async function sendWhatsAppNotify(params: {
  to: string;
  subject?: string;
  /** Free-form / Twilio body (short confirm or full sheet). */
  text: string;
  /** Meta template {{1}}/{{2}} — preferred when WHATSAPP_TEMPLATE_NAME is set. */
  templateBody?: WhatsAppTemplateBody | null;
}): Promise<NotifyResult> {
  const raw = params.to.trim();
  if (!raw) {
    return {
      channel: "whatsapp",
      mode: "skipped",
      detail: "No WhatsApp number on the player profile (My Details).",
    };
  }

  const digits = normalizeWhatsAppDigits(raw);
  if (digits.length < 10 || digits.startsWith("0")) {
    console.error(`[notify:whatsapp] Invalid number raw=${JSON.stringify(raw)} digits=${digits}`);
    return {
      channel: "whatsapp",
      mode: "error",
      detail: `Invalid WhatsApp number "${raw}" (normalized=${digits || "empty"}). Use +27… in My Details.`,
    };
  }

  const subject = params.subject ?? "Tee sheet";
  const freeForm =
    params.templateBody?.param1 && params.templateBody?.param2
      ? `${subject}\n\n${params.templateBody.param1}\n${params.templateBody.param2}`
      : params.text;

  if (!isWhatsAppConfigured()) {
    console.info(
      `[notify:whatsapp] Provider unset — console only. To: +${digits}\n\n${freeForm}`,
    );
    return {
      channel: "whatsapp",
      mode: "console",
      detail: `WhatsApp logged to console (provider unset) for +${digits}. Set WHATSAPP_TOKEN + WHATSAPP_PHONE_ID (and WHATSAPP_TEMPLATE_NAME for outside-24h).`,
    };
  }

  const hasMeta =
    Boolean(env("WHATSAPP_TOKEN")) &&
    Boolean(env("WHATSAPP_PHONE_ID") || env("WHATSAPP_PHONE_NUMBER_ID"));
  const hasTwilio =
    Boolean(env("TWILIO_SID")) &&
    Boolean(env("TWILIO_TOKEN")) &&
    Boolean(env("TWILIO_WHATSAPP_FROM"));

  if (hasMeta) {
    const meta = await sendMetaWhatsApp(
      digits,
      freeForm,
      params.templateBody,
    );
    if (meta.mode === "sent" || !hasTwilio) return meta;
    console.warn(
      `[notify:whatsapp] Meta failed; trying Twilio. ${meta.detail}`,
    );
  }
  return sendTwilioWhatsApp(digits, freeForm);
}

export async function notifyEmailAndWhatsApp(params: {
  email?: string | null;
  whatsapp?: string | null;
  subject: string;
  /** Free-form / WhatsApp fallback body (also email default). */
  text: string;
  /** Email-only body override (thanks + time + JPEG note). */
  emailText?: string;
  templateBody?: WhatsAppTemplateBody | null;
  /** Email-only attachments (WhatsApp Meta stays text/template). */
  emailAttachments?: EmailAttachment[];
}): Promise<NotifyResult[]> {
  const results: NotifyResult[] = [];
  results.push(
    await sendSmtpEmail({
      to: params.email ?? "",
      subject: params.subject,
      text: params.emailText ?? params.text,
      attachments: params.emailAttachments,
    }),
  );
  results.push(
    await sendWhatsAppNotify({
      to: params.whatsapp ?? "",
      subject: params.subject,
      text: params.text,
      templateBody: params.templateBody,
    }),
  );
  return results;
}

/**
 * Booking confirmation / Finished sheet notify entry point.
 * Email: thanks + booked time + full tee sheet (+ optional JPEG).
 * WhatsApp template: {{1}} date+time, {{2}} fourball plus the 5 PM prior-day rule.
 */
export async function sendBookingConfirmation(params: {
  email?: string | null;
  whatsapp?: string | null;
  subject: string;
  text: string;
  emailText?: string;
  templateBody?: WhatsAppTemplateBody | null;
  emailAttachments?: EmailAttachment[];
}): Promise<NotifyResult[]> {
  // Live Meta sends use the approved template ({{1}}/{{2}}), not free-form sheet
  // text. Put the rule in {{2}} so the booker sees it on the confirm WhatsApp.
  const templateBody = params.templateBody
    ? {
        ...params.templateBody,
        param2: withBookingWhatsAppChangeRule(params.templateBody.param2),
      }
    : params.templateBody;
  const text = withBookingWhatsAppChangeRule(params.text);
  console.info(
    `[notify] sendBookingConfirmation email=${params.email ?? "(none)"} whatsapp=${params.whatsapp ?? "(none)"} smtp=${isSmtpConfigured()} wa=${isWhatsAppConfigured()} template=${env("WHATSAPP_TEMPLATE_NAME") || "(none)"} {{1}}=${params.templateBody?.param1 ?? "(none)"} attachments=${params.emailAttachments?.length ?? 0}`,
  );
  return notifyEmailAndWhatsApp({
    ...params,
    text,
    templateBody,
  });
}

/** Format notify results for UI messages. */
export function formatNotifyDetails(results: NotifyResult[]): string {
  return results.map((r) => `[${r.channel}:${r.mode}] ${r.detail}`).join(" ");
}

/**
 * True when at least one configured channel actually sent.
 * Console-only does not count as real delivery when SMTP/WA env are set for the other channel.
 */
export function notifyHadRealDelivery(results: NotifyResult[]): boolean {
  return results.some((r) => r.mode === "sent");
}

export function notifyHadHardFailure(results: NotifyResult[]): boolean {
  return results.some((r) => r.mode === "error");
}

/** Destination for admin “every booking” WhatsApp alerts (E.164 or digits). */
export function getWhatsAppNotifyTo(): string {
  return env("WHATSAPP_NOTIFY_TO");
}

export type AdminBookingAlertParams = {
  /** e.g. "Sat 6 Dec 2025" */
  dateLabel: string;
  /** e.g. "07:30" */
  timeLabel: string;
  teeNumber: number;
  shotgun: boolean;
  /** Name just written into the cell. */
  playerName: string;
  /** Full fourball roster after the book (empty seats as Open). */
  slotNames: string[];
  /** Login / owner who booked, when known. */
  bookerName?: string | null;
};

/**
 * Build free-form + Meta template body for Ernest’s booking alert.
 * Pure — no I/O. Used by notifyAdminBookingAlert and unit tests.
 */
export function buildAdminBookingAlertMessage(
  params: AdminBookingAlertParams,
): { text: string; templateBody: WhatsAppTemplateBody; subject: string } {
  const when = params.shotgun
    ? `${params.dateLabel}, ${params.timeLabel} Tee ${params.teeNumber}`
    : `${params.dateLabel}, ${params.timeLabel}`;
  const roster = params.slotNames
    .map((n, i) => `P${i + 1}: ${n}`)
    .join(" · ");
  const booker = params.bookerName?.trim() || "";
  const lines = [
    "BBGK booking",
    when,
    `Booked: ${params.playerName.trim()}`,
    `Fourball: ${roster}`,
  ];
  if (booker) lines.push(`Booker: ${booker}`);
  const text = lines.join("\n");
  const templateBody: WhatsAppTemplateBody = {
    param1: when,
    param2: booker
      ? `${roster} · Booker: ${booker} · Just booked: ${params.playerName.trim()}`
      : `${roster} · Just booked: ${params.playerName.trim()}`,
  };
  return { text, templateBody, subject: "BBGK booking" };
}

/**
 * Best-effort WhatsApp to WHATSAPP_NOTIFY_TO after a successful book.
 * Reuses Meta/Twilio sendWhatsAppNotify. Never throws — booking must succeed
 * even when Meta is blocked (e.g. 5258005) or env is unset.
 */
export async function notifyAdminBookingAlert(
  params: AdminBookingAlertParams,
): Promise<NotifyResult> {
  try {
    const to = getWhatsAppNotifyTo();
    if (!to) {
      console.info(
        "[notify:admin-booking] WHATSAPP_NOTIFY_TO unset — skip admin booking alert",
      );
      return {
        channel: "whatsapp",
        mode: "skipped",
        detail:
          "WHATSAPP_NOTIFY_TO unset — no admin booking WhatsApp. Set it in web/.env (e.g. +27824699241).",
      };
    }

    const { text, templateBody, subject } =
      buildAdminBookingAlertMessage(params);
    console.info(
      `[notify:admin-booking] Sending booking alert to=${to} when=${templateBody.param1} booked=${params.playerName}`,
    );
    const result = await sendWhatsAppNotify({
      to,
      subject,
      text,
      templateBody,
    });
    console.info(
      `[notify:admin-booking] result mode=${result.mode} ${result.detail.slice(0, 240)}`,
    );
    return result;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[notify:admin-booking] unexpected failure: ${msg}`, e);
    return {
      channel: "whatsapp",
      mode: "error",
      detail: `Admin booking WhatsApp failed (booking still saved): ${msg}`,
    };
  }
}
