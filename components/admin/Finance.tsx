'use client';
// Money at a glance and the Excel report for the accountant.
import { useState } from 'react';
import { adminCall, dayName, ils, useAdmin } from '@/lib/admin-client';
import type { Overview } from '@/lib/admin-types';
import { Icon } from '@/components/ui/Icon';
import { Err, Help, useFlash } from './ui';
import { errorText } from '@/lib/errors';

const iso = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const PRESETS: [string, () => [string, string]][] = [
  ['החודש', () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), iso(n)]; }],
  ['החודש הקודם', () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), iso(new Date(n.getFullYear(), n.getMonth(), 0))]; }],
  ['מתחילת השנה', () => { const n = new Date(); return [iso(new Date(n.getFullYear(), 0, 1)), iso(n)]; }],
];

export function AdminFinance() {
  const [[from, to], setRange] = useState<[string, string]>(PRESETS[0][1]());
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [flash, say] = useFlash();
  const { data: o } = useAdmin<Overview>('overview', { range: 30 });
  const run = async () => {
    setBusy(true); setErr('');
    try {
      const r = await adminCall<{ base64: string; filename: string; rows: number; real: number; test: number }>('export', { from, to });
      const bytes = Uint8Array.from(atob(r.base64), c => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a'); a.href = url; a.download = r.filename; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      say(r.rows ? `הקובץ ירד: ${r.real} תשלומים אמיתיים${r.test ? `, ${r.test} תשלומי בדיקה בגיליון נפרד` : ''}` : 'הקובץ ירד. אין תשלומים בתקופה הזו');
    } catch (e) { setErr(errorText(e, 'משהו השתבש')); }
    finally { setBusy(false); }
  };
  return (
    <>
      <div className="adm-page-head"><h1>כספים</h1></div>
      {o && (
        <>
          <p className="page-lead">30 הימים האחרונים ({dayName(o.period.from)} – {dayName(o.period.to)}).</p>
          <div className="adm-kpis three">
            <div className="adm-kpi"><span className="ic k-mint" aria-hidden="true"><Icon name="doc" /></span><div><span className="kpi-l">דמי תפעול שנגבו<Help id="h-f1">דמי התפעול שנכנסו בפועל (כולל מע״מ), פחות החזרים. בלי תשלומי בדיקה.</Help></span><b>{ils(o.kpi.fees.value)}</b></div></div>
            <div className="adm-kpi"><span className="ic k-sky" aria-hidden="true"><Icon name="cal" /></span><div><span className="kpi-l">הזמנות ששולמו</span><b>{o.funnel.paid}</b></div></div>
            <div className="adm-kpi"><span className="ic k-sun" aria-hidden="true"><Icon name="help" /></span><div><span className="kpi-l">תשלומי בדיקה<Help id="h-f2">תשלומים מאתר הבדיקות, בלי כסף אמיתי. לא נכנסים לדיווח.</Help></span><b>{ils(o.kpi.fees.test)}</b></div></div>
          </div>
        </>
      )}
      <section className="adm-card fin-card" aria-labelledby="finX">
        <h2 id="finX">דוח לרואה החשבון (אקסל)</h2>
        <div className="fin-presets" role="group" aria-label="תקופות מוכנות">
          {PRESETS.map(([l, f]) => { const [a, b] = f(); return <button key={l} type="button" className="adm-btn sm" aria-pressed={from === a && to === b} onClick={() => setRange([a, b])}>{l}</button>; })}
        </div>
        <div className="fin-dates">
          <div className="adm-field"><label htmlFor="fFrom">מתאריך</label><input id="fFrom" type="date" value={from} max={to} onChange={e => setRange([e.target.value, to])} /></div>
          <div className="adm-field"><label htmlFor="fTo">עד תאריך</label><input id="fTo" type="date" value={to} min={from} onChange={e => setRange([from, e.target.value])} /></div>
          <button type="button" className="adm-btn primary" disabled={busy || !from || !to || from > to} aria-busy={busy} onClick={run}><Icon name="doc" />{busy ? 'מכינים את הקובץ…' : 'הורדת דוח אקסל'}</button>
        </div>
        {err && <Err text={err} />}
        <h3 className="sub-h">מה יש בקובץ</h3>
        <ol className="fin-sheets">
          <li><b>סיכום:</b> דמי תפעול ברוטו, החזרים, נטו, מתוכם מע״מ, הכנסה לפני מע״מ, מספר הזמנות, שווי ההשכרות, ופירוט לפי חודש עם שורת סה״כ.</li>
          <li><b>תשלומים:</b> כל תשלום בשורה: תאריך, הזמנה, פריט, שני הצדדים, סכום, מע״מ, דמי התפעול של כל צד והסכום ששולם ישירות לבעל הפריט. עם סינון בכל עמודה ושורת סה״כ.</li>
          <li><b>תשלומי בדיקה:</b> בגיליון נפרד, כדי שלא ייכנסו לדיווח בטעות.</li>
          <li><b>הסבר:</b> מה אומרים כל עמודה וכל מונח.</li>
        </ol>
        <p className="muted-s">הקובץ בנוי לפי הנחיות הנגישות של Microsoft: טבלאות אמיתיות עם שורת כותרת, שמות גיליונות ברורים, בלי תאים ממוזגים, מימין לשמאל, וצבעים בניגודיות גבוהה.</p>
      </section>
      {flash}
    </>
  );
}
