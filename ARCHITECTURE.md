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
| `tests/` | Unit tests of the pure logic (`npm test`). |
| `tools/db-test/` | Runs migrations + seed + checks on a throwaway local Postgres (`npm test` inside it). |
| `tools/style-check/` | Before/after style snapshots, to prove a CSS or component refactor changed nothing on screen; `ALIGN=1` also lists icon/text that is not centred (`align-check.mjs`). |
| `tools/localities/` | Rebuilds `lib/localities.json` (all Israeli localities). |
| `docs/` | Step-by-step guides for the owner (Supabase, accounts, Google sign-in, deploy). |
| `legacy/` | The original static prototype. Not part of the app. |

### Components by area

| Folder | What is in it |
| --- | --- |
| `layout/` | Header, Footer, phone bottom bar (BottomNav), the site-wide dialogs mount (Dialogs), Toast (one line, an icon by kind: ok / fav / err), location banner, ScrollKeeper |
| `ui/` | Building blocks used everywhere: Modal, Icon (+ generated `icon-defs.ts`), ConfirmDialog, DatePicker, Skeletons, ScrollButton, BadgeChips (owner and renter badge chips) |
| `home/` | Hero search, Categories, Faq, LocationBox (the place type-ahead) |
| `listings/` | Results (carousels / grid, and "עוד דברים שאולי יעניינו אותך" after search results), Card, MoreFilters ("מסננים נוספים"), MapView, RecentSearches ("חיפושים אחרונים" under an empty search box), TitleSuggest (names of items on the site while typing a search, `lib/suggest.ts`) |
| `item/` | ItemPage and its parts: Gallery, OwnerCard, Reviews (+ `useItemReviews`), ItemRails (similar / rented together / owner's items), BookingCard + BookBar (+ `useBookingRequest`: dates, busy days, fees with the third-rental rate; and `useAgain` for "להזמין שוב" = `?again=<days>`), WhyHere (what booking through 4Rent gives), RequestDialog (rebook: "בחירת תאריכים אחרים" opens the page's date picker), ShareDialog, MineCard (the page of my own item: no booking, links to edit it). Also OwnerPage (`/owner/[key]`). |
| `auth/` | AuthDialogs (sign-in + the dialog frame), SignUp, ResetPassword, PasswordInput, GoogleButton, GateDialog ("יש להתחבר קודם"), CompleteProfileDialog (new Google accounts) |
| `account/` | AccountArea (the `/account` frame), AccountOverview, RenterRecord (my record and badges as a renter, on the overview and the phone menu), AccountChats, AccountFavorites, AccountDetails, AvatarPicker, MyItemsPage ("המודעות שלי" = OwnerTotals: money + badges, DemandNearYou: searches nearby, MyItems: one card per listing, EditItemDialog: "עריכת פריט" + BlockedDates; `?edit=<id>` opens it; data from `useOwnerInsights`), SidePanel (bell / favourites panel) |
| `booking/` | BookingsPage (list) + `useMine` + `useRenterRecords` (the renter's record on owner rows and the booking header); BookingPage (one booking) with NextStep (+ ApproveDialog: the owner agrees to the rental terms before approving; PickedUp while the item is with the renter, links to the return documentation), Chat, PayDialog, ContactCard, Completed (rating + start photos to compare), BookingDetails, PayCard ("העברתי"/"קיבלתי" for the direct payment); StartPhotos (the photos from the start of the rental); EventPopup (site-wide big popups for booking events, rules in `lib/booking-events.ts`); BookingBits (shared small pieces, RoleTag) |
| `handover/` | Handover and return documentation (`/bookings/[id]/pickup`): HandoverPage → HandoverView (both sides' reports, ReportCard: approve / dispute / reopen) and Wizard (4 steps, draft kept in localStorage: StepPhotos with Capture + VideoRecorder + ShotGrid via `useShots`, StepCheck, StepNote, StepSend); TermsCard (the rental terms, with the "I agree" Tick at request and approval); Tick (big checkbox) |
| `publish/` | PublishDialog (form + checks), PriceEstimate (similar real listings nearby and an income estimate from their real rentals, labelled as an estimate), MediaPicker (photos/videos), `publishItem.ts` (the database writes), Published (the "הפריט באוויר" screen), AddressFields ("כתובת לאיסוף": CityBox, then StreetBox = street suggestions of the chosen locality from `public/streets/`, built by `tools/streets/build.mjs`, then the house number) |
| `info/` | GuideDialog ("איך זה עובד"), LegalDialog (the frame) + LegalTexts (the texts and company details) |
| `admin/` | The staff area (`/admin`), its own design (`app/admin/admin.css`); DataTable is its sortable/filterable table |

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
| `reviews-db.ts` | Real reviews from the database (of an item, or about a person as owner and renter) |
| `item-edit.ts` | "עריכת פריט": saving a listing's details and its blocked dates (`availability_blocks`) |
| `handover.ts` | Handover rules shared by the screens: limits (5 photos + 1 video), the checklists, the rental terms text, calls to `submit_handover` / `answer_handover` / `reopen_handover` |
| `handover-queue.ts` | Photos and videos saved in the browser (IndexedDB `4rent-handover`) until they upload, so no signal loses nothing |
| `handover-media.ts`, `live-photo.ts` | Handover and return photos (private bucket): load, add, remove; live-only check and the date/time/place stamp |
| `booking-events.ts` | Which booking changes get a big popup, and their texts (pure, tested) |
| `suggest.ts` | Search suggestions from item names (pure, tested) |
| `media.ts` | Picked photos/videos: size limits, shrinking before upload |
| `account.ts` | Sign-up, sign-in, reset, profile (browser side) |
| `booking.ts` | Booking types, labels and date formats shared by pages and server (`isoDay`: a date as YYYY-MM-DD) |
| `bookings-client.ts` | Browser calls to the booking API routes |
| `booking-server.ts`, `server.ts` | Server-only helpers for the API routes (service role, rate limits, booking emails) |
| `mail.ts`, `email-templates.ts` | Sending email (once per event, logged) and every email's text |
| `admin-client.ts`, `admin-server.ts`, `admin-types.ts`, `finance-xlsx.ts`, `admin-sample.ts` | The staff area: browser cache, server actions, shapes, Excel export, local sample data |
| `errors.ts` | `errorText()`: the message to show when something failed |
| `badges.ts` | Owner and renter badges, earned only from rentals through the site, the next one to aim for, and the one-line renter record for owners (pure, tested) |
| `demand.ts` | Searches near an owner merged by concept; price and income hints from similar real (non-demo) listings nearby (pure, tested) |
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
| `useAccount.ts` | The signed-in account, profile photo, `requireLogin` ("sign in first, then do it") |
| `useFavorites.ts` | The hearts |
| `useInbox.ts` | The bell, unread chats, my bookings and finished rentals not rated yet (`rateDue`), live |
| `useLocation.ts` | The device location ("קרוב אליי") |
| `useDialogs.ts` | Which site-wide dialog is open, and the toast |
| `storage.ts` | Safe localStorage helpers |

## How a few things work end to end

**Search.** The visitor's choices live in `lib/store/useSearch.ts`; the rules (word forms,
synonyms, one typo, category guessing, filters, order, "related") are pure functions in
`lib/search.ts`, covered by `tests/search.test.ts`. Concepts and synonyms: `lib/related.ts`.

**Accounts.** `lib/account.ts` (browser) signs up with email + password and a 6-digit code,
or with Google (`/auth/callback`). Sign-in by username goes through `app/api/auth/sign-in`
(the username → email lookup needs the service role). `useStore().user` is the account.

**Publishing.** `components/publish/publishItem.ts` inserts a draft, uploads media, then
sets it active; `app/api/items/published` emails the staff and rebuilds the home page.

**Booking.** Item page (`useBookingRequest`) → `RequestDialog` → `app/api/bookings`
(create_booking + email) → owner answers on the booking page → `app/api/bookings/[id]/status`
→ payment of the operating fees (`/pay`, test mode for now) → contact details revealed →
handover documentation by both sides (`handover_reports`; approved by the other side or after 24 h) → picked_up → return documentation → completed → reviews. Status changes only through the SQL function
`booking_transition()`.

**Emails.** Templates are pure functions in `lib/email-templates.ts`; `lib/mail.ts` sends and
logs each one once (`notification_log`).

## Styles

`app/globals.css` imports the files in `app/styles/` in a fixed order; later files may rely on
earlier ones, so keep the order. Each area's rules are in ONE file, desktop first, then that
area's phone rules. To change how something looks, find its class in the matching file; do not
add an override at the end of another file. The staff area has its own `app/admin/admin.css`.
Newer area files: `my-items.css` ("המודעות שלי" cards, blocked dates), `handover.css` (handover and
return documentation, camera, start photos, terms card), `popup.css` (the big booking popups).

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
