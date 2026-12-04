'use client';
// "ההזמנות שלי": requests to me (as an owner), my bookings (as a renter) and the items I published.
// Each row says what's going on and what to do next; pending requests can be
// answered right from the list.
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { chatOpen, didNotHappen, isOpen, isUpcoming, rangeShort, tookPlace, statusInfo, timeLeft, whenShort, type BookingRow } from '@/lib/booking';
import { myBookings, myItems, setBookingStatus, setItemStatus, updateItemPrice, watchMine, type MyItem } from '@/lib/bookings-client';
import { avatarUrl, mediaUrl } from '@/lib/items';
import { itemPhoto } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { ConfirmDialog, type Confirm } from './ConfirmDialog';
import { Icon } from './Icon';
import { Modal } from './Modal';

type Tab = 'upcoming' | 'past';
const TABS: Tab[] = ['upcoming', 'past'];
const TAB_LABEL: Record<Tab, string> = { upcoming: 'הזמנות עתידיות', past: 'הזמנות קודמות' };

/** My bookings (both sides) and the items I published, kept live. */
export function useMine() {
  const s = useStore();
  const uid = s.user?.id;
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [items, setItems] = useState<MyItem[] | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try {
      const [b, i] = await Promise.all([myBookings(), uid ? myItems(uid) : Promise.resolve([])]);
      setRows(b); setItems(i); setErr('');
    } catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש'); }
  }, [uid]);
  useEffect(() => {
    if (!uid) return;
    load();
    return watchMine(uid, load);
  }, [uid, load]);
  const mine = useMemo(() => ({
    owner: (rows ?? []).filter(r => r.role === 'owner'),
    renter: (rows ?? []).filter(r => r.role === 'renter'),
  }), [rows]);
  return { rows, items, err, load, mine };
}
export type Mine = ReturnType<typeof useMine>;
/** The personal area loads the lists once (AccountShell) and every section reads them from here. */
export const MineCtx = createContext<Mine | null>(null);
export const useMineCtx = () => {
  const v = useContext(MineCtx);
  if (!v) throw new Error('useMineCtx must be used inside AccountShell');
  return v;
};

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

/** view "bookings": requests to me and my rentals. view "items": the items I published. */
export function BookingsPage({ view = 'bookings' }: { view?: 'bookings' | 'items' }) {
  const s = useStore();
  const { rows, items, err, load, mine } = useMineCtx();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [acting, setActing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<Confirm | null>(null);

  const pending = mine.owner.filter(r => r.status === 'requested').length;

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

  const byStart = (a: BookingRow, b: BookingRow) => a.first_day.localeCompare(b.first_day);
  const byEndDesc = (a: BookingRow, b: BookingRow) => b.last_day.localeCompare(a.last_day);
  const all = rows ?? [];
  const toMe = all.filter(r => r.role === 'owner' && isUpcoming(r)).sort(byStart);
  const fromMe = all.filter(r => r.role === 'renter' && isUpcoming(r)).sort(byStart);
  const done = all.filter(tookPlace).sort(byEndDesc);
  const gone = all.filter(didNotHappen).sort(byEndDesc);
  const upcomingBadge = pending + [...toMe, ...fromMe].reduce((a, r) => a + (r.status === 'requested' ? 0 : r.unread), 0);
  const step = (dir: 1 | -1) => setTab(t => TABS[(TABS.indexOf(t) + dir + TABS.length) % TABS.length]);

  const [pricing, setPricing] = useState<MyItem | null>(null);
  // pause / resume / remove one of my items
  const itemAction = async (it: MyItem, to: 'active' | 'paused' | 'removed', sure = false) => {
    const open = mine.owner.filter(r => r.item_id === it.id && isOpen(r.status)).length;
    if (to === 'removed' && !sure) {
      setConfirming({ title: `להסיר את ${it.title}?`, danger: true, ok: 'כן, להסיר', cancel: 'חזרה',
        text: open ? `יש ${open} הזמנות פתוחות על הפריט. הן לא יבוטלו אוטומטית, כדאי לתאם קודם עם השוכרים. הפריט ייעלם מהאתר.` : 'הפריט ייעלם מהאתר ומהחיפוש. אי אפשר לבטל את ההסרה.',
        run: () => itemAction(it, to, true) });
      return;
    }
    setActing(-it.id);
    try {
      await setItemStatus(it.id, to);
      s.toast(to === 'paused' ? 'הפריט הושהה ולא מופיע באתר' : to === 'active' ? 'הפריט חזר להופיע באתר' : 'הפריט הוסר');
      await load();
    } catch (e) { s.toast(e instanceof Error ? e.message : 'משהו השתבש. נסו שוב.'); }
    finally { setActing(null); }
  };

  const loading = !err && (view === 'items' ? !items : !rows) && (
    <ul className="bk-list" aria-busy="true" aria-label="טוען">
      {[0, 1, 2].map(i => <li key={i} className="bk-row sk-row"><span className="sk bk-thumb" /><span className="sk sk-line" /></li>)}
    </ul>
  );
  const failed = err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>;

  if (view === 'items') return (
    <>
      <div className="bk-head">
        <h1>המודעות שלי</h1>
      </div>
      {failed}{loading}
      {items && <ItemsList items={items} bookings={mine.owner} acting={acting} onAction={itemAction} onPublish={() => s.open('publish', true)} onPrice={setPricing} />}
      <PriceDialog it={pricing} onClose={() => setPricing(null)} onSaved={async () => { setPricing(null); s.toast('המחיר עודכן'); await load(); }} />
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
    </>
  );

  return (
    <>
      <div className="bk-head">
        <h1>ההזמנות שלי</h1>
        <div className="bk-tabs" role="tablist" aria-label="סוג ההזמנות"
          onKeyDown={e => { if (e.key === 'ArrowLeft') step(1); if (e.key === 'ArrowRight') step(-1); }}>
          {TABS.map(t => {
            const badge = t === 'upcoming' ? upcomingBadge : 0;
            return (
              <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls="bk-panel" aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}>
                {TAB_LABEL[t]}
                {badge > 0 && <span className="pill-count">{badge}<span className="sr-only"> חדשים</span></span>}
              </button>
            );
          })}
        </div>
      </div>

      <section id="bk-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="bk-panel">
        {failed}{loading}
        {rows && tab === 'upcoming' && (
          <>
            <BkList title="בקשות להשכרה אליי" rows={toMe} acting={acting} onAnswer={answer}
              empty={<>כשמישהו יבקש לשכור פריט שלך, הבקשה תופיע כאן ויישלח מייל. <button type="button" className="link-btn" onClick={() => s.open('publish', true)}>לפרסום פריט</button></>} />
            <BkList title="בקשות שהגשתי" rows={fromMe}
              empty={<>מוצאים פריט, בוחרים תאריכים ושולחים בקשה. התשובה תגיע לכאן. <Link href="/#items" className="link-btn">לחיפוש פריטים</Link></>} />
          </>
        )}
        {rows && tab === 'past' && (
          <>
            <BkList title="הסתיימו בהצלחה" rows={done} muted empty="השכרות שהתקיימו יופיעו כאן אחרי התאריכים שלהן." />
            <BkList title="בוטלו או לא יצאו לפועל" rows={gone} muted empty="אין הזמנות שבוטלו." />
          </>
        )}
      </section>
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}

export function BkList({ title, rows, acting, onAnswer, muted, empty }: {
  title: string; rows: BookingRow[]; acting?: number | null; muted?: boolean;
  onAnswer?: (r: BookingRow, to: 'approved' | 'declined') => void;   // without it: rows only, no answer buttons
  empty?: ReactNode;                                                   // shown under the title when there are no rows
}) {
  if (!rows.length) return empty ? <><h2 className="bk-sub">{title}</h2><p className="bk-none">{empty}</p></> : null;
  return (
    <>
      <h2 className="bk-sub">{title}{rows.length > 1 && <span className="tab-n"> {rows.length}</span>}</h2>
      <ul className={`bk-list${muted ? ' muted' : ''}`}>
        {rows.map(r => {
          const ask = !!onAnswer && r.role === 'owner' && r.status === 'requested';
          const left = r.status === 'requested' ? timeLeft(r.expires_at) : null;
          const photo = coverOf(r);
          const chat = chatOpen(r.status);
          // before the chat opens: the request note; afterwards a button into the chat (no message preview)
          const preview = chat ? null
            : r.request_message ? `״${r.request_message}״` : r.role === 'owner' ? 'בקשה חדשה להשכרה' : 'בקשה נשלחה';
          const pickupDay = r.status === 'paid' && r.first_day.slice(0, 10) <= new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
          const payNow = r.role === 'renter' && r.status === 'approved';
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
                  {preview && (
                    <span className="bk-bottom">
                      <span className="bk-preview">{preview}</span>
                      {r.unread > 0 && <span className="pill-count" aria-hidden="true">{r.unread}</span>}
                    </span>
                  )}
                  <span className="bk-meta"><StatusPill r={r} />{left && <span className="bk-left"><Icon name="clock" />{left} לענות</span>}</span>
                </span>
              </Link>
              {ask && (
                <div className="bk-actions">
                  <button type="button" className="btn-primary sm" disabled={acting === r.id} onClick={() => onAnswer?.(r, 'approved')}><Icon name="check" />פנוי, מאשר/ת</button>
                  <button type="button" className="btn-ghost sm" disabled={acting === r.id} onClick={() => onAnswer?.(r, 'declined')}>לא פנוי</button>
                </div>
              )}
              {chat && (
                <div className="bk-actions">
                  {pickupDay && <Link href={`/bookings/${r.id}/pickup`} className="btn-primary sm"><Icon name="camera" />יום האיסוף</Link>}
                  {payNow && <Link href={`/bookings/${r.id}`} className="btn-primary sm"><Icon name="lock" />לתשלום דמי התפעול</Link>}
                  <Link href={`/bookings/${r.id}`} className={`${pickupDay || payNow ? 'btn-ghost' : 'btn-primary'} sm bk-chat-btn`}
                    aria-label={`כניסה לצ'אט עם ${r.other_first_name ?? ''}${r.unread ? `, ${r.unread} הודעות חדשות` : ''}`}>
                    <Icon name="chat" />כניסה לצ&apos;אט{r.unread > 0 && <span className="pill-count" aria-hidden="true">{r.unread}</span>}
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const ITEM_STATUS: Record<MyItem['status'], { label: string; tone: 'ok' | 'wait' | 'bad' }> = {
  active: { label: 'מפורסם', tone: 'ok' }, paused: { label: 'מושהה', tone: 'wait' }, draft: { label: 'טיוטה', tone: 'wait' },
  pending_review: { label: 'בבדיקה', tone: 'wait' }, rejected: { label: 'נדחה', tone: 'bad' }, removed: { label: 'הוסר', tone: 'bad' },
};
const UNIT_SHORT: Record<string, string> = { day: 'ליום', weekend: 'לסופ״ש', week: 'לשבוע', event: 'לאירוע' };

/** Change price, weekly price and deposit after publishing. */
function PriceDialog({ it, onClose, onSaved }: { it: MyItem | null; onClose: () => void; onSaved: () => void }) {
  const [price, setPrice] = useState(''), [unit, setUnit] = useState('day'), [week, setWeek] = useState(''), [deposit, setDeposit] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => {
    if (!it) return;
    setPrice(String(it.price_agorot / 100)); setUnit(it.price_unit);
    setWeek(it.week_price_agorot ? String(it.week_price_agorot / 100) : ''); setDeposit(it.deposit_agorot ? String(it.deposit_agorot / 100) : '');
    setErr('');
  }, [it]);
  const v = +price || 0, w = unit === 'day' ? +week || 0 : 0, dep = +deposit || 0;
  const save = async () => {
    if (!(v >= 20)) { setErr('מחיר מינימלי הוא ₪20'); return; }
    if (w && w >= v * 7) { setErr('המחיר השבועי צריך להיות נמוך משבעה ימים במחיר יומי'); return; }
    setBusy(true); setErr('');
    try { await updateItemPrice(it!.id, { price: v, unit, week: w || null, deposit: dep || null }); onSaved(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש'); }
    finally { setBusy(false); }
  };
  return (
    <Modal open={!!it} onClose={() => { if (!busy) onClose(); }} className="modal modal-sm" labelledBy="priceTitle">
      {it && (
        <div className="modal-body publish-form">
          <h2 id="priceTitle" tabIndex={-1} data-autofocus>עריכת מחיר</h2>
          <p className="hint-sm">{it.title}. הזמנות שכבר נשלחו או אושרו נשארות במחיר שבו הוזמנו.</p>
          <div className="f2">
            <div className="f"><label htmlFor="epPrice">מחיר</label>
              <input id="epPrice" type="number" inputMode="numeric" min={20} value={price} onChange={e => setPrice(e.target.value)} /></div>
            <div className="f"><label htmlFor="epUnit">לכל</label>
              <select id="epUnit" value={unit} onChange={e => setUnit(e.target.value)}>{Object.entries(UNIT_SHORT).map(([k, l]) => <option key={k} value={k}>{String(l).replace(/^ל/, '')}</option>)}</select></div>
          </div>
          {unit === 'day' && <div className="f"><label htmlFor="epWeek">מחיר לשבוע שלם <span className="opt">(אופציונלי)</span></label>
            <input id="epWeek" type="number" inputMode="numeric" min={20} value={week} onChange={e => setWeek(e.target.value)} /></div>}
          <div className="f"><label htmlFor="epDep">פיקדון <span className="opt">(אופציונלי)</span></label>
            <input id="epDep" type="number" inputMode="numeric" min={0} value={deposit} onChange={e => setDeposit(e.target.value)} /></div>
          {v >= 20 && <p className="hint">שוכרים יראו ₪{Math.ceil(v * 1.075 - 1e-9)} {UNIT_SHORT[unit] ?? ''}{w ? ` · ₪${Math.ceil(w * 1.075 - 1e-9)} לשבוע` : ''}.</p>}
          <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
          <button type="button" className="btn-primary wide" disabled={busy} aria-busy={busy} onClick={save}>{busy ? 'שומרים…' : 'שמירה'}</button>
        </div>
      )}
    </Modal>
  );
}

function ItemsList({ items, bookings, acting, onAction, onPublish, onPrice }: {
  items: MyItem[]; bookings: BookingRow[]; acting: number | null;
  onAction: (it: MyItem, to: 'active' | 'paused' | 'removed') => void; onPublish: () => void; onPrice: (it: MyItem) => void;
}) {
  if (!items.length) return (
    <div className="bk-empty">
      <span className="bk-empty-ic"><Icon name="key" /></span>
      <h2>עוד לא פרסמת פריטים</h2>
      <p>יש לך משהו שעומד בבית? פרסמו אותו, והוא יופיע כאן ובאתר.</p>
      <button type="button" className="btn-primary" onClick={onPublish}><Icon name="plus" />פרסום פריט</button>
    </div>
  );
  return (
    <>
      <div className="my-items-head">
        <h2 className="bk-sub">{items.length} פריטים</h2>
        <button type="button" className="btn-ghost sm" onClick={onPublish}><Icon name="plus" />פריט חדש</button>
      </div>
      <ul className="bk-list my-items">
        {items.map(it => {
          const st = ITEM_STATUS[it.status];
          const reqs = bookings.filter(b => b.item_id === it.id);
          const waiting = reqs.filter(b => b.status === 'requested').length;
          const live = reqs.filter(b => ['approved', 'paid', 'picked_up'].includes(b.status)).length;
          const photo = it.cover ?? itemPhoto({ title: it.title }, 160);
          const busy = acting === -it.id;
          return (
            <li key={it.id} className={`bk-row${it.status !== 'active' ? ' dim' : ''}`}>
              <Link href={`/item/${it.id}`} className="bk-main" aria-label={`${it.title}, ${st.label}, ₪${it.price_agorot / 100} ${UNIT_SHORT[it.price_unit] ?? ''}`}>
                <span className="bk-thumb">
                  {photo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={photo} alt="" loading="lazy" />
                    : <Icon name="key" />}
                </span>
                <span className="bk-txt">
                  <span className="bk-top"><b>{it.title}</b><small>{whenShort(it.created_at)}</small></span>
                  <span className="bk-item">₪{(it.price_agorot / 100).toLocaleString('he-IL')} {UNIT_SHORT[it.price_unit] ?? ''}{it.city ? ` · ${it.city}` : ''}</span>
                  <span className="bk-meta">
                    <span className={`bk-pill ${st.tone}`}>{st.label}</span>
                    <span className="mi-stat"><Icon name="eye" />{it.views.toLocaleString('he-IL')} צפיות</span>
                    {waiting > 0 && <span className="mi-stat hot"><Icon name="inbox" />{waiting} מחכות לתשובה</span>}
                    {live > 0 && <span className="mi-stat"><Icon name="check" />{live} מאושרות</span>}
                  </span>
                </span>
              </Link>
              <div className="bk-actions">
                {it.status !== 'removed' && <button type="button" className="btn-ghost sm" disabled={busy} onClick={() => onPrice(it)}>עריכת מחיר</button>}
                {it.status === 'active' && <button type="button" className="btn-ghost sm" disabled={busy} onClick={() => onAction(it, 'paused')}>השהיה</button>}
                {it.status === 'paused' && <button type="button" className="btn-primary sm" disabled={busy} onClick={() => onAction(it, 'active')}>החזרה לאתר</button>}
                <button type="button" className="link-btn danger" disabled={busy} onClick={() => onAction(it, 'removed')}>הסרה</button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}