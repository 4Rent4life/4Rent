'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { whenShort } from '@/lib/booking';
import { CAT, UNIT_LABEL } from '@/lib/data';
import { ils } from '@/lib/money';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

const noteIcon = (event: string, title: string) =>
  event === 'booking_request' ? 'inbox' : /אישר|שולם|התקבל/.test(title) ? 'check' : event === 'listing_update' ? 'sparkle' : 'bell';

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
                  <span><b>ההזמנות וההודעות שלי</b><small>{s.chatUnread ? `${s.chatUnread} הודעות שלא נקראו` : 'בקשות, אישורים וצ\'אט'}</small></span>
                  {s.chatUnread > 0 && <span className="pill-count" aria-hidden="true">{s.chatUnread}</span>}
                  <Icon name="chev-l" className="go" />
                </Link>
                {s.notes.length ? (
                  <ul className="note-list">
                    {s.notes.map(n => {
                      const inner = (
                        <>
                          <span className="note-ic"><Icon name={noteIcon(n.event, n.title)} /></span>
                          <div className="note-txt">
                            <span className="note-top"><b>{n.title}</b><small>{whenShort(n.created_at)}</small></span>
                            {n.body && <p>{n.body}</p>}
                          </div>
                          {!n.read_at && <span className="note-new"><span className="sr-only">חדש</span></span>}
                        </>
                      );
                      return (
                        <li key={n.id} className={`note${n.read_at ? '' : ' unread'}`}>
                          {n.link ? <Link href={n.link} className="note-link" onClick={close}>{inner}</Link> : <div className="note-link">{inner}</div>}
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
