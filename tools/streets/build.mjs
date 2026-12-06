// Builds public/streets/: the street names of every locality, from the government streets
// list (data.gov.il, resource 9ad3862c-8391-4b2f-84a4-2d4c68625f4b). The publish form's
// address field suggests streets of the chosen locality (components/publish/StreetBox.tsx).
//   index.json   = { "<locality name, normalised>": <CBS code> }
//   <code>.json  = ["street", ...]  (sorted)
// Usage: node tools/streets/build.mjs   (downloads, needs the internet)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const RES = '9ad3862c-8391-4b2f-84a4-2d4c68625f4b';
// the same normalising as CityBox / StreetBox: no quotes, hyphens = space, single vav/yod
const norm = s => s.replace(/[״"'׳`’]/g, '').replace(/[-–־]/g, ' ').replace(/יי/g, 'י').replace(/וו/g, 'ו').replace(/\s+/g, ' ').trim();
const clean = s => String(s).replace(/\s+/g, ' ').trim();

const rows = [];
for (let offset = 0; ; offset += 32000) {
  const r = await fetch(`https://data.gov.il/api/3/action/datastore_search?resource_id=${RES}&limit=32000&offset=${offset}`).then(r => r.json());
  rows.push(...r.result.records);
  if (r.result.records.length < 32000) break;
}

const byCode = new Map(), index = {};
for (const r of rows) {
  const code = r['סמל_ישוב'], city = clean(r['שם_ישוב']), street = clean(r['שם_רחוב']);
  index[norm(city)] = code;
  if (r['סמל_רחוב'] >= 9000 || !street || street === city) continue;   // 9000+ = the locality itself, not a street
  if (!byCode.has(code)) byCode.set(code, new Set());
  byCode.get(code).add(street);
}

const out = 'public/streets';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/index.json`, JSON.stringify(index));
for (const [code, set] of byCode) writeFileSync(`${out}/${code}.json`, JSON.stringify([...set].sort((a, b) => a.localeCompare(b, 'he'))));
console.log(rows.length, 'rows,', Object.keys(index).length, 'localities,', byCode.size, 'with streets');
