'use client';
// /account/details: photo, name, phone, username (UsernameChange) and marketing messages.
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { fmtPhone, marketingConsent, saveDetails, setMarketingConsent } from '@/lib/account';
import { useStore } from '@/lib/store';
import { AvatarPicker } from './AvatarPicker';
import { UsernameChange } from './UsernameChange';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';

// ---------------------------------------------------------------------------
// Details: photo, name and phone, marketing consent (the password is changed through "שכחתי סיסמה")
// ---------------------------------------------------------------------------
export function AccountDetails() {
  const s = useStore();
  const u = s.user!;
  return (
    <>
      <div className="bk-head"><h1>עדכון פרטים</h1></div>
      <div className="acc-forms">
        <section className="acc-card" aria-label="תמונת פרופיל">
          <AvatarPicker />
        </section>
        <DetailsForm key={`${u.first}|${u.last}|${u.phone}`} />
        <section className="acc-card" aria-label="שם משתמש"><UsernameChange /></section>
        <MarketingForm />
      </div>
    </>
  );
}

function DetailsForm() {
  const s = useStore();
  const u = s.user!;
  const start = { first: u.first, last: u.last, phone: u.phone ? fmtPhone(u.phone) : '' };
  const [f, setF] = useState(start);
  const [err, setErr] = useState<{ field?: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = f.first !== start.first || f.last !== start.last || f.phone.replace(/\D/g, '') !== start.phone.replace(/\D/g, '');
  const set = (k: keyof typeof f) => (e: ChangeEvent<HTMLInputElement>) => { setF(v => ({ ...v, [k]: e.target.value })); setErr(null); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.first.trim()) return setErr({ field: 'first', text: 'כתבו שם פרטי' });
    if (!f.last.trim()) return setErr({ field: 'last', text: 'כתבו שם משפחה' });
    if (!/^05\d{8}$/.test(f.phone.replace(/\D/g, '').replace(/^972/, '0'))) return setErr({ field: 'phone', text: 'מספר נייד ישראלי, למשל 050-1234567' });
    setBusy(true);
    try { await saveDetails(f); await s.refreshUser(); s.toast('הפרטים עודכנו'); }
    catch (e2) { setErr({ text: errorText(e2), field: (e2 as { field?: string }).field }); }
    finally { setBusy(false); }
  };
  const bad = (k: string) => (err?.field === k ? { 'aria-invalid': true, 'aria-describedby': 'dErr' } : {});
  return (
    <form className="acc-card publish-form" aria-labelledby="dInfo" noValidate onSubmit={submit}>
      <h2 id="dInfo">פרטים אישיים</h2>
      <div className="acc-row2">
        <div className="f"><label htmlFor="dFirst">שם פרטי</label><input id="dFirst" autoComplete="given-name" value={f.first} onChange={set('first')} {...bad('first')} /></div>
        <div className="f"><label htmlFor="dLast">שם משפחה</label><input id="dLast" autoComplete="family-name" value={f.last} onChange={set('last')} {...bad('last')} /></div>
      </div>
      <div className="f"><label htmlFor="dPhone">טלפון נייד</label>
        <input id="dPhone" type="tel" inputMode="tel" autoComplete="tel-national" dir="ltr" value={f.phone} onChange={set('phone')} {...bad('phone')} /></div>
      <p className="hint-sm">אחרים רואים רק את השם הפרטי. שם המשפחה והטלפון נמסרים לצד השני רק אחרי תשלום דמי השריון.</p>
      <dl className="acc-details">
        <div><dt>מייל</dt><dd dir="ltr">{u.email}</dd></div>
      </dl>
      <p className="hint-sm">שם המשתמש משנים בכרטיס למטה. את המייל אי אפשר לשנות כאן. צריך? כתבו לנו דרך &quot;צור קשר&quot; בתחתית האתר.</p>
      <div role="alert" id="dErr">{err && <p className="form-alert"><Icon name="x" />{err.text}</p>}</div>
      <button className="btn-primary" type="submit" disabled={busy || !dirty} aria-busy={busy}>{busy ? 'שומרים…' : 'שמירת השינויים'}</button>
    </form>
  );
}

function MarketingForm() {
  const s = useStore();
  const uid = s.user!.id;
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { marketingConsent(uid).then(setOn, () => setOn(false)); }, [uid]);
  const flip = async (v: boolean) => {
    setBusy(true);
    try { await setMarketingConsent(uid, v); setOn(v); s.toast(v ? 'נשלח לך עדכונים ומבצעים במייל' : 'לא נשלח לך יותר מיילי שיווק'); }
    catch (e) { s.toast(errorText(e), 'err'); }
    finally { setBusy(false); }
  };
  return (
    <section className="acc-card" aria-labelledby="dMk">
      <h2 id="dMk">עדכונים ומבצעים</h2>
      <label className="remember acc-check">
        <input type="checkbox" checked={!!on} disabled={on === null || busy} onChange={e => flip(e.target.checked)} />
        <span className="remember-box" aria-hidden="true">
          <svg viewBox="0 0 24 24" style={{ width: 15, height: 15 }}><polygon points="2,12.97 4.28,10.69 9.1,15.25 19.58,3.9 22,6.18 9.1,20.07" /></svg>
        </span>
        <span>לקבל במייל עדכונים, טיפים ומבצעים מ-4Rent</span>
      </label>
      <p className="hint-sm">מיילים על הזמנות, הודעות ואבטחת החשבון נשלחים בכל מקרה.</p>
    </section>
  );
}
