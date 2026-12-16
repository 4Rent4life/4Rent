// Security headers sent with every page (used by next.config.ts).
//
// What each one does, in plain words:
// - Strict-Transport-Security: the browser only talks to the site over https.
// - X-Content-Type-Options: the browser trusts the declared file type, so an uploaded file can't pass as a script.
// - Referrer-Policy: other sites learn only that the visit came from 4Rent, not which page.
// - Permissions-Policy: camera, microphone and location are allowed for the site itself, and camera
//   and microphone also for Didit's identity check, which runs in a frame inside our page.
// - Content-Security-Policy-Report-Only: lists where the page may load things from. In
//   "report only" the browser logs a console warning for anything outside the list but blocks
//   nothing, so a missing source cannot break the site. To enforce it, rename the header
//   `Content-Security-Policy-Report-Only` to `Content-Security-Policy` below once the console of
//   the main screens (home, item, map, sign-in with Google, publish, handover) shows no warnings.
//   `frame-ancestors` (no other site may show 4Rent inside a frame) is enforced from the start
//   through X-Frame-Options, because that part has no cost.
//
// The inline scripts Next.js writes into every page (and layout.tsx / Icon.tsx) are why
// script-src still has 'unsafe-inline'. Moving to per-request nonces is a later step.

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseHost = supabase ? new URL(supabase).host : '*.supabase.co';

const csp = [
  "default-src 'self'",
  // challenges.cloudflare.com: the "are you a person" box on sign-up (Turnstile)
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  // verify.didit.me: the identity check, shown in a frame over the page (DiditFrame)
  "frame-src https://challenges.cloudflare.com https://verify.didit.me",
  "style-src 'self' 'unsafe-inline'",
  // photos: our storage, the demo photos, map tiles
  `img-src 'self' data: blob: https://${supabaseHost} https://images.unsplash.com https://picsum.photos https://tiles.openfreemap.org https://*.tile.openstreetmap.org`,
  "media-src 'self' blob: https://" + supabaseHost,
  "font-src 'self' data: https://tiles.openfreemap.org",
  // API, realtime (websocket) and the map's style and tiles
  `connect-src 'self' https://${supabaseHost} wss://${supabaseHost} https://tiles.openfreemap.org`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self "https://verify.didit.me"), microphone=(self "https://verify.didit.me"), geolocation=(self)' },
  { key: 'Content-Security-Policy-Report-Only', value: csp },
];
