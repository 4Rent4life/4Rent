'use client';
// "ההזמנות שלי": requests to me (as an owner) and my bookings (as a renter).
// Each row says what's going on and what to do next; pending requests can be
// answered right from the list.
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isOpen, rangeShort, statusInfo, timeLeft, whenShort, type BookingRow } from '@/lib/booking';
import { myBookings, setBookingStatus, watchMine } from '@/lib/bookings-client';
import { avatarUrl, mediaUrl } from '@/lib/items';
import { itemPhoto } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { ConfirmDialog, type Confirm } from './ConfirmDialog';
import { Icon } from './Icon';

type Tab = 'owner' | 'renter';

export function Avatar({ name, path, size = 40 }: { name: string | null; path: string | null; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {path
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={avatarUrl(path)} alt="" />
        : (name ?? '?').slice(0, 1)}
    </span>
  );
}

export const coverOf = (r: Pick<BookingRow, 'item_cover_path' | 'item_title'>, w = 160) =>
  r.item_cover_path ? mediaUrl(r.item_cover_path) : itemPhoto({ title: r.item_title }, w);

export function StatusPill({ r }: { r: Pick<BookingRow, 'status' | 'role'> }) {
  const st = statusInfo(r.status, r.role);
  return <span className={`bk-pill ${st.tone}`}><Icon name={st.icon} />{st.label}</span>;
}

export function BookingsPage() {
  const s = useStore();
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab | null>(null);
  const [acting, setActing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<Confirm | null>(null);
  const uid = s.user?.id;

  const load = useCallback(async () => {
    try { setRows(await myBookings()); setErr(''); }
    catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש'); }
  }, []);
  useEffect(() => {
    if (!uid) return;
    load();
    return watchMine(uid, load);
  }, [uid, load]);

  const mine = useMemo(() => ({
    owner: (rows ?? []).filter(r => r.role === 'owner'),
    renter: (rows ?? []).filter(r => r.role === 'renter'),
  }), [rows]);
  const pending = mine.owner.filter(r => r.status === 'requested').length;
  // first visit: open the tab that needs attention
  useEffect(() => {
    if (tab || !rows) return;
    setTab(pending || (mine.owner.length && !mine.renter.length) ? 'owner' : 'renter');
  }, [rows, tab, pending, mine]);

  if (!s.user) return (
    <main id="main" className="wrap bk-page">
      <div className="bk-empty">
        <span className="bk-empty-ic"><Icon name="lock" /></span>
        <h1>ההזמנות שלי</h1>
        <p>כדי לראות בקשות, אישורים והודעות צריך להתחבר.</p>
        <button type="button" className="btn-primary" onClick={() => s.open('auth', 'in')}>התחברות</button>
      </div>
    </main>
  );

  const answer = async (r: BookingRow, to: 'approved' | 'declined', sure = false) => {
    if (to === 'declined' && !sure) {
      setConfirming({ title: 'הפריט לא פנוי בתאריכים האלה?', danger: true, ok: 'כן, לדחות', cancel: 'חזרה',
        text: `נשלח ל${r.other_first_name ?? 'השוכר'} הודעה שהפריט לא פנוי. הוא/היא לא חויב/ה בכלום.`, run: () => answer(r, to, true) });
      return;
    }
    setActing(r.id);
    try {
      await setBookingStatus(r.id, to);
      s.toast(to === 'approved' ? `אישרת. ${r.other_first_name ?? 'השוכר'} קיבל/ה הודעה, והצ'אט ביניכם פתוח` : 'הבקשה נדחתה');
      await load(); s.refreshInbox();
    } catch (e) { s.toast(e instanceof Error ? e.message : 'משהו השתבש. נסו שוב.'); }
    finally { setActing(null); }
  };

  const list = tab ? mine[tab] : [];
  const active = list.filter(r => isOpen(r.status));
  const past = list.filter(r => !isOpen(r.status));
  const unreadIn = (t: Tab) => mine[t].reduce((a, r) => a + (r.status === 'requested' ? 0 : r.unread), 0);

  return (
    <main id="main" className="wrap bk-page">
      <div className="bk-head">
        <h1>ההזמנות שלי</h1>
        <div className="bk-tabs" role="tablist" aria-label="סוג ההזמנות"
          onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setTab(t => (t === 'owner' ? 'renter' : 'owner')); }}>
          {(['owner', 'renter'] as Tab[]).map(t => {
            const badge = t === 'owner' ? pending + unreadIn('owner') : unreadIn('renter');
            return (
              <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls="bk-panel" aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}>
                {t === 'owner' ? 'בקשות אליי' : 'השכרתי מאחרים'}
                {badge > 0 && <span className="pill-count">{badge}<span className="sr-only"> חדשים</span></span>}
              </button>
            );
          })}
        </div>
      </div>

      <section id="bk-panel" role="tabpanel" aria-labelledby={tab ? `tab-${tab}` : undefined} className="bk-panel">
        {err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>}
        {!rows && !err && (
          <ul className="bk-list" aria-busy="true" aria-label="טוען">
            {[0, 1, 2].map(i => <li key={i} className="bk-row sk-row"><span className="sk bk-thumb" /><span className="sk sk-line" /></li>)}
          </ul>
        )}
        {rows && !list.length && (
          <div className="bk-empty">
            <span className="bk-empty-ic"><Icon name={tab === 'owner' ? 'inbox' : 'search'} /></span>
            {tab === 'owner' ? (
              <><h2>עוד אין בקשות על הפריטים שלך</h2><p>כשמישהו ירצה לשכור ממך, הבקשה תופיע כאן ותקבל/י מייל.</p>
                <button type="button" className="btn-primary" onClick={() => s.open('publish', true)}><Icon name="plus" />פרסום פריט</button></>
            ) : (
              <><h2>עוד לא ביקשת לשכור כלום</h2><p>מצאו פריט, בחרו תאריכים ושלחו בקשה. התשובה תגיע לכאן.</p>
                <Link href="/#items" className="btn-primary"><Icon name="search" />לחיפוש פריטים</Link></>
            )}
          </div>
        )}
        {active.length > 0 && <BkList title="פעילות" rows={active} acting={acting} onAnswer={answer} />}
        {past.length > 0 && <BkList title="קודמות" rows={past} acting={acting} onAnswer={answer} muted />}
      </section>
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
    </main>
  );
}

function BkList({ title, rows, acting, onAnswer, muted }: {
  title: string; rows: BookingRow[]; acting: number | null; muted?: boolean;
  onAnswer: (r: BookingRow, to: 'approved' | 'declined') => void;
}) {
  return (
    <>
      <h2 className="bk-sub">{title}</h2>
      <ul className={`bk-list${muted ? ' muted' : ''}`}>
        {rows.map(r => {
          const ask = r.role === 'owner' && r.status === 'requested';
          const left = r.status === 'requested' ? timeLeft(r.expires_at) : null;
          const photo = coverOf(r);
          const preview = r.last_message
            ? `${r.last_message_mine ? 'את/ה: ' : ''}${r.last_message}`
            : r.request_message ? `״${r.request_message}״` : r.role === 'owner' ? 'בקשה חדשה להשכרה' : 'בקשה נשלחה';
          return (
            <li key={r.id} className={`bk-row${r.unread ? ' unread' : ''}${ask ? ' ask' : ''}`}>
              <Link href={`/bookings/${r.id}`} className="bk-main" aria-label={`${r.item_title}, ${r.other_first_name ?? ''}, ${rangeShort(r.first_day, r.last_day)}, ${statusInfo(r.status, r.role).label}${r.unread ? `, ${r.unread} חדשות` : ''}`}>
                <span className="bk-thumb">
                  {photo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={photo} alt="" loading="lazy" />
                    : <Icon name="key" />}
                  <Avatar name={r.other_first_name} path={r.other_avatar_path} size={26} />
                </span>
                <span className="bk-txt">
                  <span className="bk-top">
                    <b>{r.other_first_name ?? '—'}</b>
                    <small>{whenShort(r.last_message_at ?? r.created_at)}</small>
                  </span>
                  <span className="bk-item">{r.item_title} · {rangeShort(r.first_day, r.last_day)}</span>
                  <span className="bk-bottom">
                    <span className="bk-preview">{preview}</span>
                    {r.unread > 0 && <span className="pill-count" aria-hidden="true">{r.unread}</span>}
                  </span>
                  <span className="bk-meta"><StatusPill r={r} />{left && <span className="bk-left"><Icon name="clock" />{left} לענות</span>}</span>
                </span>
              </Link>
              {ask && (
                <div className="bk-actions">
                  <button type="button" className="btn-primary sm" disabled={acting === r.id} onClick={() => onAnswer(r, 'approved')}><Icon name="check" />פנוי, מאשר/ת</button>
                  <button type="button" className="btn-ghost sm" disabled={acting === r.id} onClick={() => onAnswer(r, 'declined')}>לא פנוי</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
