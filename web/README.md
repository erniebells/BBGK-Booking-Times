# Golf Tee Booking (app)

Postgres + Docker is the supported path. Do **not** use SQLite — `prisma migrate deploy` fails with **P3019** against Postgres if the old lock is present.

## Docker Compose (recommended)

```bash
cd web
git pull
cp .env.example .env   # first time only
# Set stable AUTH_SECRET, INITIAL_MEMBER_PASSWORD, ADMIN_PASSWORD
# (never hardcode AUTH_SECRET in docker-compose.yml).

docker compose up -d --build
docker compose exec app npm run db:seed
# Seed upserts clubName to Boggomsbaai Golf Club (fixes legacy Demo Golf Club in DB).
curl -I http://localhost:3025
```

After a branding pull: **`git pull` → `docker compose up -d --build` → `docker compose exec app npm run db:seed`**. Migrate deploy on container start also renames Demo → Boggomsbaai; `getClubSettings()` upgrades a leftover Demo name on the next request. App start also runs `db:repair-shotgun-tees` so already-open shotgun sheets drop the extra Tee 6 / Tee 9 time (bookings are moved onto the remaining slot when capacity allows).

### Passwords / exact login fields

| Who | Email field | Password field | Goes to |
|-----|-------------|----------------|---------|
| **Admin** | `admin@demo.golf` (must match seed) | `ADMIN_PASSWORD` from `web/.env` (default `admin123!`) | `/admin` |
| Player (first) | *(leave blank)* | `INITIAL_MEMBER_PASSWORD` (e.g. `BBGK2026`) | My Details (view-only) |
| Player (ongoing) | your email | last **4** digits of SA ID | `/days` |

**Admin email must be `admin@demo.golf`** — that is the seeded `ADMIN` row. Env `ADMIN_PASSWORD` always works for that user (even if the DB bcrypt hash is stale). Seeded bcrypt still works as a fallback. Prefer unquoted values in `.env` (`ADMIN_PASSWORD=admin123!`). Use **http://localhost:3025** (not https) so the session cookie is not Secure-only. Docker maps host **3025** → container **3000**.

#### Ernest — exact test after pull (PR #6)

```bash
cd web
git pull
# Confirm web/.env has (unquoted):
#   AUTH_URL=http://localhost:3025
#   ADMIN_PASSWORD=admin123!
#   AUTH_SECRET=<same stable secret as before>
docker compose up -d --build
# optional if you changed ADMIN_PASSWORD and want hash in sync:
# docker compose exec app npm run db:seed
```

1. Open **http://localhost:3025/login** (http, not https).
2. Email: `admin@demo.golf`
3. Password: exact value of `ADMIN_PASSWORD` in `web/.env` (default `admin123!`).
4. Submit → should land on **`/admin`** (not “invalid club password/email/ID”).
5. DevTools → Application → Cookies → `authjs.session-token` must **not** have the Secure flag on localhost.

If login still fails: `docker compose logs app --tail 80` and look for `[auth] secureCookies=false ADMIN_PASSWORD_set=true` and any `Admin email matched but password rejected`.

Seed demo player: `member@demo.golf` / last 4 of SA ID `8001015009087` → **9087**.

### Admin create sheets

- **Type of play**: Tee Times (normal) or Shotgun. Sheet shows **Format of play** label + Notes under the date with the sheet name.
- **Tee Times**: Date, Sponsor, first start + slot count (10 min, Tee 1). Grid: TIME \| Player 1–4.
- **Shotgun**: Date, Sponsor, **Wave 1** and **Wave 2** start times (Wave 2 defaults to Wave 1 + 12 minutes). Auto slots: every tee gets Wave 1; Tees 1–5 and 7–8 also get Wave 2; **Tees 6 and 9 are Wave 1 only**. Rows ordered **tee then time** (16 rows). Grid: TIME \| TEE \| Player 1–4.
- Chosen **Date** is stored as a club calendar day (noon UTC anchor) so it displays as the same day after save.

**Clone / Export / Delete / Closed / Cancelled:** Admin list and day detail. Clone opens the create form prefilled (Date / Sponsor / Type of play editable) as a new **draft** (no bookings copied). **Export** downloads `teesheet-YYYY-MM-DD.csv` (UTF-8 CSV for Google Sheets) with date, type, tee, time, player places, and booking owner contact when present.

Players book **empty cells** with **any player name**. Each successful book calls `sendBookingConfirmation` (email + WhatsApp to **My Details** contacts). **Finished** on the sheet resends the full day sheet (needed because the page refreshes after book). Mobile on My Details must be **international** (`+27…`); SA ID uses a checksum.

### Email + WhatsApp (Finished / booking confirmation)

Unset providers → message logged to the app console (dev-friendly). Set in `web/.env` (never commit secrets):

| Channel | Env vars |
|---------|----------|
| **SMTP email** | `SMTP_HOST`, `SMTP_PORT` (default 587), `SMTP_USER`, `SMTP_PASS`, **`FROM_EMAIL` (required)** |
| **Meta WhatsApp** | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, plus **`WHATSAPP_TEMPLATE_NAME`** / `WHATSAPP_TEMPLATE_LANG` for outside-24h sends (name must match an Active WABA template, e.g. `bbgk_booking`) |
| **Admin booking alert** | **`WHATSAPP_NOTIFY_TO`** (E.164, e.g. `+27824699241`) — WhatsApp Ernest on every successful book; best-effort (book still saves if Meta fails) |
| **Twilio WhatsApp** | `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_WHATSAPP_FROM` (e.g. `whatsapp:+14155238886`) |

Meta free-form text only works inside the **24h** window; booking confirms almost always need an approved **template**. Numbers are sent as digits only (`2782…`, no `+` / `whatsapp:`). See `web/.env.example`.

**Admin alert** reuses the same Meta/Twilio send path. Message includes day/date, tee/time, fourball names, and booker when known. Logs use `[notify:admin-booking]`. If Meta still returns **5258005 / API access blocked**, the hook + logs are in place; delivery resumes when Meta unblocks.

**Email** gets the full day sheet. **WhatsApp template** uses two body params (default `WHATSAPP_TEMPLATE_BODY_PARAMS=2`):

| Param | Content | Example |
|-------|---------|---------|
| `{{1}}` | Playing date + tee-off time (one string; shotgun adds Tee N) | `Sat 6 Dec 2025, 07:30` |
| `{{2}}` | That fourball: all names; empty seats **Open** | `P1: Alice · P2: Bob · P3: Open · P4: Open` |

Sample Meta template body to approve:

```text
Booking confirmed.
Playing: {{1}}
Fourball: {{2}}
```

#### Ernest — notify debug greps + minimal curl

```bash
cd web && git pull && docker compose up -d --build
# confirm env reached the container (values redacted):
docker compose exec app printenv | grep -E '^(SMTP_|FROM_EMAIL|WHATSAPP_|TWILIO_)' | sed 's/=.*/=***/'

# after booking / Finished:
docker compose logs app --tail 200 | grep -E '\[notify'
```

Look for `sendBookingConfirmation`, `admin-booking`, `Sending via SMTP`, `TEMPLATE` / `TEXT`, `{{1}}=`, and any `Failed` / `template failed` / `SMTP_HOST unset` / `FROM_EMAIL` / `WHATSAPP_NOTIFY_TO unset`.

Minimal Meta Graph smoke (replace TOKEN / PHONE_ID / TO_DIGITS; use a template outside 24h):

```bash
curl -sS -X POST "https://graph.facebook.com/v21.0/$WHATSAPP_PHONE_ID/messages" \
  -H "Authorization: Bearer $WHATSAPP_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"messaging_product\":\"whatsapp\",\"to\":\"$TO_DIGITS\",\"type\":\"template\",\"template\":{\"name\":\"$WHATSAPP_TEMPLATE_NAME\",\"language\":{\"code\":\"${WHATSAPP_TEMPLATE_LANG:-en}\"},\"components\":[{\"type\":\"body\",\"parameters\":[{\"type\":\"text\",\"text\":\"Sat 6 Dec 2025, 07:30\"},{\"type\":\"text\",\"text\":\"P1: Alice · P2: Bob · P3: Open · P4: Open\"}]}]}}"
```

### Mobile PWA

- **Mobile-first** UI: ≥48px tap targets, sticky bottom nav (**Book | My Bookings | Logout**).
- Tee sheet: **yellow TIME / TEE / Player 1–4 table** on laptop and phone (same look). Phones swipe sideways; Book cells stay ≥48px.
- **manifest** `/manifest.webmanifest` — name `BBGK Bookings`, short `BBGK`, standalone, theme/bg `#0a3d2e`, icons 192/512 maskable.
- **Service worker** `/sw.js` — offline shell + `/offline.html` (“You are offline”).
- **Install banner** — `beforeinstallprompt` + iOS Add to Home Screen hint.
- **`/share`** — QR + link + Share via WhatsApp (`wa.me` text with `https://bookings.boggomsgolf.co.za`). After booking, **Share booking on WhatsApp**.

Exact member invite message:

```text
Book your Boggomsbaai Golf Club tee time online:
https://bookings.boggomsgolf.co.za
```

**Lighthouse / installable checklist**

1. Serve over HTTPS (or localhost).
2. Open DevTools → Application → Manifest (name, icons, `display: standalone`, `start_url: /`).
3. Service worker registered (`/sw.js`); go offline → “You are offline”.
4. Chrome → Install app / “Add to Home Screen” appears (banner or ⋮ menu).
5. Lighthouse → Progressive Web App → Installable should pass when HTTPS + manifest + SW + icons are present.

**Test on phone (same LAN as Tower / Docker host)**

1. On the PC, `docker compose up -d` in `web/` (host port **3025**).
2. Set `AUTH_URL` in `web/.env` to the LAN URL you will open, e.g. `AUTH_URL=http://192.168.0.120:3025`, then `docker compose up -d --force-recreate` (must match the browser host).
3. On the phone (same Wi‑Fi): open `http://<pc-lan-ip>:3025` — login, Book → yellow tee table (swipe for Player columns), My Bookings, Logout.
4. After book → Share booking on WhatsApp; `/share` → QR + invite link.
5. Install banner / Add to Home Screen; reopen as standalone.

#### Not in this PR — daily 6pm group tee-sheet screenshot

A club WhatsApp **group** blast of a rendered sheet image at 18:00 would need separately: a cron/scheduler (host cron, Compose sidecar, or Cloud Scheduler) in club TZ; a headless/image render of the day grid (Playwright/Puppeteer or server-side canvas/PNG); and a Meta **group** send path. Cloud API is built for 1:1 business messages — group posting via Graph is limited/unsupported for typical WABA setups; `wa.me` is invite/deep-link only, not a bot send API. Practical options: approved media/template to each opted-in member, or a human/admin phone with an unofficial client (fragile / ToS risk). **Not implemented here.**

Admin can clear any name. Reset a player under Admin → Accounts.

Tee sheets: **`/days`** (members see **today + future** published sheets only; past dates auto-mark **CLOSED** on list/load). **Publish opens booking immediately** (no 7-day lead window). Admins still see all statuses/dates under **`/admin`**.

See the repository [README](../README.md) for product context.
