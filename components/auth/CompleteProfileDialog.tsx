'use client';
// A new Google account must finish sign-up here: name, mobile phone, terms, marketing.
// It cannot be closed (only "יציאה מהחשבון").
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { completeProfile, digits } from '@/lib/account';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { errorText } from '@/lib/errors';
import { COMPANY } from '@/components/info/LegalTexts';

// Google sign-up, last step: Google gave the name and a verified email; the site still needs
// the mobile phone (the contact after payment) and the terms. It cannot be skipped: the only
// other way out is signing out.
export function CompleteProfileDialog() {
  const s = useStore();
  const path = usePathname();
  const u = s.user;
  const open = !!u?.needsSetup && !path.startsWith('/auth/');
  const [f, setF] = useState({ first: '', last: '', phone: '' });
  const [terms, setTerms] = useState(false), [marketing, setMarketing] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState('');
  const [busy, setBusy] = useState(false);
  const uid = u?.id;
  useEffect(() => {
    if (open && u) setF({ first: u.first, last: u.last, phone: u.phone ? u.phone.replace(/^972/, '0') : '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, uid]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(v => ({ ...v, [k]: e.target.value }));
  const ids: Record<string, string> = { first: 'cpFirst', last: 'cpLast', phone: 'cpPhone', terms: 'cpTerms' };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert('');
    const next: Record<string, string> = {};
    if (!f.first.trim()) next.first = 'כתבו שם פרטי';
    if (!f.last.trim()) next.last = 'כתבו שם משפחה';
    if (!/^05\d{8}$/.test(digits(f.phone))) next.phone = 'כתבו מספר נייד ישראלי בן 10 ספרות, למשל 050-1234567';
    if (!terms) next.terms = 'כדי לפתוח חשבון צריך לאשר את התקנון';
    setErrs(next);
    const bad = ['first', 'last', 'phone', 'terms'].find(k => next[k]);
    if (bad) { document.getElementById(ids[bad])?.focus(); return; }
    setBusy(true);
    try {
      await completeProfile({ ...f, marketing });
      await s.refreshUser();
      s.toast(`החשבון נוצר. ברוכים הבאים, ${f.first.trim()}!`);
      s.runPending();
    } catch (e2) {
      const field = (e2 as { field?: string }).field;
      if (field && ids[field]) { setErrs({ [field]: errorText(e2) }); document.getElementById(ids[field])?.focus(); }
      else setAlert(`${errorText(e2)} אם זה חוזר, כתבו לנו ל-${COMPANY.email}.`);
    } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={() => {}} locked closeButton={false} className="modal modal-sm" labelledBy="cpTitle">
      <div className="auth">
        <form className="publish-form" noValidate onSubmit={submit}>
          <h2 id="cpTitle">עוד רגע וסיימנו</h2>
          <p className="g-sub">Google שיתפו איתנו את השם והמייל{u?.email ? <> (<bdi dir="ltr">{u.email}</bdi>)</> : null}. חסרים רק כמה פרטים.</p>
          <div className="f2">
            <div className="f"><label htmlFor="cpFirst">שם פרטי</label><input id="cpFirst" autoComplete="given-name" maxLength={40} value={f.first} onChange={set('first')} aria-invalid={!!errs.first || undefined} /><p className="err" role="alert">{errs.first}</p></div>
            <div className="f"><label htmlFor="cpLast">שם משפחה</label><input id="cpLast" autoComplete="family-name" maxLength={40} value={f.last} onChange={set('last')} aria-invalid={!!errs.last || undefined} /><p className="err" role="alert">{errs.last}</p></div>
          </div>
          <div className="f"><label htmlFor="cpPhone">טלפון נייד</label>
            <input id="cpPhone" type="tel" inputMode="tel" autoComplete="tel" placeholder="050-0000000" dir="ltr" value={f.phone} onChange={set('phone')} aria-describedby="cpPhoneHint" aria-invalid={!!errs.phone || undefined} />
            <p className="hint-sm" id="cpPhoneHint">נחשף לצד השני רק אחרי תשלום על הזמנה, כדי לתאם איסוף.</p><p className="err" role="alert">{errs.phone}</p></div>
          <div className="f checks">
            <label className="check">
              <input id="cpTerms" type="checkbox" checked={terms} onChange={e => { setTerms(e.target.checked); setErrs(x => ({ ...x, terms: '' })); }} aria-invalid={!!errs.terms || undefined} aria-describedby="cpTermsErr" />
              <span>קראתי ואישרתי את <button type="button" className="link-btn" onClick={() => s.open('legal', 'terms')}>התקנון</button> ואת <button type="button" className="link-btn" onClick={() => s.open('legal', 'privacy')}>מדיניות הפרטיות</button></span>
            </label>
            <p className="err" id="cpTermsErr" role="alert">{errs.terms}</p>
            <label className="check">
              <input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)} />
              <span>אשמח לקבל עדכונים והצעות מ-4Rent (לא חובה, אפשר להסיר בכל עת)</span>
            </label>
          </div>
          <div role="alert">{alert && <p className="form-alert"><Icon name="x" />{alert}</p>}</div>
          <button className="btn-primary wide" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'שומרים…' : 'סיום ההרשמה'}</button>
          <div className="auth-links"><button type="button" className="link-btn" onClick={() => s.logout()}>יציאה מהחשבון</button></div>
        </form>
      </div>
    </Modal>
  );
}
