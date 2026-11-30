'use client';
// Admin home: KPI tiles around the conversion funnel, activity chart, recent and
// upcoming lists, and a side panel with what needs attention and trends.
import Link from 'next/link';
import { useState } from 'react';
import { ago, change, dayName, ils, ilsShort, useAdmin } from '@/lib/admin-client';
import type { Overview, Range } from '@/lib/admin-types';
import { Icon } from '../Icon';
import { Bars, BookingPill, Err, Spark } from './ui';

const RANGES: [Range, string][] = [[7, '7 ימים'], [30, '30 יום'], [90, '90 יום'], [0, 'הכל']];

function Kpi({ icon, tone, label, value, d, sub }: { icon: string; tone: string; label: string; value: string; d?: number; sub?: string }) {
  return (
    <div className="adm-kpi">
      <span className={`ic ${tone}`}><Icon name={icon} /></span>
      <div style={{ minWidth: 0 }}>
        <small>{label}</small>
        <b>{value}</b>
        {d !== undefined && <span className={`d ${d >= 0 ? 'up' : 'down'}`}>{d >= 0 ? '▲' : '▼'} {Math.abs(d)}% <span style={{ color: 'var(--dim)', fontWeight: 600 }}>מהתקופה הקודמת</span></span>}
        {sub && <span className="d" style={{ color: 'var(--muted)', fontWeight: 600, display: 'block' }}>{sub}</span>}
      </div>
    </div>
  );
}

export function AdminOverview() {
  const [range, setRange] = useState<Range>(30);
  const [tab, setTab] = useState<'recent' | 'upcoming'>('recent');
  const [chart, setChart] = useState<'bookings' | 'users' | 'items'>('bookings');
  const { data: o, err, reload } = useAdmin<Overview>('overview', { range }, [range]);

  if (err) return <Err text={err} retry={reload} />;
  if (!o) return <div style={{ display: 'grid', gap: 16 }}><div className="adm-sk" style={{ height: 210 }} /><div className="adm-sk" style={{ height: 320 }} /></div>;

  const f = o.funnel;
  const pct = (n: number) => (f.requested ? Math.round((n / f.requested) * 100) : 0);
  const kindTone = { user: 'k-sun', item: 'k-mint', booking: 'k-sky' } as const;
  const kindIcon = { user: 'user', item: 'key', booking: 'cal' } as const;
  const att = [
    { n: o.attention.expiring, label: 'בקשות שפגות בקרוב', icon: 'clock', tone: 'k-sun', href: '/admin/bookings?status=requested' },
    { n: o.attention.ownerCancels, label: 'ביטולים של משכירים (7 ימים)', icon: 'x', tone: 'k-ember', href: '/admin/bookings?status=cancelled_by_owner' },
    { n: o.attention.failedMails, label: 'מיילים שנכשלו (7 ימים)', icon: 'mail', tone: 'k-rose', href: '/admin/log' },
    { n: o.attention.openReports, label: 'דיווחים פתוחים', icon: 'shield', tone: 'k-violet', href: '/admin' },
    { n: o.attention.suspended, label: 'משתמשים מושעים', icon: 'lock', tone: 'k-sky', href: '/admin/users?filter=suspended' },
  ];

  return (
    <div className="adm-ov">
      <div style={{ minWidth: 0 }}>
        <div className="adm-page-head" style={{ marginBottom: 14 }}>
          <h1 style={{ fontSize: '1.25rem' }}>סקירה כללית</h1>
          <div className="adm-range" role="group" aria-label="טווח זמן">
            {RANGES.map(([r, l]) => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{l}</button>)}
          </div>
        </div>

        <div className="adm-kpis">
          <Kpi icon="doc" tone="k-mint" label="דמי תפעול שנגבו" value={ils(o.kpi.fees.value)} d={change(o.kpi.fees.value, o.kpi.fees.prev)}
            sub={o.kpi.fees.test ? `+ ${ils(o.kpi.fees.test)} בתשלומי בדיקה` : undefined} />
          <section className="adm-funnel" aria-labelledby="admFunnel">
            <h2 id="admFunnel">משפך ההמרה</h2>
            <div className="big">{pct(f.pickedUp)}%<small>מהבקשות הגיעו למסירה</small></div>
            <ol className="adm-steps">
              {[['בקשות', f.requested], ['אושרו', f.approved], ['שולמו', f.paid], ['נמסרו', f.pickedUp]].map(([l, n]) => (
                <li key={l as string}><span>{l}</span><span className="bar"><i style={{ width: `${pct(n as number)}%` }} /></span><b>{n} <small>{pct(n as number)}%</small></b></li>
              ))}
            </ol>
          </section>
          <Kpi icon="cal" tone="k-sky" label="בקשות הזמנה" value={o.kpi.bookings.value.toLocaleString('he-IL')} d={change(o.kpi.bookings.value, o.kpi.bookings.prev)} />
          <Kpi icon="user" tone="k-sun" label="משתמשים חדשים" value={o.kpi.users.value.toLocaleString('he-IL')} d={change(o.kpi.users.value, o.kpi.users.prev)} sub={`${o.kpi.users.total.toLocaleString('he-IL')} בסך הכול`} />
          <Kpi icon="key" tone="k-violet" label="מודעות חדשות" value={o.kpi.items.value.toLocaleString('he-IL')} d={change(o.kpi.items.value, o.kpi.items.prev)} sub={`${o.kpi.items.active.toLocaleString('he-IL')} באוויר עכשיו`} />
        </div>

        <div className="adm-grid2">
          <section className="adm-card" aria-labelledby="admAct">
            <div className="adm-card-head">
              <h2 id="admAct">פעילות לפי יום</h2>
              <div className="adm-range" role="group" aria-label="מה להציג">
                {([['bookings', 'הזמנות'], ['users', 'הרשמות'], ['items', 'מודעות']] as const).map(([k, l]) =>
                  <button key={k} type="button" aria-pressed={chart === k} onClick={() => setChart(k)}>{l}</button>)}
              </div>
            </div>
            <p style={{ margin: '0 0 8px' }}>
              <b style={{ fontFamily: 'var(--display)', fontSize: '1.6rem', fontWeight: 400 }}>{o.series.reduce((s, d) => s + d[chart], 0).toLocaleString('he-IL')}</b>
              <span style={{ color: 'var(--muted)', fontSize: 13, display: 'block' }}>{o.series.length > 1 ? `${dayName(o.series[0].day)} – ${dayName(o.series.at(-1)!.day)}` : ''}</span>
            </p>
            <Bars data={o.series.map(d => ({ day: d.day, v: d[chart] }))} color={chart === 'bookings' ? 'var(--mint)' : chart === 'users' ? 'var(--sun)' : 'var(--violet)'}
              label={`גרף ${chart === 'bookings' ? 'הזמנות' : chart === 'users' ? 'הרשמות' : 'מודעות'} לפי יום`} />
          </section>

          <section className="adm-card" aria-label="פעילות">
            <div className="adm-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'recent'} onClick={() => setTab('recent')}>פעילות אחרונה</button>
              <button type="button" role="tab" aria-selected={tab === 'upcoming'} onClick={() => setTab('upcoming')}>איסופים קרובים</button>
            </div>
            {tab === 'recent' ? (
              o.recent.length ? <ul className="adm-feed">{o.recent.map((r, i) => (
                <li key={i}><Link href={r.href}>
                  <span className={`k ${kindTone[r.kind]}`}><Icon name={kindIcon[r.kind]} /></span>
                  <span className="t"><b>{r.title}</b><small>{r.sub} · {ago(r.at)}</small></span>
                  {r.amount !== undefined && <span className="amt">{ilsShort(r.amount)}</span>}
                </Link></li>
              ))}</ul> : <p className="adm-empty">עוד אין פעילות בתקופה הזו.</p>
            ) : (
              o.upcoming.length ? <ul className="adm-feed">{o.upcoming.map(u => (
                <li key={u.id}><Link href={`/admin/bookings/${u.id}`}>
                  <span className="k k-mint"><Icon name="cal" /></span>
                  <span className="t"><b>{u.item}</b><small>{dayName(u.first_day)} · {u.renter} שוכר מ{u.owner}</small></span>
                  <BookingPill s={u.status} />
                </Link></li>
              ))}</ul> : <p className="adm-empty">אין איסופים קרובים.</p>
            )}
          </section>
        </div>
      </div>

      <aside className="adm-side" aria-label="מה דורש טיפול">
        <section className="adm-card" aria-labelledby="admAtt">
          <div className="adm-card-head"><h2 id="admAtt">דורש טיפול</h2></div>
          <ul className="adm-att">
            {att.map(x => (
              <li key={x.label}><Link href={x.href}>
                <span className={`adm-thumb ${x.tone}`} style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name={x.icon} /></span>
                <span style={{ fontSize: 14 }}>{x.label}</span>
                <span className={`n${x.n ? '' : ' zero'}`}>{x.n}</span>
              </Link></li>
            ))}
          </ul>
        </section>
        <section className="adm-card" aria-labelledby="admTrend">
          <div className="adm-card-head"><h2 id="admTrend">מגמות</h2></div>
          <div className="adm-spark">
            <div><small>הרשמות</small><b>{o.series.reduce((s, d) => s + d.users, 0)}</b><Spark values={o.series.map(d => d.users)} color="var(--sun)" /></div>
            <div><small>מודעות חדשות</small><b>{o.series.reduce((s, d) => s + d.items, 0)}</b><Spark values={o.series.map(d => d.items)} color="var(--violet)" /></div>
          </div>
        </section>
        <section className="adm-card" aria-labelledby="admHealth">
          <div className="adm-card-head"><h2 id="admHealth">תקינות המערכת</h2></div>
          <div className="adm-health">
            <span><i className={`dot ${o.health.mailsFailed24h ? 'bad' : 'ok'}`} />מיילים ב-24 שעות: {o.health.mailsSent24h} נשלחו, {o.health.mailsFailed24h} נכשלו</span>
            <span><i className={`dot ${o.health.lastJobAt && Date.now() - Date.parse(o.health.lastJobAt) < 864e5 ? 'ok' : 'bad'}`} />מייל אחרון: {o.health.lastJobAt ? ago(o.health.lastJobAt) : 'עוד לא נשלח'}</span>
          </div>
        </section>
      </aside>
    </div>
  );
}
