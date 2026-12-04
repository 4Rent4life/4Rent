'use client';
// Pickup day: both sides confirm the handover; when both did, the rental starts.
import { useEffect, useState } from 'react';
import { type BookingRow } from '@/lib/booking';
import { confirmPickup } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';

export function ConfirmBox({ b, other, canConfirm, myOk, theirOk, onDone, demo }: {
  b: BookingRow; other: string; canConfirm: boolean; myOk: string | null; theirOk: string | null; onDone: () => void; demo?: boolean;
}) {
  const s = useStore();
  const [good, setGood] = useState(false), [shows, setShows] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { if (!myOk) { setGood(false); setShows(false); } }, [myOk]);
  if (myOk) return (
    <section className="pk-card pk-confirm" aria-live="polite">
      <h2>אישרת את מצב הפריט<span className="pk-ok yes"><Icon name="check" />אישרת</span></h2>
      <p className="pk-none">{theirOk ? 'שניכם אישרתם. מעדכנים…' : `מחכים לאישור של ${other}. ברגע שגם ${other} יאשר, המסירה תירשם ויופיע כאן סכום התשלום.`}</p>
    </section>
  );
  const confirm = async () => {
    if (demo) { s.toast('זו תצוגה לדוגמה'); return; }
    setBusy(true); setErr('');
    try { await confirmPickup(b.id); s.toast(theirOk ? 'שניכם אישרתם. הפריט נמסר!' : 'האישור נשמר'); onDone(); s.refreshInbox(); }
    catch (e) { setErr(errorText(e, 'לא הצלחנו לשמור. נסו שוב.')); }
    finally { setBusy(false); }
  };
  const box = (on: boolean, set: (v: boolean) => void, text: string) => (
    <label className="remember">
      <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} disabled={!canConfirm} />
      <span className="remember-box" aria-hidden="true"><svg viewBox="0 0 24 24" style={{ width: 14, height: 14 }}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
      <span>{text}</span>
    </label>
  );
  return (
    <section className="pk-card pk-confirm" aria-labelledby="pkConf">
      <h2 id="pkConf">אישור מצב הפריט</h2>
      {!canConfirm && <p className="pk-none">קודם מעלים לפחות תמונה או סרטון אחד של הפריט.</p>}
      <div className="checks">
        {box(good, setGood, 'הפריט במצב טוב ותקין')}
        {box(shows, setShows, 'התמונות והסרטונים מציגים את הפריט כמו שהוא עכשיו')}
      </div>
      {theirOk && <p className="hint-sm">{other} כבר אישר. אחרי האישור שלך המסירה נרשמת.</p>}
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      <button type="button" className="btn-primary" disabled={!canConfirm || !good || !shows || busy} aria-busy={busy} onClick={confirm}>
        <Icon name="check" />{busy ? 'שומרים…' : 'אישור מצב הפריט'}
      </button>
    </section>
  );
}
