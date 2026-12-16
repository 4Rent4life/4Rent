# 4Rent: how the code is organised

A map for a developer opening the project for the first time. The business rules (fees,
wording, who sees what and when) are in `CLAUDE.md`; this file is about where things live.
Every source file starts with a comment saying what it is, so after this map, open the file.

## The big picture

```
Browser (Next.js pages + React components)
   │  reads directly ───────────────► Supabase (Postgres + Auth + Storage + Realtime)
   │  writes that need checks/emails ─► Next.js API routes (app/api/*) ─► Supabase (service role)
   │                                                     └──────────────► email (SMTP / Resend)
Supabase pg_cron ─ every 5 min ─► expire bookings + POST /api/cron/bookings (reminder emails)
```

- **The database is the source of truth.** Money, fees, booking status changes, who may see
  what (RLS) and the private data rules live in SQL (`supabase/migrations/`). The site never
  computes a fee it stores; `lib/money.ts` only mirrors `compute_fees` for display.
- **Pages are thin.** A file in `app/` picks the data and renders a component from
  `components/`. The logic is in `components/` (screens) and `lib/` (no UI).
- **One app-wide store** (`lib/store/`, `useStore()`) holds what many screens share: the
  listings, the search, the signed-in account, favourites, the bell, open dialogs.

## Rules for every change

- One subject per file, in the folder of its area. Split a component well before ~250 lines:
  a screen file keeps the layout, its parts and hooks go in sibling files.
- A header comment on every file saying what it is.
- No leftover code: when a change makes a component, function, export or CSS rule unused,
  delete it. Comments describe the code, not its history.
- Fix a style in its own area file (`app/styles/<area>.css`), never with an override elsewhere.
- Keep this map current.

## Pages (what the user sees → file)

| Address | Screen | File |
| --- | --- | --- |
| `/` | Home: hero search, categories, listing carousels / results, map, FAQ | `app/page.tsx` → `components/home/*`, `components/listings/Results.tsx` |
| `/item/[id]` | Item page: gallery, owner, booking card, reviews, similar items (my own item: MineCard) | `components/item/ItemPage.tsx` |
| `/owner/[key]` | Owner's public profile: items, badges, reviews | `components/item/OwnerPage.tsx` |
| `/account` | Personal area overview (phone: the menu) | `components/account/AccountOverview.tsx` in `AccountArea.tsx` |
| `/account/bookings` | "ההשכרות שלי": current / past, answer requests, rebook | `components/booking/BookingsPage.tsx` |
| `/account/chats` | All chats | `components/account/AccountChats.tsx` |
| `/account/items` | "המודעות שלי": money, cards, edit (`?edit=<id>`) | `components/account/MyItemsPage.tsx` |
| `/account/favorites` | Saved items + saved alerts (categories / searched words, removable) | `components/account/AccountFavorites.tsx`, `FavoriteCategories.tsx` |
| `/account/details` | Name, phone, photo, marketing | `components/account/AccountDetails.tsx` |
| `/bookings/[id]` | One booking: status banner, chat, pay, contact card, rating | `components/booking/BookingPage.tsx` |
| `/bookings/[id]/pickup` | Handover and return documentation (4 steps, both sides) | `components/handover/HandoverPage.tsx` |
| `/bookings` | Old link → `/account/bookings` | `app/bookings/page.tsx` |
| `/auth/callback` | Back from Google sign-in | `app/auth/callback/page.tsx` |
| `/verify/done` | Back from Didit's own page (fallback when the check can't run inside our page): waits for the result, then back to the item or booking | `components/identity/VerifyDone.tsx` |
| `/admin` … | Staff area: overview, users, items (`/admin/items`), bookings, finance, emails, reports (`/admin/reports`), log | `components/admin/*` |
| `/dev/pickup` | DEV ONLY: handover page with sample data | `app/dev/pickup/page.tsx` |

Dialogs over any page (mounted in `components/layout/Dialogs.tsx`): sign-in / sign-up / reset
(`auth/`), publish (`publish/PublishDialog.tsx`), guide "איך זה עובד" and legal texts (`info/`),
bell / favourites side panel (`account/SidePanel.tsx`), big booking popups (`booking/EventPopup.tsx`).

## API routes (`app/api/`, server side)

| Route | What it does |
| --- | --- |
| `auth/sign-in` | Email + password sign-in (rate-limited) |
| `auth/reset`, `auth/reset/confirm` | Forgot password: email a code, then check it and set the new password |
| `auth/sync-phone`, `auth/welcome` | Copy the sign-up phone into Supabase Auth; the welcome email once |
| `account/complete` | Last step of a new Google account (name, phone, terms) |
| `account/details` | Change first name, last name and phone |
| `account/delete` | A user deletes their own account (restorable by staff) |
| `bookings` | New booking request (`create_booking`) + email to the owner |
| `bookings/[id]/status` | Approve / decline / cancel (`booking_transition`) + email to the other side |
| `bookings/[id]/pay` | Pay the reservation fees (TEST MODE only) → paid, contact revealed, emails |
| `bookings/[id]/messages` | Send a chat message + email the other side (at most every 30 min) |
| `items/published` | After publishing: email the staff, refresh the cached home page |
| `refresh` | Refresh cached pages after a profile change (photo) |
| `cron/bookings` | Every 5 min from the database: reminders, expiry and handover emails, and the staff email for an ID number waiting for manual approval |
| `admin` | Every staff action: `POST { op, ... }`, checks is_admin, service role (`lib/admin-server.ts`) |
| `dev/email-test` | Sends every email template to the staff (needs the cron key) |

## Folders

| Folder | What is in it |
| --- | --- |
| `app/` | Routes (Next.js App Router). `layout.tsx` = header, footer, dialogs and the store around every page. `api/` = server routes. `admin/` = staff area. |
| `app/styles/` | The site's CSS, one file per area (see "Styles" below). `app/globals.css` only imports them in order. |
| `components/<area>/` | React components, grouped by the part of the site they belong to (table below). |
| `lib/` | Logic without UI: data loading, accounts, bookings, money, search, emails, server helpers (table below). |
| `lib/store/` | The app-wide state, one hook per subject (table below). |
| `supabase/migrations/` | The database schema, in order. Never edit a pushed migration: add a new one. |
| `supabase/checks/` | Plain-SQL checks of the database rules. |
| `supabase/functions/` | Supabase Edge Functions (Deno), deployed to Supabase, not Netlify: `didit-create-session` (starts an identity check) and `didit-webhook` (Didit's result → `identity_verifications`). Steps in `docs/identity-verification.md`. |
| `tests/` | Unit tests of the pure logic (`npm test`). |
| `tools/db-test/` | Runs migrations + seed + checks on a throwaway local Postgres (`npm test` inside it). |
| `tools/local-env/` | The separate local copy of the site: Docker database + dev server (`node tools/local-env/dev.mjs`) |
| `tools/style-check/` | Before/after style snapshots, to prove a CSS or component refactor changed nothing on screen; `ALIGN=1` also lists icon/text that is not centred (`align-check.mjs`). |
| `tools/localities/` | Rebuilds `lib/localities.json` (all Israeli localities). |
| `docs/` | Step-by-step guides for the owner (Supabase, accounts, Google sign-in, deploy). |
| `legacy/` | The original static prototype. Not part of the app. |

### Components by area

| Folder | What is in it |
| --- | --- |
| `layout/` | Header, Footer, phone bottom bar (BottomNav), the site-wide dialogs mount (Dialogs), Toast (one line, an icon by kind: ok / fav / err), location banner, ScrollKeeper |
| `ui/` | Building blocks used everywhere: Modal, Icon (+ generated `icon-defs.ts`), ConfirmDialog, DatePicker, Skeletons, ScrollButton, StarRating (stars filled to a rating), BadgeChips (owner and renter badge chips) |
| `home/` | Hero search, Categories, Faq, LocationBox (the place type-ahead) |
| `listings/` | Results (carousels / grid, and "עוד דברים שאולי יעניינו אותך" after search results), Card, MoreFilters ("מסננים נוספים"), MapView, RecentSearches ("חיפושים אחרונים" under an empty search box) |
| `item/` | ItemPage and its parts: Gallery, OwnerCard, Reviews (+ `useItemReviews`), ItemRails (similar / rented together / owner's items, all as Cards), BookingCard + BookBar (+ `useBookingRequest`: dates, busy days, fees with the third-rental rate; `needsId` for the one-time ID check line under the price, shown signed out or until `my_identity()` says verified; and `useAgain` for "להזמין שוב" = `?again=<days>`), RequestDialog (rebook: "בחירת תאריכים אחרים" opens the page's date picker), ShareDialog, MineCard (the page of my own item: no booking, links to edit it). Also OwnerPage (`/owner/[key]`). |
| `auth/` | AuthDialogs (sign-in + the dialog frame), SignUp, ResetPassword, Turnstile (the Cloudflare "are you a person" box; shows nothing until the site key is set), PasswordInput, GoogleButton, GateDialog ("יש להתחבר קודם"), CompleteProfileDialog (new Google accounts) |
| `account/` | AccountArea (the `/account` frame), AccountOverview, RenterRecord (my record and badges as a renter, on the overview and the phone menu), AccountChats, AccountFavorites, AccountDetails, DeleteAccount (button + popup), AvatarPicker, MyItemsPage ("המודעות שלי" = OwnerTotals: money + badges, DemandNearYou: searches nearby, MyItems: one card per listing, EditItemDialog: "עריכת פריט" + EditPhotos (photos/videos of a published listing) + BlockedDates; `?edit=<id>` opens it; data from `useOwnerInsights`), SidePanel (bell / favourites panel) |
| `booking/` | BookingsPage (list) + BookingCard (one rental card: chips for dates / other request / renter record, note, one status bar, buttons) + `useMine` + `useRenterRecords` (the renter's record on owner rows and the booking header); BookingPage (one booking) with NextStep (+ ApproveDialog: the owner agrees to the rental terms before approving; PickedUp while the item is with the renter, links to the return documentation), Chat, PayDialog, ContactCard, Completed (rating + start photos to compare), BookingDetails, PayCard ("העברתי"/"קיבלתי" for the direct payment); StartPhotos (the photos from the start of the rental); EventPopup (site-wide big popups for booking events, rules in `lib/booking-events.ts`); BookingBits (shared small pieces, RoleTag) |
| `handover/` | Handover and return documentation (`/bookings/[id]/pickup`): HandoverPage → HandoverView (both sides' reports, ReportCard: approve / dispute / reopen) and Wizard (4 steps, draft kept in localStorage: StepPhotos with Capture + VideoRecorder + ShotGrid via `useShots`; MediaThumb = thumbnail that opens the photo/video full size in a dialog on our site, also used by booking/StartPhotos, StepCheck, StepNote, StepSend); TermsCard (the rental terms, with the "I agree" Tick at request and approval); Tick (big checkbox) |
| `publish/` | PublishDialog (form + checks), PriceEstimate (similar real listings nearby and an income estimate from their real rentals, labelled as an estimate), MediaPicker (photos/videos), `publishItem.ts` (the database writes), PublishTips (three tips shown before the publish button), Published (the "הפריט באוויר" screen), AddressFields ("כתובת לאיסוף": CityBox, then StreetBox = street suggestions of the chosen locality from `public/streets/`, built by `tools/streets/build.mjs`, then the house number) |
| `report/` | ReportButton: the quiet "דיווח" link + dialog (reasons, optional text) on the item page, a profile and a booking's details; calls `lib/report.ts` → `report_content()` in the database; staff read the reports in `/admin/reports` (`components/admin/Reports.tsx`) |
| `info/` | GuideDialog ("איך זה עובד"), LegalDialog (the frame) + LegalTexts (the texts and company details) |
| `admin/` | The staff area (`/admin`), its own design (`app/admin/admin.css`); DataTable is its sortable/filterable table; HandoverMedia = the handover photos with who/when/where (never shown to users) |
| `identity/` | Identity verification (Didit) before the first rental: IdentityStep (shown in RequestDialog and ApproveDialog instead of the send / approve button; prepares the Didit session as soon as it shows so the tap opens at once; shows success on Didit's "Approved" hint; on the database's approval the dialog carries on in place), DiditFrame (the check itself in a frame over the page; Didit's own page as fallback), IdentityWhy (what it is and why, shared), IdentityDialog (site-wide "צריך לאמת זהות" popup, opened by `toast` on the database's refusal, like the sign-in GateDialog), VerifiedDialog ("הזהות אומתה בהצלחה" once back), `useIdentity` (asks `my_identity()`), VerifyDone (`/verify/done`: approved → straight back to the page) |

### lib/

| File | What is in it |
| --- | --- |
| `data.ts` | Types, regions, categories, demo items (mirror of the reference data and seed) |
| `items.ts` | The Supabase browser client and loading the listings (`search_items`), demo fallback |
| `search.ts` | Which listings match the search and in what order (pure, tested) |
| `related.ts` | What a listing is (concepts, synonyms) and what goes with it |
| `money.ts` | Fees and prices for display (mirror of `compute_fees`, tested; `feeRate`: 5% on every third rental from the same owner) |
| `geo.ts`, `localities.json` | Distances; all Israeli localities |
| `photos.ts`, `reviews.ts` | Demo photos and demo reviews; which listings are demos |
| `reviews-db.ts` | Real reviews from the database (of an item, or about a person as owner and renter) and the average rating a person gave (`loadGivenRatings`, from 5 ratings) |
| `item-media.ts` | Photos/videos of a published listing: load, then save (upload new, delete removed, order) |
| `item-edit.ts` | "עריכת פריט": saving a listing's details and its blocked dates (`availability_blocks`) |
| `handover.ts` | Handover rules shared by the screens: limits (5 photos + 1 video), the checklists, the rental terms text, calls to `submit_handover` / `answer_handover` / `reopen_handover` |
| `handover-queue.ts` | Photos and videos saved in the browser (IndexedDB `4rent-handover`) until they upload, so no signal loses nothing |
| `handover-media.ts`, `live-photo.ts` | Handover and return photos (private bucket): load, add, remove; live-only check, shrinking; time and place saved with each photo, never shown to users |
| `old-stamp.ts` | cuts the dark time/place band off handover photos taken before 2026-12-06 18:16 UTC (it was drawn into the pixels) when they are shown |
| `booking-events.ts` | Which booking changes get a big popup, and their texts (pure, tested) |
| `media.ts` | Picked photos/videos: size limits, shrinking before upload |
| `photo-sizes.ts`, `upload-photo.ts` | Listing photos saved in 3 sizes (full `.v.jpg` + `.v480` / `.v960`); `sizedPhoto()` picks the file for a slot; old photos without the marker are shown as they are |
| `account.ts` | Sign-up, sign-in, reset, profile (browser side) |
| `booking.ts` | Booking types, labels and date formats shared by pages and server (`isoDay`: a date as YYYY-MM-DD) |
| `bookings-client.ts` | Browser calls to the booking API routes |
| `booking-server.ts`, `server.ts` | Server-only helpers for the API routes (service role, rate limits kept in the database, booking emails) |
| `mail.ts`, `email-templates.ts` | Sending email (once per event, logged) and every email's text (incl. `bookedMeanwhile`: a waiting request declined because another was approved, sent by `mailAutoDeclined`) |
| `admin-client.ts`, `admin-server.ts`, `admin-types.ts`, `finance-xlsx.ts`, `admin-sample.ts` | The staff area: browser cache, server actions, shapes, Excel export, local sample data |
| `errors.ts` | `errorText()`: the message to show when something failed |
| `identity.ts` | Identity verification: `loadIdentity()` (`my_identity()`), `createIdentityCheck()` (edge function `didit-create-session` → the session link), `waitForIdentity()` (asks often until the webhook's result arrives), `startIdentityCheck()` (fallback: to Didit's own page) |
| `identity-alerts.ts` | Staff email (ADMIN_EMAIL) when an ID check waits for manual approval because the ID number is already registered to another user: the reason, the last 4 digits, a button to the user's admin card; once per user and Didit session |
| `account-delete-server.ts` | Delete / restore / erase an account (the database functions of migration 35) |
| `didit-messages.ts` | What Didit's frame posts to our page, read into DiditFrame's actions; `embeddedUrl()`; `completedStatus()` (Didit's result hint) |
| `badges.ts` | Owner and renter badges, earned only from rentals through the site, the next one to aim for, and the one-line renter record for owners (pure, tested) |
| `demand.ts` | Searches near an owner merged by concept; price and income hints from similar real (non-demo) listings nearby (pure, tested) |
| `offensive.ts` | `isOffensive(text)`: the list of offensive words; such searches are left out of "מה מחפשים באזור שלך" (still logged) |
| `insights.ts` | Loading the owner insights (migration 20) and logging searches |
| `renter.ts` | Loading renter records (`renter_records`): renters who asked me, and my own record |
| `note-text.ts` | The bell's one short line per notification (maps the database texts) |
| `hebrew.ts` | Hebrew wording helpers (`itemsText`: "פריט אחד" / "3 פריטים") |
| `scroll.ts` | Scrolling the page (window on computers, `<body>` on phones) |
| `useLoop.ts` | The endless carousel hook |
| `sample.ts` | `?me=sample`: a made-up signed-in account for local development |

### lib/store/

| File | What is in it |
| --- | --- |
| `index.tsx` | `StoreProvider` / `useStore()`: puts the hooks together, holds the listings, "back to home" |
| `useSearch.ts` | The search state and its result lists (rules in `lib/search.ts`) |
| `useSearchLog.ts` | Logs each distinct search once (no user id) for "מה מחפשים באזור שלך" |
| `useRecentSearches.ts` | "חיפושים אחרונים": the person's last searches, in this browser per account |
| `useHandledNotes.ts` | which "waiting for you" bell notifications are done (clicked, or the booking moved on): they turn white |
| `useAccount.ts` | The signed-in account, profile photo, `requireLogin` ("sign in first, then do it") |
| `useFavorites.ts` | The hearts |
| `useInbox.ts` | The bell, unread chats, my bookings and finished rentals not rated yet (`rateDue`), live |
| `useLocation.ts` | The device location ("קרוב אליי") |
| `useDialogs.ts` | Which site-wide dialog is open, and the toast |
| `storage.ts` | Safe localStorage helpers |

## Database (`supabase/migrations/`)

| Table | What it holds |
| --- | --- |
| `profiles` | Public part of each account: first name, city, photo, rating, verified/suspended, is_admin |
| `profile_private` | Private part (owner only): username, last name, phone, terms, marketing |
| `items` | Listings: title, category, price per day/week, week price, deposit, status, views |
| `item_private` | Pickup address (revealed to the renter only after payment) |
| `item_photos` | Listing photos/videos (bucket `item-photos`), first = card photo |
| `item_view_days` | Views per item per day ("נצפה X פעמים השבוע") |
| `availability_blocks` | Dates the owner blocked |
| `categories`, `regions`, `cities` | Reference data (categories, regions, all 1,315 localities) |
| `bookings` | Rental requests and their status, prices and fees (changed only by `booking_transition`) |
| `booking_messages` | Chat messages (masked until paid) |
| `booking_media` | Handover/return photos and videos (bucket `handover`) + time, place, accuracy |
| `handover_reports` | Each side's pickup / return report and the other side's answer |
| `payments` | Reservation-fee payments and refunds (server only) |
| `reviews` | Mutual ratings after a rental |
| `favorites` | Hearts |
| `notifications` | The bell |
| `notification_prefs`, `notification_log` | Per-user channel choices; every email sent (once per event) |
| `identity_verifications` | Each user's identity check status (Didit); the user reads only their own |
| `identity_documents`, `identity_review_queue`, `verification_test_users` | ID numbers (one per user, server only), duplicates waiting for staff, test users who may reuse an ID |
| `identity_exempt` | Users staff let rent without verifying (admin user card; quiet, never shown on the site) |
| `deleted_accounts` | Past users: their email, phone and listings kept for a restore (server only; migration 35) |
| `identity_gate` | One switch: `enforce` (off until launch) makes renting need a verified identity (trigger `bookings_identity_gate`) |
| `search_alerts` | "קבלו התראה כשיתפרסם" |
| `search_log` | Anonymous searches (90 days) for owner demand insights |
| `rate_limits` | Tries counted per key for sign-in, reset, booking requests (`rate_hit()`, service role only; migration 26) |
| `reports` | Users' reports of listings |
| `admin_log`, `admin_notes`, `admin_handled` | Staff: action log, internal notes, cases marked handled (server only) |

**Functions the site calls** (security definer, the rules live here): `search_items`,
`create_booking`, `booking_transition`, `my_bookings`, `get_booking_contact`, `prepare_message`,
`mark_booking_read`, `mark_owner_payment`, `submit_handover` / `answer_handover` / `reopen_handover`,
`item_is_busy` / `item_busy_ranges` / `busy_item_ids`, `increment_item_views`, `username_available`,
`renter_records`, `renter_loyalty`, `owner_demand` / `owner_item_stats` / `owner_summary`, `log_search`,
`admin_users` / `admin_items` / `admin_bookings` / `admin_jobs` (service role).
**Internal**: `compute_fees` and `booking_price` (money), `rentals_between` (every third rental),
`run_booking_jobs` (cron: `expire_overdue_bookings` + `settle_overdue_handovers`), `notify_user` and the
`notify_*` triggers (bell rows), `guard_item` (who may publish), `handle_new_user` (sign-up),
`mask_contacts` (hide phones/emails before payment).

## How a few things work end to end

**Search.** The visitor's choices live in `lib/store/useSearch.ts`; the rules (word forms,
synonyms, one typo, category guessing, filters, order, "related") are pure functions in
`lib/search.ts`, covered by `tests/search.test.ts`. Concepts and synonyms: `lib/related.ts`.

**Accounts.** `lib/account.ts` (browser) signs up with email + password and a 6-digit code,
or with Google (`/auth/callback`). Sign-up goes through `app/api/auth/sign-up` (rate-limited; sign-up and password reset check the Turnstile token in `lib/turnstile.ts` when `TURNSTILE_SECRET_KEY` is set). Sign-in by email goes through `app/api/auth/sign-in`
(so tries can be limited). `useStore().user` is the account.

**Publishing.** `components/publish/publishItem.ts` inserts a draft, uploads media, then
sets it active; `app/api/items/published` emails the staff and rebuilds the home page.

**Booking.** Item page (`useBookingRequest`) → `RequestDialog` → `app/api/bookings`
(create_booking + email) → owner answers on the booking page → `app/api/bookings/[id]/status`
→ payment of the reservation fees, "דמי שריון" (`/pay`, test mode for now) → contact details revealed →
handover documentation by both sides (`handover_reports`; approved by the other side or after 24 h) → picked_up → return documentation → completed → reviews. Status changes only through the SQL function
`booking_transition()`.

**Identity.** Before the first rental (renter: sending a request; owner: approving one) the
dialog asks `my_identity()`; if needed it shows IdentityStep → edge function `didit-create-session` →
Didit's flow in a frame inside the dialog (DiditFrame) → on Didit's "completed" the page asks `my_identity()`
until the webhook's result is in, and the dialog carries on. If the frame can't run (camera, load), Didit's own page → `/verify/done`. Didit's result comes by webhook (`didit-webhook`): a new ID number
→ approved; an ID number another account has → `identity_review_queue` (staff: `approve_duplicate_identity`
/ `reject_duplicate_identity`, from the admin user card or SQL). Staff can exempt a user quietly
(`identity_exempt`; `is_identity_verified` counts it). The admin users list has an ID-check column. The trigger `bookings_identity_gate` enforces it in the database
once `identity_gate.enforce` is on.

**Emails.** Templates are pure functions in `lib/email-templates.ts`; `lib/mail.ts` sends and
logs each one once (`notification_log`).

## Styles

`app/globals.css` imports the files in `app/styles/` in a fixed order; later files may rely on
earlier ones, so keep the order. Each area's rules are in ONE file, desktop first, then that
area's phone rules. To change how something looks, find its class in the matching file; do not
add an override at the end of another file. The staff area has its own `app/admin/admin.css`.
Newer area files: `my-items.css` ("המודעות שלי" cards, blocked dates), `handover.css` (handover and
return documentation, camera, start photos, terms card), `popup.css` (the big booking popups), `identity.css` (the identity step, the check's frame and `/verify/done`).

Global gotcha: `svg { width: 22px }` applies to every SVG; give special SVGs explicit sizes.

## Checks before pushing

```
npm run typecheck
npm test                  # unit tests (fees, weekly price, search)
npm run build
```
After a CSS or layout refactor: `npm run style:snapshot before` on the old code, then
`npm run style:snapshot after` and `npm run style:compare before after` (no differences = no
visual change). Database changes: `cd tools/db-test && npm test`.
