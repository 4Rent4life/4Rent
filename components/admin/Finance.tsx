'use client';
// Money: this period at a glance and an Excel (CSV) export for the accountant.
import { useState } from 'react';
import { adminCall, ils, useAdmin } from '@/lib/admin-client';
import type { Overview } from '@/lib/admin-types';
import { Icon } from '../Icon';
import { Err, useFlash } from './ui';

const iso = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

export function AdminFinance() {
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(now));
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [flash, say] = useFlash();
  const { data: o } = useAdmin<Overview>('overview', { range: 30 }, []);
  const run = async () => {
    setBusy(true); setErr('');
    try {
      const r = await adminCall<{ csv: string; filename: string; rows: number }>('export', { from, to });
      const url = URL.createObjectURL(new Blob([r.csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = r.filename; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      say(r.rows ? `הקובץ ירד: ${r.rows} שורות` : 'אין תשלומים בתקופה הזו, הקובץ ריק');
    } catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש'); }
    finally { setBusy(false); }
  };
  return (
    <>
      <div className="adm-page-head"><h1>כספים</h1></div>
      {o && (
        <div className="adm-kpis" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div className="adm-kpi"><span className="ic k-mint"><Icon name="doc" /></span><div><small>דמי תפעול שנגבו (30 יום)</small><b>{ils(o.kpi.fees.value)}</b></div></div>
          <div className="adm-kpi"><span className="ic k-sky"><Icon name="cal" /></span><div><small>הזמנות ששולמו (30 יום)</small><b>{o.funnel.paid}</b></div></div>
          <div className="adm-kpi"><span className="ic k-sun"><Icon name="help" /></span><div><small>תשלומי בדיקה (לא כסף אמיתי)</small><b>{ils(o.kpi.fees.test)}</b></div></div>
        </div>
      )}
      <section className="adm-card" style={{ maxWidth: 640 }}>
        <h2 style={{ marginBottom: 6 }}>ייצוא לאקסל</h2>
        <p style={{ color: 'var(--muted)', fontSize: 14, margin: '0 0 14px' }}>כל התשלומים בתקופה: תאריך, הזמנה, פריט, שני הצדדים, סכום, מע״מ, דמי התפעול של כל צד והסכום ששולם ישירות לבעל הפריט. תשלומי בדיקה מסומנים בעמודה נפרדת.</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="adm-field" style={{ margin: 0 }}><label htmlFor="fFrom">מתאריך</label><input id="fFrom" type="date" value={from} onChange={e => setFrom(e.target.value)} /></div>
          <div className="adm-field" style={{ margin: 0 }}><label htmlFor="fTo">עד תאריך</label><input id="fTo" type="date" value={to} onChange={e => setTo(e.target.value)} /></div>
          <button type="button" className="adm-btn primary" disabled={busy || !from || !to || from > to} onClick={run}><Icon name="doc" />{busy ? 'מכינים…' : 'הורדת קובץ'}</button>
        </div>
        {err && <Err text={err} />}
      </section>
      {flash}
    </>
  );
}
