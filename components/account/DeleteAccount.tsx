'use client';
// /account/details: "delete my account", with a popup that says what it means.
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { deleteAccount } from '@/lib/account';
import { errorText } from '@/lib/errors';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

export function DeleteAccount() {
  const s = useStore();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const close = useCallback(() => { setOpen(false); setErr(''); }, []);
  const confirm = async () => {
    setBusy(true); setErr('');
    try {
      await deleteAccount();
      router.push('/');
      await s.logout();
      s.toast('החשבון נמחק');
    } catch (e) { setErr(errorText(e)); }
    finally { setBusy(false); }
  };
  return (
    <section className="acc-card" aria-labelledby="accDel">
      <h2 id="accDel">מחיקת חשבון</h2>
      <button type="button" className="link-btn danger acc-del-open" onClick={() => setOpen(true)}>מחיקת החשבון שלי</button>
      <Modal open={open} onClose={close} className="modal acc-del" labelledBy="accDelTitle" describedBy="accDelText">
        <div className="gate">
          <span className="gate-ic"><Icon name="alert" /></span>
          <h2 id="accDelTitle" tabIndex={-1} data-autofocus>למחוק את החשבון?</h2>
          <p id="accDelText">הפריטים שפרסמת יוסרו מהאתר, בקשות שעוד לא אושרו יבוטלו, ולא תהיה יותר כניסה לחשבון הזה. ביקורות והשכרות קודמות יישארו. אפשר לפתוח בהמשך חשבון חדש.</p>
          {err && <p className="form-alert" role="alert"><Icon name="x" />{err}</p>}
          <div className="gate-actions">
            <button type="button" className="btn-primary" onClick={close} disabled={busy}>לא, להשאיר</button>
            <button type="button" className="btn-ghost" onClick={confirm} disabled={busy} aria-busy={busy}>{busy ? 'מוחקים…' : 'כן, למחוק'}</button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
