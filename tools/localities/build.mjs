// Builds lib/localities.json: every locality in the CBS list (data.gov.il,
// resource 5c78e9fa-c2e2-4771-93ff-7f400a12f7ba) with coordinates from GeoNames
// (IL.txt + PS.txt). A locality GeoNames doesn't know gets the centre of its
// subdistrict (נפה). Usage:
//   node tools/localities/build.mjs <cbs.json> <IL.txt> <PS.txt>
import { readFileSync, writeFileSync } from 'node:fs';

const [cbsPath, ...geoPaths] = process.argv.slice(2);
const cbs = JSON.parse(readFileSync(cbsPath, 'utf8').replace(/^﻿/, ''));

// CBS subdistrict (נפה) code → general area shown under a city's name
const AREA = {
  51: 'גוש דן', 52: 'גוש דן', 53: 'גוש דן', 42: 'גוש דן',
  41: 'השרון', 32: 'השרון', 43: 'השפלה', 44: 'השפלה',
  11: 'ירושלים והסביבה', 31: 'חיפה והקריות',
  21: 'הגליל', 22: 'הגליל', 23: 'העמקים', 24: 'הגליל', 25: 'הגליל', 29: 'רמת הגולן',
  61: 'הדרום', 62: 'הדרום',
  71: 'שומרון', 72: 'שומרון', 73: 'שומרון', 74: 'בנימין', 75: 'בקעת הירדן', 76: 'גוש עציון', 77: 'הר חברון',
};

const heb = s => s.normalize('NFC')
  .replace(/[֑-ׇ]/g, '')            // niqqud
  .replace(/[״"'׳`’()]/g, '')
  .replace(/[-–־]/g, ' ')
  .replace(/יי/g, 'י').replace(/וו/g, 'ו')
  .replace(/\s+/g, ' ').trim();
const lat = s => s.toLowerCase().replace(/[^a-z]/g, '');

const byHeb = new Map(), byLat = new Map();
for (const p of geoPaths) {
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const f = line.split('\t');
    if (f.length < 15 || f[6] !== 'P') continue;
    const pt = { lat: +f[4], lon: +f[5], pop: +f[14] || 0 };
    const keep = (m, k) => { if (k && (!m.has(k) || m.get(k).pop < pt.pop)) m.set(k, pt); };
    for (const n of f[3].split(',')) if (/[א-ת]/.test(n)) keep(byHeb, heb(n));
    keep(byLat, lat(f[1])); keep(byLat, lat(f[2]));
  }
}

const out = [], miss = [];
for (const r of cbs) {
  const name = r['שם_ישוב'].trim().replace(/\s+/g, ' ').replace(/\(שבט\)|\(יישוב\)/g, '').trim();
  if (!name || /^לא רשום|^שבט|^ללא/.test(name) || +r['סמל_ישוב'] === 0) continue;
  const en = (r['שם_ישוב_לועזי'] || '').trim();
  // CBS writes some names backwards, e.g. "פרדס חנה כרכור" is fine but "ג'ת" has quotes: normalise both sides
  const pt = byHeb.get(heb(name)) ?? (en ? byLat.get(lat(en)) : undefined);
  // the line under the name: the regional council, or else the general area
  const area = (r['שם_מועצה'] || '').trim() || AREA[+r['סמל_נפה']] || '';
  const rec = { name, area, nafa: +r['סמל_נפה'], lat: pt?.lat, lon: pt?.lon };
  (pt ? out : miss).push(rec);
}

// subdistrict centres for the rest
const sums = new Map();
for (const o of out) { const s = sums.get(o.nafa) ?? [0, 0, 0]; s[0] += o.lat; s[1] += o.lon; s[2]++; sums.set(o.nafa, s); }
let placed = 0;
for (const m of miss) {
  const s = sums.get(m.nafa);
  if (!s) continue;
  m.lat = s[0] / s[2]; m.lon = s[1] / s[2]; m.approx = true; placed++;
  out.push(m);
}

const seen = new Set();
const list = out
  .filter(o => o.lat > 29.3 && o.lat < 33.5 && o.lon > 34.2 && o.lon < 36)
  .filter(o => !seen.has(o.name) && seen.add(o.name))
  .sort((a, b) => a.name.localeCompare(b.name, 'he'))
  .map(o => [o.name, o.area, Math.round(o.lat * 1000) / 1000, Math.round(o.lon * 1000) / 1000]);

writeFileSync(new URL('../../lib/localities.json', import.meta.url), JSON.stringify(list));
console.log(`matched ${out.length - placed}, approximate ${placed}, dropped ${miss.length - placed}, written ${list.length}`);
