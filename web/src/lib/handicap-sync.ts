import { prisma } from "./prisma";
import { parseHandicapIndexInput, toHandicapNumber } from "./handicap";
import { normalizePlayerNameKey } from "./player-name";
import { refreshAllBookedHandicaps } from "./handicap-place";

export const DOTGOLF_HANDICAP_LISTING_URL =
  "https://live.za.prod.dotgolf.co.za/TabRptHandicapListing.aspx";

export type DotGolfHandicapRow = {
  name: string;
  handicapIndex: number;
  membershipNumber: string | null;
};

function parseMembershipNumber(raw: string | undefined): string | null {
  const value = (raw ?? "").replace(/^=+"?|"$/g, "").replace(/^"|"$/g, "").trim();
  return /^\d{7,}$/.test(value) ? value : null;
}

export type HandicapSyncResult = {
  ok: boolean;
  source: "dotgolf" | "stored";
  matchedUsers: number;
  matchedRegulars: number;
  unmatched: number;
  bookingsRefreshed: number;
  message: string;
};

function decodeHtml(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseDotGolfCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (ch === "," && !quoted) {
      cells.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current);
  return cells.map((cell) => cell.replace(/^=+"?|"$/g, "").replace(/^"|"$/g, "").trim());
}

export function parseDotGolfHandicapCsv(csv: string): DotGolfHandicapRow[] {
  const rows: DotGolfHandicapRow[] = [];
  for (const line of csv.split(/\r?\n/)) {
    if (!line.trim() || /Membership Number/i.test(line)) continue;
    const cells = parseDotGolfCsvLine(line);
    const name = cells[1] ?? "";
    const hi = parseHandicapIndexInput((cells[2] ?? "").replace(/^=/, ""));
    if (!name || hi == null) continue;
    rows.push({
      name,
      handicapIndex: hi,
      membershipNumber: parseMembershipNumber(cells[0]),
    });
  }
  return rows;
}

export function parseDotGolfHandicapListing(html: string): DotGolfHandicapRow[] {
  if (/Membership Number/i.test(html) && /Handicap Index/i.test(html)) {
    return parseDotGolfHandicapCsv(html);
  }
  const rows: DotGolfHandicapRow[] = [];
  const rowRe = /<tr[\s\S]*?<\/tr>/gi;
  const cellRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRe.exec(html))) {
    const cells: string[] = [];
    let cellMatch: RegExpExecArray | null;
    const cellSrc = rowMatch[0];
    cellRe.lastIndex = 0;
    while ((cellMatch = cellRe.exec(cellSrc))) {
      cells.push(decodeHtml(cellMatch[1] ?? ""));
    }
    if (cells.length < 2) continue;
    const hiCell = [...cells]
      .reverse()
      .find((cell) => parseHandicapIndexInput(cell) != null);
    const nameCell = cells.find(
      (cell) =>
        /[A-Za-z]/.test(cell) &&
        parseHandicapIndexInput(cell) == null &&
        !/handicap|index|name|member/i.test(cell),
    );
    const hi = hiCell ? parseHandicapIndexInput(hiCell) : null;
    if (!nameCell || hi == null) continue;
    const membershipNumber =
      cells.map((cell) => parseMembershipNumber(cell)).find(Boolean) ?? null;
    rows.push({ name: nameCell, handicapIndex: hi, membershipNumber });
  }
  return rows;
}

function cookieHeader(response: Response, previous = ""): string {
  const jar = new Map<string, string>();
  for (const part of previous.split(";").map((s) => s.trim()).filter(Boolean)) {
    const eq = part.indexOf("=");
    if (eq > 0) jar.set(part.slice(0, eq), part.slice(eq + 1));
  }
  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [];
  for (const raw of setCookies) {
    const pair = raw.split(";")[0] ?? "";
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function hiddenValue(html: string, name: string): string {
  const re = new RegExp(
    `name="${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*value="([^"]*)"`,
    "i",
  );
  const alt = new RegExp(
    `value="([^"]*)"[^>]*name="${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`,
    "i",
  );
  return html.match(re)?.[1] ?? html.match(alt)?.[1] ?? "";
}

async function fetchDotGolfListing(): Promise<string> {
  const username = process.env.DOTGOLF_USERNAME?.trim();
  const password = process.env.DOTGOLF_PASSWORD ?? "";
  if (!username || !password) {
    throw new Error("DotGolf login is not configured.");
  }

  const loginUrl =
    "https://live.za.prod.dotgolf.co.za/Login.aspx?n=%2fTabRptHandicapListing.aspx";
  const loginPage = await fetch(loginUrl, {
    headers: { "User-Agent": "Mozilla/5.0 BBGK-teesheet" },
    redirect: "manual",
  });
  const loginHtml = await loginPage.text();
  let cookies = cookieHeader(loginPage);

  const body = new URLSearchParams();
  body.set("__RequestVerificationToken", hiddenValue(loginHtml, "__RequestVerificationToken"));
  body.set("SSOLogin.Username", username);
  body.set("SSOLogin.Password", password);
  body.set("DGApplication.ReturnUrl", hiddenValue(loginHtml, "DGApplication.ReturnUrl"));
  body.set("DGApplication.BackUrl", hiddenValue(loginHtml, "DGApplication.BackUrl"));
  body.set("DGApplication.Signature", hiddenValue(loginHtml, "DGApplication.Signature"));
  body.set("DGApplication.ApplicationUrl", hiddenValue(loginHtml, "DGApplication.ApplicationUrl"));
  body.set("DGApplication.DisplayName", hiddenValue(loginHtml, "DGApplication.DisplayName"));
  body.set("RememberMe", "false");

  const loginPost = await fetch("https://live.za.prod.dotgolf.co.za/", {
    method: "POST",
    headers: {
      "User-Agent": "Mozilla/5.0 BBGK-teesheet",
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookies,
      Referer: loginUrl,
    },
    body,
    redirect: "manual",
  });
  cookies = cookieHeader(loginPost, cookies);
  const location = loginPost.headers.get("location");
  if (location) {
    const next = await fetch(new URL(location, "https://live.za.prod.dotgolf.co.za").toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 BBGK-teesheet",
        Cookie: cookies,
      },
      redirect: "manual",
    });
    cookies = cookieHeader(next, cookies);
  }

  const listing = await fetch(DOTGOLF_HANDICAP_LISTING_URL, {
    headers: {
      "User-Agent": "Mozilla/5.0 BBGK-teesheet",
      Cookie: cookies,
    },
  });
  const html = await listing.text();
  if (/SSOLogin\.Username/i.test(html) || /DotGolf SSO - Login/i.test(html)) {
    throw new Error("DotGolf login failed.");
  }
  return html;
}

function keysForName(name: string): string[] {
  const keys = [normalizePlayerNameKey(name)];
  if (name.includes(",")) {
    const [last, first] = name.split(",", 2).map((part) => part.trim());
    keys.push(normalizePlayerNameKey(`${first} ${last}`));
  }
  return keys.filter(Boolean);
}

async function applyListingRows(rows: DotGolfHandicapRow[]): Promise<{
  matchedUsers: number;
  matchedRegulars: number;
  unmatched: number;
}> {
  const [users, regulars] = await Promise.all([
    prisma.user.findMany({
      where: { role: { not: "ADMIN" } },
      select: {
        id: true,
        name: true,
        bookingName: true,
        hnaMembershipNumber: true,
      },
    }),
    prisma.regularPlayer.findMany({
      select: { id: true, displayName: true, bookingName: true, dotgolfName: true },
    }),
  ]);

  let matchedUsers = 0;
  let matchedRegulars = 0;
  let unmatched = 0;
  const now = new Date();

  for (const row of rows) {
    const keys = keysForName(row.name);
    const user = users.find((u) =>
      keysForName(u.name)
        .concat(u.bookingName ? keysForName(u.bookingName) : [])
        .some((key) => keys.includes(key)),
    );
    const regular = regulars.find((r) =>
      keysForName(r.displayName)
        .concat(r.bookingName ? keysForName(r.bookingName) : [])
        .concat(keysForName(r.dotgolfName))
        .some((key) => keys.includes(key)),
    );
    if (!user && !regular) unmatched += 1;
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          handicapIndex: row.handicapIndex,
          handicapSyncedAt: now,
          ...(!user.hnaMembershipNumber && row.membershipNumber
            ? { hnaMembershipNumber: row.membershipNumber }
            : {}),
        },
      });
      matchedUsers += 1;
    }
    if (regular) {
      await prisma.regularPlayer.update({
        where: { id: regular.id },
        data: {
          handicapIndex: row.handicapIndex,
          ...(row.membershipNumber
            ? { membershipNumber: row.membershipNumber }
            : {}),
        },
      });
      matchedRegulars += 1;
    } else {
      const displayName = row.name.includes(",")
        ? row.name
            .split(",", 2)
            .map((part) => part.trim())
            .reverse()
            .join(" ")
        : row.name;
      await prisma.regularPlayer.create({
        data: {
          dotgolfName: row.name,
          displayName,
          rounds90: 0,
          lastPlayed: new Date("1970-01-01"),
          handicapIndex: row.handicapIndex,
          membershipNumber: row.membershipNumber,
        },
      });
      matchedRegulars += 1;
    }
  }

  return { matchedUsers, matchedRegulars, unmatched };
}

export async function syncHandicapsFromDotGolf(): Promise<HandicapSyncResult> {
  let source: "dotgolf" | "stored" = "stored";
  let matchedUsers = 0;
  let matchedRegulars = 0;
  let unmatched = 0;
  let message = "Matched bookings to the stored member handicap list.";

  try {
    const html = await fetchDotGolfListing();
    const rows = parseDotGolfHandicapListing(html);
    if (rows.length === 0) {
      throw new Error("DotGolf listing had no handicap rows.");
    }
    const applied = await applyListingRows(rows);
    matchedUsers = applied.matchedUsers;
    matchedRegulars = applied.matchedRegulars;
    unmatched = applied.unmatched;
    source = "dotgolf";
    message = `DotGolf listing: ${rows.length} handicaps, ${matchedUsers} members updated.`;
  } catch (e) {
    message =
      e instanceof Error
        ? `${e.message} Using stored member handicaps.`
        : "DotGolf listing unavailable. Using stored member handicaps.";
    const users = await prisma.user.count({
      where: { role: { not: "ADMIN" }, handicapIndex: { not: null } },
    });
    matchedUsers = users;
  }

  const bookingsRefreshed = await refreshAllBookedHandicaps();
  const meta = {
    source,
    matchedUsers,
    matchedRegulars,
    unmatched,
    bookingsRefreshed,
    at: new Date().toISOString(),
  };
  await prisma.clubSettings.update({
    where: { id: 1 },
    data: {
      handicapLastSyncAt: new Date(),
      handicapLastSyncMeta: JSON.stringify(meta),
    },
  });

  return {
    ok: true,
    source,
    matchedUsers,
    matchedRegulars,
    unmatched,
    bookingsRefreshed,
    message,
  };
}

export function isFridaySixPmJohannesburg(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Johannesburg",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value;
  const hour = parts.find((p) => p.type === "hour")?.value;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return weekday === "Fri" && hour === "18" && minute < 10;
}

export async function maybeRunFridayHandicapSync(
  now: Date = new Date(),
): Promise<HandicapSyncResult | null> {
  if (!isFridaySixPmJohannesburg(now)) return null;
  const settings = await prisma.clubSettings.findUnique({ where: { id: 1 } });
  if (settings?.handicapLastSyncAt) {
    const last = settings.handicapLastSyncAt;
    const sameDay =
      last.toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" }) ===
      now.toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
    if (sameDay) return null;
  }
  return syncHandicapsFromDotGolf();
}

export function storedHandicapIndex(value: unknown): number | null {
  return toHandicapNumber(value);
}
