// In-page alignment check for the style tools (snapshot.mjs runs it with ALIGN=1). In every
// button, link, chip and tag on the screen, the icon must sit on the same centre line as the
// text, and in a framed control (border or background) the content must be centred top to
// bottom. Returns one line per problem: kind, offset in px, element, its text.
export function alignCheck() {
  const out = [];
  const vis = e => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return r.width > 4 && r.height > 4 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05;
  };
  const name = e => (e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : '')).slice(0, 70);
  const textRects = e => {
    const rs = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      if (!n.textContent.trim() || n.parentElement.closest('svg')) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const x of r.getClientRects()) if (x.height > 3 && x.width > 1) rs.push(x);
    }
    return rs;
  };
  for (const e of document.querySelectorAll('button, a, [role=button], label, .chip, [class*=tag], [class*=badge], [class*=pill]')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.height > 90) continue;
    const ts = textRects(e);
    if (!ts.length || new Set(ts.map(t => Math.round(t.top))).size > 1) continue;   // one line of text only
    const t = { top: Math.min(...ts.map(x => x.top)), bottom: Math.max(...ts.map(x => x.bottom)) };
    const label = (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    const icon = [...e.querySelectorAll(':scope > svg, :scope > * > svg, :scope > img')].find(vis);
    const ir = icon?.getBoundingClientRect();
    // only an icon beside the text (one stacked above it, as in the bottom bar, is meant)
    if (ir && ir.height < r.height && ir.bottom > t.top && ir.top < t.bottom) {
      const d = (ir.top + ir.bottom) / 2 - (t.top + t.bottom) / 2;
      if (Math.abs(d) > 2) out.push(`icon-vs-text ${d.toFixed(1)}px  ${name(e)} "${label}"`);
    }
    const cs = getComputedStyle(e);
    const framed = (cs.borderTopStyle !== 'none' && parseFloat(cs.borderTopWidth) > 0) || !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
    if (framed && r.height >= 28) {
      const inTop = r.top + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop);
      const inBot = r.bottom - parseFloat(cs.borderBottomWidth) - parseFloat(cs.paddingBottom);
      const top = Math.min(t.top, ir?.top ?? 1e9), bot = Math.max(t.bottom, ir?.bottom ?? -1e9);
      const d = (top + bot) / 2 - (inTop + inBot) / 2;
      if (Math.abs(d) > 2.5) out.push(`off-centre ${d.toFixed(1)}px  ${name(e)} "${label}" h=${Math.round(r.height)}`);
    }
  }
  return [...new Set(out)];
}
