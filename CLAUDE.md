# 4Rent

Israeli peer-to-peer rental marketplace. Hebrew, right-to-left. Business plan:
`C:\Users\laife\Downloads\rental_platform_investor_memo (1).pdf` (use the business model only; ignore revenue projections).

## Business rules (do not change without asking)
- Commission 7.5% from the renter and 7.5% from the owner (15% total), VAT included: 4Rent absorbs the VAT out of the 15%.
- On the site the renter pays only the "service deposit" = both fees (₪600 → ₪90, of which ₪13.73 is VAT). The renter pays ₪645 in total.
- The rest (price minus the owner fee) is paid by the renter directly to the owner at pickup. We never hold that money.
- The owner confirms availability before any payment. A request with no answer expires after 24h; reminders after 1h, 6h, 18h.
- Owner name, phone and pickup address are revealed only after the deposit is paid.
- No insurance, no deposit held. Owner cancellation adds a reliability strike (2 = 30-day suspension, 3 = removal).
- All regions of Israel. Ski gear is a seasonal pilot internally, but the site never says "pilot": ski looks like every other category (user request 2026-11-28; `categories.is_pilot` in the DB is internal only).
- Publishing requires being signed in, and at least one photo; more photos and videos are optional (up to 10 files; photos ≤ 8 MB, videos ≤ 50 MB; the first photo is the card's main photo). When real uploads are built: the `item-photos` bucket currently allows images ≤ 5 MB only — add video types/size (or a separate bucket) in a migration.
- Profile photo: optional, only for signed-in users (account dialog). Demo keeps a 256×256 JPEG in the browser; for real accounts use `profiles.avatar_path` + a storage bucket.
- Clicking either logo resets the site to the home state (filters, dialogs, scroll) and keeps the user signed in.
- Accounts: username + password. Sign up = first name, last name, username, password, phone verified by a 6-digit SMS code. Sign in = username + password only. Forgot password = username → SMS code to the account's phone → new password. No WhatsApp or email sign-in.
- Verification: SMS only (decided 2026-11-27; email verification considered and rejected — phone is the trust layer and the contact revealed after payment). SMS goes through an Israeli provider via Supabase's Send SMS Hook (Edge Function), not Twilio (~₪0.95/SMS vs ₪0.01–0.05). Candidates: Micropay (98.8% of OTPs in 2–4 s by their own data, voice-call fallback for kosher phones/landlines) or Meser10.
- Usernames: a-z 0-9 _ . , 3–20 chars, stored lower-case (not case-sensitive). Passwords: 8+ chars with at least one letter and one digit.
- Username and last name are private. Others see the first name only; last name and phone go to the other side only after payment.
- Notifications: SMS, WhatsApp or email; the user picks per notification type. Marketing messages need separate explicit opt-in (Communications Law §30A). Marketing messages need separate explicit opt-in (Communications Law §30A).

## Working rules
- Keep the existing design unless asked.
- Secrets never go through chat: tell the user which variable to put in `.env.local`.
- Stop before purchases, account creation or actions on external services.
- Payments in sandbox only until told otherwise.
- At the end of each session, update the "Status" section below.

## Layout
- Next.js 16 app (App Router, TypeScript, React 19) at the project root. `npm run dev` (port 3000), `npm run build`, `npm run typecheck`.
  - `app/layout.tsx` (fonts via next/font: Secular One + Assistant, icon sprite), `app/page.tsx` (server: loads items, ISR every 60s), `app/globals.css` (the prototype's stylesheet + Leaflet tweaks).
  - `components/` — Header, Hero, Categories, Results (+ Card, ScrollButton), MapView (Leaflet + OSM tiles, client-only via next/dynamic), DatePicker, dialogs (ItemDialog, GuideDialog, AuthDialogs, PublishDialog, SidePanel), Modal (native `<dialog>` wrapper), Toast, Icon (`icon-defs.ts` generated from the prototype's SVG sprite).
  - `lib/data.ts` (types, regions, cities, categories, demo items = seed.sql), `lib/items.ts` (Supabase client; loads via `search_items` RPC, falls back to demo items without env vars), `lib/money.ts` (fees: same rounding as `compute_fees`), `lib/geo.ts`, `lib/store.tsx` (React context: filters, demo account, favorites, dialogs, toast).
  - `.env.local` (not in git): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key). Template in `.env.example`.
  - Global `svg { width:22px }` applies to every SVG: give special SVGs explicit inline sizes.
- `legacy/` — the original static prototype (also what the shared Claude artifact was built from). Not part of the app.
- `docs/deploy.md` — user steps for Git, GitHub, Netlify and the domain.
- `netlify.toml` — Netlify build settings (Node 22, `npm run build`, Next.js adapter auto-detected).

## Hosting
- Netlify, Free plan for now (commercial use allowed; chosen 2026-11-27 over Vercel, whose Hobby plan is non-commercial only, and Cloudflare, whose free plan's 10 ms CPU limit doesn't fit Next.js rendering).
- Free = 300 credits/month; each production deploy costs 15 credits, so batch changes and push to `main` a few times a week, not after every small fix. Bandwidth (20 credits/GB) and requests (2 per 10k) also count. Over the cap Netlify may pause the site until the next month: move to a paid plan (Personal $9 / Pro $20) before the public launch.
- The "Powered by Netlify" badge on the live site can be hidden only on a paid plan (checked 2026-11-28). Turn it off in Project configuration → General after upgrading; don't hide it with CSS.
- Keep the code host-neutral (no Netlify- or Vercel-specific APIs) so moving is easy.
- `supabase/migrations/` — database schema as SQL migrations (source of truth; never edit the DB by hand).
- `supabase/seed.sql` — demo data for development only (generated from the prototype's `app.js`: 35 demo owners, 36 items).
- `supabase/checks/database_checks.sql` — 57 plain-SQL checks (run remotely with `npx supabase db query --remote --yes --file supabase/checks/database_checks.sql`; no output error = all passed) in one transaction that rolls back. Safe to paste into the Supabase SQL editor on a dev project. (Not in `supabase/tests/`, which `supabase test db` reserves for pgTAP.)
- `tools/db-test/` — runs migrations + seed + checks on a throwaway local Postgres with a small Supabase stand-in (`supabase-shim.sql`). `npm install` once, then `npm test`. Run it after every migration change.
- `docs/supabase-setup.md` — steps for the user to create the Supabase project and push the migrations.

## Database notes
- Money is stored in agorot (integers). Fees are computed only in the database (`compute_fees`).
- Booking status changes only through `booking_transition()`; clients cannot UPDATE `bookings` directly.
- Private data lives in separate tables (`profile_private`, `item_private`) readable only by the owner; counterparties get it through `get_booking_contact()` once the booking is paid.
- Bookings are created only through `create_booking()`. A DB exclusion constraint blocks two live bookings (approved/paid/picked_up) on overlapping dates.
- "System" = no signed-in user (`auth.uid()` is null): service role, cron, SQL editor. Only the system may mark a booking `paid` (payment webhook) or run `expire_overdue_bookings()` (cron, every few minutes).
- `guard_item` is deliberately not security definer: it uses `current_user` to tell client writes ('authenticated') from trusted function writes.
- Listings start as `draft`/`pending_review`; staff sets `active` (stamps `approved_at`). `is_featured` = "ההמלצות שלנו", staff only.
- Busy dates: `item_is_busy(item, range)` and `item_busy_ranges(item)` are security-definer functions that expose only dates, never who booked (they replaced the `bookings_busy` view in migration 5).
- RLS policies wrap `auth.uid()` / `is_admin()` in `(select ...)` so they run once per query; keep one SELECT policy per table.
- On Supabase, new functions in `public` are executable by anon/authenticated by default: in every new migration, `revoke execute ... from public, anon, authenticated` for internal functions and grant only what the site should call.
- Remaining advisor warnings are intended: callable security-definer functions (create_booking, booking_transition, get_booking_contact, is_admin, increment_item_views, item_is_busy, item_busy_ranges) and leaked-password protection (we sign in with one-time codes, no passwords).
- Free text written before payment goes through `mask_contacts()` (phones and emails hidden).
- Auth on Supabase: every account is a **phone + password** user. Sign-up calls `signUp({ phone, password, options: { data: { first_name, last_name, username } } })`; `handle_new_user` stores names + username (rejects a taken username). Before submitting, the form calls `username_available()`.
- Sign-in by username must go through a **server route** (stage 1, Next.js): rate-limit by IP and username, call `phone_for_username()` with the service role (never exposed to the browser), then `signInWithPassword({ phone, password })`. Always answer "שם המשתמש או הסיסמה לא נכונים" without saying which part was wrong. Forgot-password replies the same way whether or not the username exists.
- Supabase dashboard settings needed before real sign-up (user does these): Auth → Providers → Phone on with an SMS provider, phone confirmations on, OTP length 6; Email provider off; password min length 8 with letters + digits; leaked-password protection on if the plan allows it.
- Not built yet: refunds/credit amounts, notification sending (only in-site rows in `notifications`), admin tools (server-side with the service role).

## Status
- 2026-11-27: project moved from OneDrive to `C:\4Rent`. Database schema, security, reference data, seed and checks written; all 47 checks pass on local Postgres. Not yet applied to a Supabase project.
- 2026-11-27: fee rule changed to 15% VAT-included (₪600 → ₪90 deposit) in the DB and the prototype; WhatsApp dropped as a sign-in channel (still a notification channel). Migrations were edited in place because they had not been pushed yet; from the first push on, changes go in new migration files only.
- 2026-11-27: Supabase dev project `4rent-dev` (ref `qrirewmbptvrbtpeymin`, eu-central-1 Frankfurt, Postgres 17) created, linked, migrations 1–5 and seed pushed. 48 checks pass on Supabase and locally. Advisor: no errors.
- Supabase CLI: run as `npx supabase ...` from this tool's PowerShell; in the user's own terminal use `npx.cmd` (their PowerShell blocks .ps1 scripts; do not change that policy). Remote commands need `--remote`; pushes need `--yes`.
- 2026-11-27: username + password accounts (migration 6: `profile_private.username` / `last_name`, `username_available`, `phone_for_username`, contact includes last name). 57 checks pass on Supabase and locally. The prototype has demo sign-up / sign-in / reset screens (accounts kept in the browser only, password hashed).
- 2026-11-27: stage 1 built. Next.js port of the prototype (same design), real map (Leaflet + OpenStreetMap, distance rings, list by distance), items loaded from Supabase (`search_items`), date availability from Supabase, view counter (`increment_item_views`). Item booking requests ask to sign in first. Auth, favorites, notifications, publishing and booking are still demo (browser-only). Production build passes. Verified in the browser on desktop and phone sizes.
- 2026-11-27: Git 2.56.1 installed (`C:\Program Files\Git\cmd\git.exe`; the app needs a restart before `git` is on PATH). GitHub repo: https://github.com/4Rent4life/4Rent (private), branch `main`, remote `origin`. Commit author is set per-repo to `4Rent4life <361926630+4Rent4life@users.noreply.github.com>`. Pushes authenticate through Git Credential Manager (browser sign-in, already approved once).
- 2026-11-27: LIVE at https://4rent-4dn5.netlify.app (Netlify site `4rent-4dn5`, id `92b09cda-99cb-4b6b-8976-668484dbdda0`, builds from GitHub `main`). Env vars `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` set in Netlify. Visitor access made public (`sso_login: false`; new Netlify projects start team-login-only). Pre-launch: `noindex` robots meta + `robots.txt` disallow all — remove both at the public launch. Verified live: items and date availability from Supabase, map tiles, no console errors.
- Netlify CLI: `npx netlify-cli ...` (logged in; repo linked via `.netlify/state.json`, gitignored). In PowerShell 5.1 pass JSON to `netlify api` with escaped quotes: `--data '{\"site_id\":\"...\",\"body\":{...}}'`. Every push to `main` deploys (15 credits each): batch commits.
- 2026-11-28: map restyled like the user's reference (white price chips, navy selected chip, bottom photo card with heart/close; distance rings removed). "איפה?" is a type-ahead over all 1,315 CBS localities (`lib/localities.json`, rebuilt by `tools/localities/build.mjs` from data.gov.il + GeoNames; 134 placed at their subdistrict centre); a chosen locality shows items within `NEAR_KM` (15 km). Demo listings show Unsplash photos (`lib/photos.ts`, keyed by title) and a "פריט לדוגמה בלבד" note. Sign-in keeps the typed values on a wrong password. Legal dialog (terms, privacy, accessibility, contact) from the footer; sign-up requires the terms checkbox (+ optional marketing opt-in). Legal texts are DRAFTS: fill the bracketed `COMPANY` details in `components/LegalDialog.tsx` and have a lawyer review (renter cancellation policy still to be decided) before launch. Real sign-up must store terms acceptance time/version and marketing consent in the DB.
- 2026-11-28 (round 3): shared layout (`app/layout.tsx` loads items once and holds StoreProvider, Header, Footer, dialogs). Item page `/item/[id]` (gallery with swipe, share dialog: WhatsApp/SMS/email/copy/native, booking box, phone booking bar) and owner profile `/owner/[key]` (key = first name + city until profiles get public ids; real version should expose a profile id from `search_items` in a new migration). Demo reviews generated deterministically in `lib/reviews.ts` (match each item's rating/count; marked "ביקורות לדוגמה"); demo items have 2–3 photos each. "מסננים נוספים" (price, distance, rating, verified, fast, sort) under the hero search and in the results bar; with any filter active the list shows one "כל התוצאות" grid. Location: banner asks for the device location (`LocationPrompt`), distances use the chosen locality first, else the device. Map basemap: OpenFreeMap positron vector tiles via MapLibre 6 inside Leaflet (`@maplibre/maplibre-gl-leaflet`), recoloured in `MapView.recolour()`, Hebrew labels; MapLibre's worker and the RTL text plugin are copied to `public/vendor/` by `postinstall` (gitignored). Skeletons: `components/Skeletons.tsx` + `loading.tsx` for item/owner pages, shimmer under photos.
- 2026-11-28: local commits fb8ac14 (tighter header icons on phones) and the guide price-calculator fix are NOT pushed yet: push it with the next batch.
- Map tiles: OpenFreeMap (free, commercial use allowed, no key, no SLA). If it becomes unreliable, self-host the tiles or move to MapTiler.
- Next: deploy (above), then stage 3 (real auth: phone + password users, username sign-in server route, SMS provider) and stage 4 (publishing + booking flow on the database). The user will put the project URL and anon key in `.env.local`.
- Git is not installed on this machine yet (needed for stage 1).
- The published Claude artifact (https://claude.ai/artifact/4g8Za76a9oqqwnGYq3TFsC) is built from the static prototype by bundling it into one HTML file.
