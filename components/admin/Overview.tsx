'use client';
// Admin home, built for a 10-second look: what needs action (first), the key
// numbers with an explicit comparison ("vs. 1–30 Oct"), the funnel, a daily chart
// you can hover, and what happened lately / what is coming up.
import Link from 'next/link';
import { useState } from 'react';
import { adminCall, ago, change, dateTime, dayLong, dayName, ils, ilsShort, invalidateAdmin, useAdmin, useNow } from '@/lib/admin-client';
import type { Attention, Overview, Range } from '@/lib/admin-types';
import { bookingHref } from '@/lib/admin-types';
import { Icon } from '@/components/ui/Icon';
import { Bars, BookingPill, Err, Help, Lines, Spark } from './ui';
import { itemsText } from '@/lib/hebrew';

const RANGES: [Range, string][] = [[7, '7 ימים'], [30, '30 יום'], [90, '90 יום'], [0, 'מההתחלה']];
const span = (a: string, b: string) => `${dayName(a)} – ${dayName(b)}`;

function Kpi({ id, icon, tone, label, value, help, cmp, sub }: {
  id: string; icon: string; tone: string; label: string; value: string; help: string;
  cmp?: { pct: number; prevText: string } | null; sub?: string;
}) {
  return (
    <div className="adm-kpi">
      <span className={`ic ${tone}`} aria-hidden="true"><Icon name={icon} /></span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <span className="kpi-l">{label}<Help id={`h-${id}`}>{help}</Help></span>
        <b>{value}</b>
        {cmp && (
          <span className={`d ${cmp.pct > 0 ? 'up' : cmp.pct < 0 ? 'down' : ''}`}>
            <span className="chg"><span aria-hidden="true">{cmp.pct > 0 ? '▲ ' : cmp.pct < 0 ? '▼ ' : ''}</span>{cmp.pct === 0 ? 'בלי שינוי' : `${Math.abs(cmp.pct)}% ${cmp.pct > 0 ? 'יותר' : 'פחות'}`}</span>
            <span className="vs">מאשר ב-{cmp.prevText}</span>
          </span>
        )}
        {sub && <span className="d sub">{sub}</span>}
      </div>
    </div>
  );
}

export function AdminOverview() {
  const [range, setRange] = useState<Range>(30);
  const [tab, setTab] = useState<'recent' | 'upcoming'>('recent');
  const [chart, setChart] = useState<'bookings' | 'users' | 'items' | 'all'>('bookings');
  const { data: o, err, loading, refreshing, reload } = useAdmin<Overview>('overview', { range });
  const now = useNow();

  if (err) return <Err text={err} retry={reload} />;
  if (loading || !o) return <div style={{ display: 'grid', gap: 16 }}><div className="adm-sk" style={{ height: 60 }} /><div className="adm-sk" style={{ height: 220 }} /><div className="adm-sk" style={{ height: 320 }} /></div>;

  const p = o.period;
  const prevText = p.prevFrom && p.prevTo ? `${span(p.prevFrom, p.prevTo)}` : '';
  const cmp = (v: number, prev: number | null, fmt: (n: number) => string) => (prev === null ? null : { pct: change(v, prev), prevText: `${prevText} (אז: ${fmt(prev)})` });
  const num = (n: number) => n.toLocaleString('he-IL');
  const f = o.funnel;
  const pct = (n: number) => (f.requested ? Math.round((n / f.requested) * 100) : 0);
  const kindTone = { user: 'k-sun', item: 'k-mint', booking: 'k-sky' } as const;
  const kindIcon = { user: 'user', item: 'key', booking: 'cal' } as const;
  const CHART = {
    bookings: { label: 'בקשות הזמנה', color: 'var(--mint)', unit: (n: number) => (n === 1 ? 'בקשה אחת' : `${n} בקשות`) },
    users: { label: 'הרשמות', color: 'var(--sun)', unit: (n: number) => (n === 1 ? 'הרשמה אחת' : `${n} הרשמות`) },
    items: { label: 'מודעות חדשות', color: 'var(--violet)', unit: (n: number) => (n === 1 ? 'מודעה אחת' : `${n} מודעות`) },
  } as const;
  const needs = o.attention.filter(a => a.count > 0);

  return (
    <div className="ov3">
        <div className="adm-page-head ov-head">
          <div>
            <h1>סקירה כללית</h1>
            <p className="ov-period">
              {o.range ? <>מציג את {o.range} הימים האחרונים: <b>{span(p.from, p.to)}</b></> : <>מציג הכל, מ-<b>{dayName(p.from)}</b> עד היום</>}
              <span className="ov-upd"> · עודכן {ago(o.generatedAt, now)}{refreshing ? ' (מתעדכן…)' : ''} · <button type="button" className="adm-link dt-inline" onClick={reload}>רענון</button></span>
            </p>
          </div>
          <div className="adm-range" role="group" aria-label="טווח זמן">
            {RANGES.map(([r, l]) => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{l}</button>)}
          </div>
        </div>

        <div className="adm-kpis">
          <Kpi id="fees" icon="doc" tone="k-mint" label="דמי שריון שנגבו" value={ils(o.kpi.fees.value)}
            help="כמה דמי שריון נכנסו בפועל בתקופה (7.5% מהשוכר ועוד 7.5% מבעל הפריט, כולל מע״מ), פחות החזרים. תשלומי בדיקה לא נספרים כאן."
            cmp={cmp(o.kpi.fees.value, o.kpi.fees.prev, ils)} sub={o.kpi.fees.test ? `ועוד ${ils(o.kpi.fees.test)} בתשלומי בדיקה (לא כסף אמיתי)` : undefined} />
          <section className="adm-funnel" aria-labelledby="admFunnel">
            <h2 id="admFunnel">משפך ההמרה<Help id="h-funnel">מתוך כל הבקשות שנשלחו בתקופה: כמה בעלי הפריטים אישרו, כמה שוכרים שילמו את דמי השריון, וכמה הגיעו למסירה בפועל. ככה רואים איפה אנשים נושרים.</Help></h2>
            <div className="big">{pct(f.pickedUp)}%<small>מהבקשות הגיעו למסירה</small></div>
            <ol className="adm-steps">
              {([['בקשות שנשלחו', f.requested], ['בעל הפריט אישר', f.approved], ['השוכר שילם', f.paid], ['הפריט נמסר', f.pickedUp]] as const).map(([l, n], i) => (
                <li key={l}><span>{l}</span><span className="bar" aria-hidden="true"><i style={{ width: `${pct(n)}%` }} /></span>
                  <b>{num(n)} <small>{i ? `${pct(n)}%` : ''}</small></b></li>
              ))}
            </ol>
          </section>
          <Kpi id="bk" icon="cal" tone="k-sky" label="בקשות הזמנה" value={num(o.kpi.bookings.value)}
            help="כמה בקשות לשכור פריט נשלחו בתקופה, בלי קשר למה שקרה איתן אחר כך." cmp={cmp(o.kpi.bookings.value, o.kpi.bookings.prev, num)} />
          <Kpi id="us" icon="user" tone="k-sun" label="משתמשים חדשים" value={num(o.kpi.users.value)}
            help="כמה חשבונות נפתחו בתקופה. חשבונות הדוגמה של האתר לא נספרים." cmp={cmp(o.kpi.users.value, o.kpi.users.prev, num)} sub={`${num(o.kpi.users.total)} משתמשים בסך הכול`} />
          <Kpi id="it" icon="key" tone="k-violet" label="מודעות חדשות" value={num(o.kpi.items.value)}
            help="כמה פריטים פורסמו בתקופה. פריטי הדוגמה של האתר לא נספרים." cmp={cmp(o.kpi.items.value, o.kpi.items.prev, num)} sub={`${num(o.kpi.items.active)} מודעות באוויר עכשיו`} />
        </div>

        <div className="ov-row2">
          <section className="adm-card ov-att" aria-labelledby="admAtt">
          <div className="adm-card-head">
            <h2 id="admAtt">דורש טיפול</h2>
            <span className={`pill ${needs.length ? 'ember' : 'mint'}`}>{needs.length ? itemsText(needs.reduce((s, a) => s + a.count, 0)) : 'הכל תקין'}</span>
          </div>
          <ul className="att">
            {o.attention.map(a => <AttentionRow key={a.key} a={a} onHandled={reload} />)}
          </ul>
        </section>
          <div className="ov-mid">
            <section className="adm-card" aria-labelledby="admHealth">
          <div className="adm-card-head"><h2 id="admHealth">תקינות המערכת<Help id="h-health">שני דברים שרצים ברקע: הבדיקה האוטומטית (כל 5 דקות, מסמנת בקשות שפגו ושולחת תזכורות לבעלי פריטים) ושליחת המיילים.</Help></h2></div>
          <ul className="health">
            <li>
              <i className={`dot ${o.health.jobOk === false ? 'bad' : o.health.jobAt && now - Date.parse(o.health.jobAt) < 20 * 6e4 ? 'ok' : 'bad'}`} aria-hidden="true" />
              <span><b>בדיקה אוטומטית</b><small>{o.health.jobAt ? `רצה ${ago(o.health.jobAt, now)}${o.health.jobOk === false ? ', נכשלה' : ', תקין'}` : 'עוד לא רצה'}</small></span>
            </li>
            <li>
              <i className={`dot ${o.health.mailsFailed24h ? 'bad' : 'ok'}`} aria-hidden="true" />
              <span><b>מיילים ב-24 השעות האחרונות</b><small>{o.health.mailsSent24h} נשלחו · {o.health.mailsFailed24h ? <Link className="adm-link" href="/admin/emails?status=failed">{o.health.mailsFailed24h} לא נשלחו, לפירוט</Link> : 'אין תקלות'}</small></span>
            </li>
          </ul>
        </section>
            <section className="adm-card" aria-labelledby="admTrend">
          <div className="adm-card-head"><h2 id="admTrend">מגמות בתקופה</h2></div>
          <div className="adm-spark">
            <div><small>הרשמות</small><b>{num(o.series.reduce((s, d) => s + d.users, 0))}</b><Spark values={o.series.map(d => d.users)} color="var(--sun)" /></div>
            <div><small>מודעות חדשות</small><b>{num(o.series.reduce((s, d) => s + d.items, 0))}</b><Spark values={o.series.map(d => d.items)} color="var(--violet)" /></div>
          </div>
        </section>
          </div>
          <section className="adm-card ov-chart" aria-labelledby="admAct">
            <div className="adm-card-head">
              <h2 id="admAct">{chart === 'all' ? 'הזמנות, הרשמות ומודעות' : CHART[chart].label} לפי יום{!o.range && <small className="muted-s"> (90 הימים האחרונים)</small>}</h2>
              <div className="adm-range" role="group" aria-label="מה להציג בגרף">
                {([['bookings', 'הזמנות'], ['users', 'הרשמות'], ['items', 'מודעות'], ['all', 'משולב']] as const).map(([k, l]) =>
                  <button key={k} type="button" aria-pressed={chart === k} onClick={() => setChart(k)}>{l}</button>)}
              </div>
            </div>
            {chart === 'all' ? (
              <>
                <p className="chart-total">{span(o.series[0].day, o.series.at(-1)!.day)}</p>
                <Lines height={110} days={o.series.map(d => d.day)} label="גרף משולב של הזמנות, הרשמות ומודעות לפי יום"
                  series={(['bookings', 'users', 'items'] as const).map(k => ({ name: k === 'bookings' ? 'הזמנות' : k === 'users' ? 'הרשמות' : 'מודעות', color: CHART[k].color, values: o.series.map(d => d[k]), unit: CHART[k].unit }))} />
              </>
            ) : (
              <>
                <p className="chart-total"><b>{num(o.series.reduce((s, d) => s + d[chart], 0))}</b> {CHART[chart].label} · {span(o.series[0].day, o.series.at(-1)!.day)}</p>
                <Bars height={110} data={o.series.map(d => ({ day: d.day, v: d[chart] }))} color={CHART[chart].color} unit={CHART[chart].unit} label={`גרף ${CHART[chart].label} לפי יום`} />
              </>
            )}
          </section>
        </div>

        <section className="adm-card ov-recent" aria-label="פעילות">
            <div className="adm-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'recent'} onClick={() => setTab('recent')}>מה קרה לאחרונה</button>
              <button type="button" role="tab" aria-selected={tab === 'upcoming'} onClick={() => setTab('upcoming')}>איסופים קרובים{o.upcoming.length ? ` (${o.upcoming.length})` : ''}</button>
            </div>
            <div role="tabpanel">
              {tab === 'recent' ? (
                o.recent.length ? <ul className="adm-feed">{o.recent.map((r, i) => (
                  <li key={i}><Link href={r.href}>
                    <span className={`k ${kindTone[r.kind]}`} aria-hidden="true"><Icon name={kindIcon[r.kind]} /></span>
                    <span className="t"><b>{r.title}</b><small>{r.sub} · {ago(r.at, now)} ({dateTime(r.at)})</small></span>
                    {r.amount !== undefined && <span className="amt" title="כמה השוכר ישלם בסך הכול">{ilsShort(r.amount)}</span>}
                  </Link></li>
                ))}</ul> : <p className="adm-empty">עוד אין פעילות.</p>
              ) : (
                o.upcoming.length ? <ul className="adm-feed">{o.upcoming.map(u => (
                  <li key={u.id}><Link href={bookingHref(u.id)}>
                    <span className="k k-mint" aria-hidden="true"><Icon name="cal" /></span>
                    <span className="t"><b>{u.item}</b><small>{dayLong(u.first_day)} · {u.renter} שוכר מ{u.owner}</small></span>
                    <BookingPill s={u.status} />
                  </Link></li>
                ))}</ul> : <p className="adm-empty">אין איסופים מתוכננים.</p>
              )}
            </div>
          </section>
    </div>
  );
}

const ATT_ICON: Record<Attention['key'], [string, string]> = {
  waiting: ['clock', 'k-sun'], unpaid: ['doc', 'k-sky'], ownerCancels: ['x', 'k-ember'], disputes: ['eye', 'k-sun'], failedMails: ['mail', 'k-rose'], suspended: ['lock', 'k-violet'],
};

function AttentionRow({ a, onHandled }: { a: Attention; onHandled: () => void }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string[]>([]), [busy, setBusy] = useState(false);
  // "טופל": the case stops counting right away; the overview reloads to confirm
  const handle = async (keys: string[]) => {
    setBusy(true);
    try { await adminCall('handle', { keys }); setDone(d => [...d, ...keys]); invalidateAdmin(); onHandled(); }
    finally { setBusy(false); }
  };
  const [icon, tone] = ATT_ICON[a.key];
  if (!a.count) return (
    <li className="att-row zero"><span className="att-ic k-mint" aria-hidden="true"><Icon name="check" /></span><span className="att-l">{a.label}</span><span className="att-n">0</span></li>
  );
  return (
    <li className={`att-row${open ? ' open' : ''}`}>
      <button type="button" className="att-head" aria-expanded={open} aria-controls={`att-${a.key}`} onClick={() => setOpen(o => !o)}>
        <span className={`att-ic ${tone}`} aria-hidden="true"><Icon name={icon} /></span>
        <span className="att-l">{a.label}</span>
        <span className="att-n">{a.count}</span>
        <Icon name="chev-l" className="att-chev" />
      </button>
      <div id={`att-${a.key}`} hidden={!open} className="att-body">
        <p>{a.explain}</p>
        <ul>
          {a.items.filter(x => !x.key || !done.includes(x.key)).map((x, i) => (
            <li key={x.key ?? i} className="att-item">
              <Link href={x.href}><span><b>{x.title}</b><small>{x.sub}</small></span>{x.tag && <span className="pill sun">{x.tag}</span>}</Link>
              {x.key && <button type="button" className="att-done" disabled={busy} onClick={() => handle([x.key!])} aria-label={`סימון "${x.title}" כטופל`} title="הבעיה טופלה: להוריד מהרשימה"><Icon name="check" />טופל</button>}
            </li>
          ))}
        </ul>
        <div className="att-foot">
          <Link href={a.href} className="adm-link att-all">{a.count > a.items.length ? `לכל ה-${a.count}` : 'לרשימה המלאה'} <Icon name="chev-l" /></Link>
          {a.keys.length > 1 && <button type="button" className="adm-btn sm" disabled={busy} onClick={() => handle(a.keys)}><Icon name="check" />סימון כל ה-{a.keys.length} כטופלו</button>}
        </div>
      </div>
    </li>
  );
}
