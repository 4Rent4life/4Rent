'use client';
// Emails the site sent: what, to whom, when, and for failures the reason in plain
// Hebrew with what to do about it.
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ago, dateTime, useAdmin, useNow } from '@/lib/admin-client';
import { userHref, type EmailRow } from '@/lib/admin-types';
import { Icon } from '@/components/ui/Icon';
import { DataTable, type Col } from './DataTable';
import { Err, Pill } from './ui';

const ST: Record<string, { label: string; tone: string }> = {
  sent: { label: 'נשלח', tone: 'mint' }, failed: { label: 'לא נשלח', tone: 'ember' }, queued: { label: 'בתור', tone: 'sun' }, fallback: { label: 'נשלח בדרך אחרת', tone: 'sky' },
};

export function AdminEmails() {
  const sp = useSearchParams();
  const now = useNow();
  const [days, setDays] = useState(30);
  const { data, err, loading, reload } = useAdmin<EmailRow[]>('emails', { days });
  const rows = data ?? [];
  const failed = rows.filter(r => r.status === 'failed');
  const top = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of failed) if (r.why) m.set(r.why, (m.get(r.why) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  }, [failed]);
  const cols: Col<EmailRow>[] = [
    { key: 'at', label: 'מתי', sort: 'date', value: r => r.at, render: r => <span title={dateTime(r.at)}>{ago(r.at, now)}</span>, nowrap: true },
    { key: 'kind', label: 'איזה מייל', sort: 'text', value: r => r.kind, filter: r => r.kind, render: r => r.kind },
    { key: 'to', label: 'למי', sort: 'text', value: r => r.to, render: r => (r.user_id ? <Link className="adm-link" href={userHref(r.user_id)}>{r.to}</Link> : r.to) },
    { key: 'status', label: 'מצב', filter: r => r.status, filterLabel: v => ST[v]?.label ?? v, filterOrder: ['failed', 'sent', 'queued', 'fallback'],
      render: r => <Pill tone={ST[r.status]?.tone ?? 'gray'}>{ST[r.status]?.label ?? r.status}</Pill> },
    { key: 'why', label: 'מה קרה ומה לעשות', render: r => (r.why ? <span className="why">{r.why}</span> : <span className="muted">—</span>) },
  ];
  return (
    <>
      <div className="adm-page-head">
        <h1>מיילים</h1>
        <div className="adm-range" role="group" aria-label="תקופה">
          {[7, 30, 90].map(d => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{d} ימים</button>)}
        </div>
      </div>
      <p className="page-lead">כל מייל שהאתר שלח למשתמשים ולצוות. מייל שלא נשלח אומר שהמשתמש לא קיבל את ההודעה (למשל על בקשה חדשה), אז כדאי לטפל בסיבה.</p>
      <Err text={err} retry={reload} />
      {!loading && (
        <div className="adm-kpis three">
          <div className="adm-kpi"><span className="ic k-mint" aria-hidden="true"><Icon name="check" /></span><div><span className="kpi-l">נשלחו</span><b>{rows.filter(r => r.status === 'sent').length}</b></div></div>
          <div className="adm-kpi"><span className="ic k-ember" aria-hidden="true"><Icon name="x" /></span><div><span className="kpi-l">לא נשלחו</span><b>{failed.length}</b></div></div>
          <div className="adm-kpi"><span className="ic k-sky" aria-hidden="true"><Icon name="mail" /></span><div><span className="kpi-l">אחוז הצלחה</span><b>{rows.length ? Math.round((rows.filter(r => r.status === 'sent').length / rows.length) * 100) : 100}%</b></div></div>
        </div>
      )}
      {top && <p className="adm-note"><Icon name="help" /><span><b>הסיבה הנפוצה לכישלון ({top[1]}):</b> {top[0]}</span></p>}
      <DataTable id="emails" rows={rows} cols={cols} rowKey={r => r.id} loading={loading}
        search={r => `${r.kind} ${r.to} ${r.why ?? ''}`} searchLabel="חיפוש לפי סוג מייל או שם"
        initial={sp.get('status') ? { filters: { status: [sp.get('status')!] } } : null} defaults={{ sort: { key: 'at', dir: 'desc' } }}
        empty="אין מיילים בתקופה הזו" />
    </>
  );
}
