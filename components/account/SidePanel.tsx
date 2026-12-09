'use client';
// The side panel: "פריטים שאהבתי" or the notifications (the bell).
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { whenShort } from '@/lib/booking';
import { CAT, UNIT_LABEL } from '@/lib/data';
import { ils } from '@/lib/money';
import { useStore } from '@/lib/store';
import { alertItemName, noteLine } from '@/lib/note-text';
import { Icon } from '@/components/ui/Icon';

/**
 * Three kinds, so the list can be scanned at a glance:
 * act  = waits for you (a new request, "נשאר רק האישור שלך", pay, answer): warm tint, orange icon
 * done = something good happened (approved, paid, handed over): green check
 * info = everything else: grey
 */
type Tone = 'act' | 'done' | 'info';
const noteTone = (n: { event: string; title: string; body: string }): Tone => {
  const t = `${n.title} ${n.body}`;
  if (n.event === 'booking_request' || /האישור שלך|אפשר לאשר|לאשר|לענות|מחכה לתשובה|לשלם|צריך/.test(t)) return 'act';
  if (/אישר|אושר|שולם|שילם|התקבל|נמסר|באוויר|פורסם/.test(t)) return 'done';
  return 'info';
};
const TONE_ICON: Record<Tone, string> = { act: 'clock', done: 'check', info: 'bell' };
const noteIcon = (n: { event: string; title: string; body: string }) =>
  n.event === 'booking_request' ? 'inbox' : n.event === 'listing_update' && noteTone(n) !== 'act' ? 'sparkle' : TONE_ICON[noteTone(n)];

// Side drawer for favorites and notifications.
export function SidePanel() {
  const s = useStore();
  const kind = s.dialogs.panel;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (kind && !d.open) { d.showModal(); d.querySelector<HTMLElement>('#panelTitle')?.focus({ preventScroll: true }); }
    if (!kind && d.open) d.close();
  }, [kind]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => s.open('panel', null);
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, [s]);
  // opening the notifications marks them read (after a moment, so the unread ones still stand out)
  useEffect(() => {
    if (kind !== 'notes' || !s.unreadNotes) return;
    const t = setTimeout(s.markNotesSeen, 1500);
    return () => clearTimeout(t);
  }, [kind, s.unreadNotes, s.markNotesSeen]);

  const close = () => s.open('panel', null);
  const favItems = s.items.filter(i => s.favs.has(i.id));
  return (
    <dialog ref={ref} className="panel" aria-labelledby="panelTitle" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      {kind && (
        <>
          <div className="panel-head">
            <div>
              <h2 id="panelTitle" tabIndex={-1} data-autofocus>{kind === 'favs' ? 'פריטים שאהבתי' : 'התראות'}</h2>
              {kind === 'notes' && <p className="panel-sub">{s.unreadNotes ? `${s.unreadNotes} חדשות` : 'הכול נקרא'}</p>}
            </div>
            <button type="button" className="icon-btn" aria-label="סגירה" onClick={close}><Icon name="x" /></button>
          </div>
          <div className="panel-body">
            {kind === 'favs' && (favItems.length ? (
              <ul className="fav-list">
                {favItems.map(it => (
                  <li key={it.id} className="fav-item">
                    <button type="button" className="fav-item-open" onClick={() => { close(); s.openItem(it.id); }}>
                      <span className={`ml-ic ${CAT[it.categoryId].media}`}><Icon name={CAT[it.categoryId].icon} /></span>
                      <span className="ml-txt"><b>{it.title}</b><span>{it.city} · {ils(it.price)} {UNIT_LABEL[it.unit]}</span></span>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`הסרת ${it.title} מהפריטים שאהבתי`} onClick={() => s.toggleFav(it.id)}><Icon name="x" /></button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="panel-empty"><Icon name="heart" /><p><b>עוד לא שמרתם פריטים.</b><br />לחצו על הלב בכרטיס של פריט כדי לשמור אותו כאן.</p></div>
            ))}
            {kind === 'notes' && (
              <>
                <Link href="/account/bookings" className="inbox-link" onClick={close}>
                  <span className="note-ic"><Icon name="chat" /></span>
                  <span><b>ההזמנות וההודעות שלי</b><small>{s.chatUnread ? (s.chatUnread === 1 ? 'הודעה אחת שלא נקראה' : `${s.chatUnread} הודעות שלא נקראו`) : 'בקשות, אישורים וצ\'אט'}</small></span>
                  {s.chatUnread > 0 && <span className="pill-count" aria-hidden="true">{s.chatUnread}</span>}
                  <Icon name="chev-l" className="go" />
                </Link>
                {s.rateDue.map(b => (
                  <Link key={b.id} href={`/bookings/${b.id}`} className="rate-due" onClick={close}>
                    <span className="note-ic"><Icon name="star" /></span>
                    <span><b>עוד לא דירגת את {b.other_first_name ?? (b.role === 'owner' ? 'השוכר' : 'בעל הפריט')}</b>
                      <small>{b.item_title} · לוקח 10 שניות</small></span>
                    <Icon name="chev-l" className="go" />
                  </Link>
                ))}
                {s.notes.length ? (
                  <ul className="note-list">
                    {s.notes.map(n => {
                      const handled = noteTone(n) === 'act' && s.isHandled(n);   // done: shown white
                      const inner = (
                        <>
                          <span className="note-ic"><Icon name={noteIcon(n)} /></span>
                          <div className="note-txt">
                            <span className="note-top"><b>{alertItemName(n.title) ? 'התפרסם פריט שחיפשת' : n.title}</b><small>{whenShort(n.created_at)}</small></span>
                            {alertItemName(n.title) ? <p className="note-name">{alertItemName(n.title)}</p> : n.body && <p>{noteLine(n.body)}</p>}
                          </div>
                          {noteTone(n) === 'act' && !handled && <span className="sr-only">דורש פעולה שלך. </span>}
                          {!n.read_at && <span className="note-new" aria-hidden="true" />}
                        </>
                      );
                      return (
                        <li key={n.id} className={`note ${noteTone(n)}${handled ? ' handled' : ''}${n.read_at ? '' : ' unread'}`}>
                          {n.link ? <Link href={n.link} className="note-link" onClick={() => { s.markOpened(n.id); close(); }}>{inner}</Link> : <div className="note-link">{inner}</div>}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="panel-empty"><Icon name="bell" /><p><b>אין התראות חדשות.</b><br />כאן יופיעו בקשות להשכרה, אישורים ועדכונים.</p></div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
