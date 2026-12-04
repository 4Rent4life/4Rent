// Compares two style snapshots (see snapshot.mjs) and lists every element whose box or
// computed style differs. With a third "noise" snapshot (taken like the first, before any
// change), differences that also appear between the two "before" runs are ignored:
// they come from live data or timers, not from the code change.
//
//   node tools/style-check/compare.mjs <before> <after> [before-again]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const load = n => JSON.parse(fs.readFileSync(path.join(here, 'out', `${n}.json`), 'utf8'));
const [a, b, n] = process.argv.slice(2);
const A = load(a), B = load(b), N = n ? load(n) : null;

const diffs = (x, y) => {
  const out = [];
  for (const el of new Set([...Object.keys(x), ...Object.keys(y)])) {
    if (!x[el] || !y[el]) { out.push([el, x[el] ? 'removed' : 'added']); continue; }
    for (const p of new Set([...Object.keys(x[el]), ...Object.keys(y[el])])) {
      if (x[el][p] !== y[el][p]) out.push([el, p, x[el][p], y[el][p]]);
    }
  }
  return out;
};

let total = 0;
for (const state of new Set([...Object.keys(A), ...Object.keys(B)])) {
  const x = A[state] ?? {}, y = B[state] ?? {};
  if (x.error || y.error) { console.log(`\n## ${state}: error ${x.error ?? ''} ${y.error ?? ''}`); total++; continue; }
  const noise = new Set(N?.[state] && !N[state].error ? diffs(x, N[state]).map(d => d[0] + '|' + d[1]) : []);
  const noisyEls = new Set([...noise].map(s => s.split('|')[0]));
  const d = diffs(x, y).filter(r => !noise.has(r[0] + '|' + r[1]) && !(r[1] === 'box' && noisyEls.has(r[0])));
  if (!d.length) continue;
  total += d.length;
  console.log(`\n## ${state}: ${d.length} differences`);
  for (const r of d.slice(0, 40)) console.log('  ', r[0].split('>').slice(-4).join('>'), r[1], r.length > 2 ? `\n       ${r[2]}\n    -> ${r[3]}` : '');
  if (d.length > 40) console.log(`   … ${d.length - 40} more`);
}
console.log(total ? `\n${total} differences` : '\nNo differences: identical.');
process.exitCode = total ? 1 : 0;
