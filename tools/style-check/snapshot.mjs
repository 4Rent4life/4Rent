// Style snapshot: opens every page and the main dialogs at desktop and phone sizes
// and records, for every element, its box (position, size) and its computed styles.
// Used to prove a refactor changed nothing visible: take a snapshot before, one after,
// then compare them with compare.mjs.
//
//   node tools/style-check/snapshot.mjs <name> [baseUrl]     (dev server must be running)
//   node tools/style-check/compare.mjs <before> <after>
//
// Optional: MATCH_SELECTORS=<json file with a list of CSS selectors> also records, per state,
// which elements each selector matches (out/<name>-matches.json). Used when moving CSS rules
// around, to know which rules ever style the same element (only then can their order matter).
//
// Snapshots go to tools/style-check/out/<name>.json (gitignored). Uses the installed
// Chrome through playwright-core, so no browser is downloaded.
import { chromium } from 'playwright-core';
import { alignCheck } from './align-check.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? 'snapshot';
const base = process.argv[3] ?? 'http://localhost:3000';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// The styles worth comparing: everything that changes how an element looks or where it sits.
const PROPS = [
  'display', 'position', 'top', 'right', 'bottom', 'left', 'inset-inline-start', 'z-index', 'float',
  'box-sizing', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
  'outline-style', 'outline-width', 'outline-color', 'outline-offset',
  'color', 'background-color', 'background-image', 'background-size', 'background-position', 'opacity', 'box-shadow',
  'filter', 'backdrop-filter', 'mix-blend-mode', 'visibility', 'clip-path', 'mask-image',
  'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align',
  'text-decoration-line', 'text-transform', 'white-space', 'word-break', 'overflow-wrap', 'text-overflow',
  'direction', 'unicode-bidi', 'vertical-align', 'list-style-type', 'font-variant-numeric',
  'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'order',
  'justify-content', 'align-items', 'align-self', 'align-content', 'justify-items', 'justify-self',
  'grid-template-columns', 'grid-template-rows', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end', 'grid-auto-flow',
  'row-gap', 'column-gap', 'overflow-x', 'overflow-y', 'scroll-snap-type', 'scroll-snap-align', 'overscroll-behavior-y',
  'transform', 'transform-origin', 'transition-property', 'transition-duration', 'animation-name', 'animation-duration',
  'cursor', 'pointer-events', 'user-select', 'touch-action', 'object-fit', 'object-position', 'aspect-ratio',
  'fill', 'stroke', 'stroke-width', 'content', 'inset', 'isolation', 'will-change', 'contain', 'container-type',
  'accent-color', 'caret-color', 'appearance', 'resize', 'scrollbar-width', 'text-wrap-mode', 'text-wrap-style', 'hyphens',
];

const desktop = { viewport: { width: 1280, height: 800 } };
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const tablet = { viewport: { width: 820, height: 1100 } };

// clicks the first VISIBLE match (phones hide the header buttons and use the bottom bar)
const click = sel => async p => { await p.locator(`${sel} >> visible=true`).first().click(); await p.waitForTimeout(700); };
const clickText = (t, scope = 'body') => async p => { await p.locator(scope).getByText(t, { exact: true }).first().click(); await p.waitForTimeout(700); };

// [key, url, action?]. me=sample / me=google / sample=1 are development-only sample data.
const STATES = [
  ['home', '/'],
  ['home-signed-in', '/?me=sample'],
  ['auth-in', '/', click('.login-btn, .bnav-item:last-child')],
  ['auth-up', '/', async p => { await click('.login-btn, .bnav-item:last-child')(p); await p.getByRole('tab', { name: 'הרשמה' }).click(); await p.waitForTimeout(500); }],
  ['guide', '/', click('.how-btn, .hero-how')],
  ['publish', '/?me=sample', click('.publish-btn, .bnav-add')],
  // phones show "מסננים נוספים" only in the results bar: pick a category first
  ['filters', '/', async p => {
    if (!(await p.locator('.more-trigger >> visible=true').count())) await click('.cat:not(.is-active)')(p);
    await click('.more-trigger')(p);
  }],
  ['notes', '/?me=sample', click('button[aria-label^="התראות"], .bnav-item:has-text("התראות")')],
  ['legal', '/', clickText('תקנון', 'footer')],
  ['google-finish', '/?me=google'],
  ['item', '@item'],
  ['item-signed-in', '@item?me=sample'],
  ['owner', '@owner'],
  ['account', '/account?me=sample'],
  ['account-bookings', '/account/bookings?me=sample'],
  ['account-chats', '/account/chats?me=sample'],
  ['account-items', '/account/items?me=sample'],
  ['account-favorites', '/account/favorites?me=sample'],
  ['account-details', '/account/details?me=sample'],
  ['booking-approved', '/bookings/9001?me=sample'],
  ['booking-requested', '/bookings/9002?me=sample'],
  ['booking-paid', '/bookings/9003?me=sample'],
  ['booking-picked', '/bookings/9004?me=sample'],
  ['pickup', '/dev/pickup?me=sample'],
  ['admin', '/admin?sample=1'],
  ['admin-users', '/admin/users?sample=1'],
  ['admin-items', '/admin/items?sample=1'],
  ['admin-bookings', '/admin/bookings?sample=1'],
  ['admin-finance', '/admin/finance?sample=1'],
  ['admin-emails', '/admin/emails?sample=1'],
  ['admin-log', '/admin/log?sample=1'],
  // screens that only show after a few steps (date picker, map, share, "sign in first", ...)
  ['dates', '/', async p => {
    await click('.date-trigger')(p);
    await click('.dp-day:not([aria-disabled="true"]) >> nth=3')(p);
    await click('.dp-day:not([aria-disabled="true"]) >> nth=7')(p);
  }],
  ['dates-open', '/', click('.date-trigger')],
  ['map', '/', async p => { await click('.cat:not(.is-active)')(p); await click('.vt-btn >> nth=1')(p); await p.waitForTimeout(1500); }],
  ['map-pop', '/', async p => {
    await click('.cat:not(.is-active)')(p); await click('.vt-btn >> nth=1')(p); await p.waitForTimeout(1500);
    await click('.pin')(p);
  }],
  ['share', '@item', click('.pill-btn:has-text("שיתוף")')],
  ['gate', '/', click('.card .fav')],
  ['loc', '/', async p => { await p.locator('#region >> visible=true').first().fill('תל'); await p.waitForTimeout(900); }],
  ['few', '/', async p => {
    await p.locator('#q >> visible=true').first().fill('זזזזזז');
    await click('.search-btn')(p); await p.waitForTimeout(800);
  }],
  ['favs', '/?me=sample', click('button[aria-label^="פריטים שאהבתי"]')],
  ['callback-cancelled', '/auth/callback?error=access_denied'],
  ['not-found', '/no-such-page'],
];

async function dump(page) {
  return page.evaluate(PROPS => {
    const skip = el => el.closest('.leaflet-tile-pane, .leaflet-control-attribution, .maplibregl-map, iframe, nextjs-portal, [data-nextjs-toast]');
    const key = el => {
      const parts = [];
      for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
        let i = 1;
        for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName) i++;
        parts.unshift(`${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}:${i}`);
      }
      return parts.join('>');
    };
    const out = {};
    const all = [document.documentElement, ...document.querySelectorAll('body, body *')];
    for (const el of all) {
      if (skip(el) || el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'LINK') continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const row = { box: [r.x, r.y, r.width, r.height].map(n => Math.round(n)).join(',') };
      for (const p of PROPS) row[p] = cs.getPropertyValue(p);
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        const c = ps.getPropertyValue('content');
        if (c && c !== 'none' && c !== 'normal') row[pseudo] = PROPS.map(p => ps.getPropertyValue(p)).join('|');
      }
      out[key(el)] = row;
    }
    return out;
  }, PROPS);
}

fs.mkdirSync(path.join(here, 'out', name), { recursive: true });
const result = {};
let itemUrl = null, ownerUrl = null;
const MATCH = process.env.MATCH_SELECTORS ? JSON.parse(fs.readFileSync(process.env.MATCH_SELECTORS, 'utf8')) : null;
const matches = {};
// Optional: ONLY=phone/auth-in,phone/filters runs just those states (to redo a few)
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
// Optional: ALIGN=1 also lists icons/text that are not centred (align-check.mjs) in out/<name>-align.txt
const ALIGN = process.env.ALIGN === '1';
const aligned = {};
// hover/focus/etc. and pseudo-elements are removed, so a selector matches every element it
// could ever style (a wider match only makes the check more careful)
const STATEFUL = /::?(hover|focus-visible|focus-within|focus|active|visited|disabled|checked|placeholder|before|after|backdrop|-webkit-[\w-]+|marker|selection)(?![\w-])/g;
async function matchIn(page) {
  return page.evaluate(([sels, re]) => {
    const all = [document.documentElement, ...document.querySelectorAll('body, body *')];
    const index = new Map(all.map((el, i) => [el, i]));
    const out = {};
    for (const s of sels) {
      const plain = s.replace(new RegExp(re, 'g'), '').replace(/:not\(\s*\)/g, '').trim() || '*';
      try { out[s] = [...document.querySelectorAll(plain)].map(el => index.get(el)).filter(i => i !== undefined); }
      catch { out[s] = 'invalid'; }
    }
    return out;
  }, [MATCH, STATEFUL.source]);
}
const browser = await chromium.launch({ executablePath: CHROME });
{
  const p = await browser.newPage();
  await p.route('**/rpc/increment_item_views**', r => r.fulfill({ status: 204, body: '' }));
  await p.goto(base + '/', { waitUntil: 'networkidle', timeout: 90000 });
  await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
  // the item page of the first card (cards open by click, they are not links); retried while the page hydrates
  for (let i = 0; i < 4 && !/\/item\//.test(p.url()); i++) {
    await p.waitForTimeout(1500);
    await p.locator('.card >> visible=true').first().click();
    await p.waitForURL(/\/item\//, { timeout: 15000 }).catch(() => {});
  }
  itemUrl = new URL(p.url()).pathname;
  await p.close();
}

try {
  for (const [vpName, vp] of [['desktop', desktop], ['phone', phone], ['tablet', tablet]]) {
    for (const [key, rawUrl, action] of STATES) {
      if (ONLY && !ONLY.includes(`${vpName}/${key}`)) continue;
      if (vpName === 'tablet' && !['home', 'item', 'account', 'booking-paid', 'admin'].includes(key)) continue;
      // phones have no favourites button in the header (the hearts list is /account/favorites)
      if (vpName === 'phone' && key === 'favs') continue;
      const ctx = await browser.newContext({ ...vp, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', reducedMotion: 'reduce' });
      // the same clock every run, so dates, "today" and countdowns render the same
      await ctx.addInitScript(() => {
        const fixed = new Date('2026-12-10T10:00:00+02:00').getTime();
        const RealDate = Date;
        // eslint-disable-next-line no-global-assign
        Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } };
        Math.random = (() => { let s = 42; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
        localStorage.setItem('4rent:locDismissed', '1');
        sessionStorage.setItem('4rent:locDismissed', '1');
      });
      // opening item pages must not raise their view counts: that reorders "הנצפים ביותר"
      // between runs and looks like a change
      await ctx.route('**/rpc/increment_item_views**', r => r.fulfill({ status: 204, body: '' }));
      const page = await ctx.newPage();
      let url = rawUrl;
      if (url.startsWith('@item')) url = (itemUrl ?? '/') + url.slice(5).replace(/^\?/, itemUrl?.includes('?') ? '&' : '?');
      if (url.startsWith('@owner')) url = ownerUrl ?? '/';
      try {
        await page.goto(base + url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}nextjs-portal{display:none!important}'
          // the gallery's "still loading" shimmer depends on how fast each photo arrived
          + '.gal-slide::after{display:none!important}' });
        await page.waitForTimeout(1200);
        if (!ownerUrl && key === 'item') ownerUrl = await page.locator('a[href^="/owner/"]').first().getAttribute('href').catch(() => null);
        if (action) await action(page);
        await page.waitForTimeout(400);
        result[`${vpName}/${key}`] = await dump(page);
        if (MATCH) matches[`${vpName}/${key}`] = await matchIn(page);
        if (ALIGN) aligned[`${vpName}/${key}`] = await page.evaluate(alignCheck);
        if (ALIGN) { const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 1) aligned[`${vpName}/${key}`].push(`overflowX ${w}px  the page scrolls sideways`); }
        await page.screenshot({ path: path.join(here, 'out', name, `${vpName}-${key}.png`), fullPage: false }).catch(() => {});
        process.stdout.write('.');
      } catch (e) {
        result[`${vpName}/${key}`] = { error: String(e.message).split('\n')[0] };
        process.stdout.write('x');
      }
      await ctx.close();
    }
  }
} finally { await browser.close(); }

fs.mkdirSync(path.join(here, 'out'), { recursive: true });
fs.writeFileSync(path.join(here, 'out', `${name}.json`), JSON.stringify(result));
if (MATCH) fs.writeFileSync(path.join(here, 'out', `${name}-matches.json`), JSON.stringify(matches));
if (ALIGN) fs.writeFileSync(path.join(here, 'out', `${name}-align.txt`), Object.entries(aligned).filter(([, v]) => v.length).map(([k, v]) => [`## ${k}`, ...v].join('\n')).join('\n\n'));
const errs = Object.entries(result).filter(([, v]) => v.error);
console.log(`\n${Object.keys(result).length} states saved to out/${name}.json; ${errs.length} failed`);
for (const [k, v] of errs) console.log('  ', k, v.error);
