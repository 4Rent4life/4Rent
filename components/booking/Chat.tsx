'use client';
// The booking chat: messages by day, live, with read ticks. A sent message shows at once.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { chatOpen, clock, dayLabel, dayTime, disputeChatUntil, rangeLong, statusInfo, type BookingRow, type ChatMessage } from '@/lib/booking';
import { loadReports } from '@/lib/handover';
import { sendMessage } from '@/lib/bookings-client';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { errorText } from '@/lib/errors';

type Line =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'event'; key: string; text: string; tone?: 'ok' | 'bad' }
  | { kind: 'msg'; key: string; m: ChatMessage; mine: boolean };

let tempId = -1;

export function Chat({ b, msgs, setMsgs, other, me }: {
  b: BookingRow; msgs: ChatMessage[]; other: string; me: string;
  setMsgs: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
}) {
  const s = useStore();
  const list = useRef<HTMLOListElement>(null);
  const [text, setText] = useState('');
  const [below, setBelow] = useState(0);        // new messages arrived while scrolled up
  // after a dispute over the return documentation the chat stays open a few more days (until = when it closes)
  const [until, setUntil] = useState<Date | null>(null);
  useEffect(() => {
    if (b.status !== 'completed') { setUntil(null); return; }
    loadReports(b.id).then(r => setUntil(disputeChatUntil(r)), () => setUntil(null));
  }, [b.id, b.status]);
  const disputeOpen = b.status === 'completed' && !!until && until.getTime() > Date.now();
  const open = chatOpen(b.status) || disputeOpen;
  const otherRead = b.other_read_at ? Date.parse(b.other_read_at) : 0;

  // the timeline: request, decisions and messages, with day separators
  const lines = useMemo<Line[]>(() => {
    const ev: { at: string; line: Line }[] = [];
    const renterIsMe = b.role === 'renter';
    ev.push({ at: b.created_at, line: { kind: 'event', key: 'req', text: renterIsMe ? `שלחת בקשה ל${rangeLong(b.first_day, b.last_day)}` : `${other} ביקש/ה לשכור ל${rangeLong(b.first_day, b.last_day)}` } });
    if (b.request_message) ev.push({ at: b.created_at, line: { kind: 'msg', key: 'req-msg', mine: renterIsMe, m: { id: 0, booking_id: b.id, sender_id: renterIsMe ? me : b.other_id, body: b.request_message, created_at: b.created_at } } });
    if (b.responded_at) ev.push({ at: b.responded_at, line: { kind: 'event', key: 'resp', tone: b.status === 'declined' ? 'bad' : 'ok', text: b.status === 'declined' ? 'הבקשה לא אושרה' : `הבקשה אושרה. הצ'אט פתוח` } });
    if (b.cancelled_at) ev.push({ at: b.cancelled_at, line: { kind: 'event', key: 'cancel', tone: 'bad', text: statusInfo(b.status, b.role).label } });
    if (b.status === 'expired') ev.push({ at: b.expires_at ?? b.created_at, line: { kind: 'event', key: 'exp', tone: 'bad', text: 'הבקשה פגה בלי תשובה' } });
    for (const m of msgs) ev.push({ at: m.created_at, line: { kind: 'msg', key: `m${m.id}`, m, mine: m.sender_id === me } });
    ev.sort((x, y) => x.at.localeCompare(y.at));
    const out: Line[] = [];
    let day = '';
    for (const e of ev) {
      const d = new Date(e.at).toDateString();
      if (d !== day) { day = d; out.push({ kind: 'day', key: `d${d}`, label: dayLabel(e.at) }); }
      out.push(e.line);
    }
    return out;
  }, [b, msgs, me, other]);

  // stick to the bottom unless the reader scrolled up
  const nearBottom = () => { const el = list.current; return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120; };
  const toBottom = (smooth = false) => {
    const el = list.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
    setBelow(0);
  };
  const count = useRef(0);
  useLayoutEffect(() => {
    const added = lines.length - count.current;
    const first = count.current === 0;
    count.current = lines.length;
    if (first) { toBottom(); return; }
    if (added > 0) {
      const last = lines[lines.length - 1];
      if (nearBottom() || (last.kind === 'msg' && last.mine)) toBottom(true); else setBelow(n => n + added);
    }
  }, [lines]);

  // when the chat area changes size (the banner above it loads its contact card, the
  // phone keyboard opens), stay at the latest message if that's where the reader was
  useEffect(() => {
    const el = list.current;
    if (!el || !('ResizeObserver' in window)) return;
    let atEnd = true;
    const track = () => { atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40; };
    el.addEventListener('scroll', track, { passive: true });
    const ro = new ResizeObserver(() => { if (atEnd) el.scrollTo({ top: el.scrollHeight, behavior: 'auto' }); });
    ro.observe(el);
    return () => { el.removeEventListener('scroll', track); ro.disconnect(); };
  }, []);

  const send = async (body: string, retryOf?: number) => {
    const t = body.trim();
    if (!t) return;
    const temp: ChatMessage = { id: retryOf ?? tempId--, booking_id: b.id, sender_id: me, body: t, created_at: new Date().toISOString(), pending: true };
    setMsgs(cur => [...cur.filter(m => m.id !== temp.id), temp]);
    if (!retryOf) setText('');
    try {
      const saved = await sendMessage(b.id, t);
      setMsgs(cur => [...cur.filter(m => m.id !== temp.id && m.id !== saved.id), saved]);
    } catch (e) {
      setMsgs(cur => cur.map(m => (m.id === temp.id ? { ...m, pending: false, failed: true } : m)));
      s.toast(errorText(e, 'ההודעה לא נשלחה'), 'err');
    }
  };

  const coarse = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const ta = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {   // grow with the text, up to 5 lines
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  return (
    <div className="chat">
      <ol className="chat-log" ref={list} role="log" aria-live="polite" aria-relevant="additions" aria-label={`ההודעות עם ${other}`}
        onScroll={() => { if (nearBottom()) setBelow(0); }} tabIndex={0}>
        {lines.map(l => {
          if (l.kind === 'day') return <li key={l.key} className="chat-day"><span>{l.label}</span></li>;
          if (l.kind === 'event') return <li key={l.key} className={`chat-event ${l.tone ?? ''}`}><span>{l.text}</span></li>;
          const { m, mine } = l;
          const read = mine && m.id > 0 && otherRead >= Date.parse(m.created_at);
          return (
            <li key={l.key} className={`bubble ${mine ? 'mine' : 'theirs'}${m.failed ? ' failed' : ''}`}>
              <span className="sr-only">{mine ? 'את/ה' : other}, {clock(m.created_at)}: </span>
              <p dir="auto">{m.body}</p>
              <span className="bubble-meta" aria-hidden="true">
                {clock(m.created_at)}
                {mine && (m.pending ? <Icon name="clock" className="tick" /> : m.failed ? null
                  : <Icon name={read ? 'checks' : 'check'} className={`tick${read ? ' read' : ''}`} />)}
              </span>
              {mine && !m.pending && !m.failed && <span className="sr-only">{read ? `, ${other} קרא/ה` : ', נשלחה'}</span>}
              {m.failed && <button type="button" className="bubble-retry" onClick={() => send(m.body, m.id)}><Icon name="x" />לא נשלחה. לנסות שוב</button>}
            </li>
          );
        })}
      </ol>
      {below > 0 && <button type="button" className="chat-below" onClick={() => toBottom(true)}><Icon name="chev-l" className="down" />{below === 1 ? 'הודעה חדשה' : `${below} חדשות`}</button>}

      {open ? (
        <form className="composer" onSubmit={e => { e.preventDefault(); send(text); }}>
          <label htmlFor="chatText" className="sr-only">הודעה ל{other}</label>
          <textarea id="chatText" ref={ta} rows={1} dir="auto" maxLength={2000} value={text} placeholder={`הודעה ל${other}…`}
            aria-describedby={b.status === 'approved' || disputeOpen ? 'chatHint' : undefined}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !coarse && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
          <button type="submit" className="send-btn" aria-label="שליחה" disabled={!text.trim()}><Icon name="send" /></button>
          {b.status === 'approved' && <p className="composer-hint" id="chatHint"><Icon name="lock" />טלפונים ומיילים מוסתרים עד התשלום, כדי לשמור על שניכם.</p>}
          {disputeOpen && <p className="composer-hint" id="chatHint"><Icon name="clock" />ההשכרה הסתיימה, אבל בגלל אי ההסכמה על ההחזרה הצ&apos;אט פתוח עד {dayTime(until!)}, כדי שתסכמו את זה ביניכם.</p>}
        </form>
      ) : (
        <p className="composer closed">
          <Icon name={b.status === 'requested' ? 'lock' : b.status === 'completed' ? 'check' : 'x'} />
          {b.status === 'requested'
            ? (b.role === 'owner' ? `הצ'אט עם ${other} ייפתח ברגע שתאשר/י את הבקשה.` : `הצ'אט ייפתח ברגע ש${other} יאשר/תאשר את הבקשה.`)
            : b.status === 'completed'
              ? 'ההשכרה הסתיימה. ההודעות נשמרות כאן לקריאה.'
              : 'השיחה סגורה כי ההזמנה כבר לא פעילה.'}
        </p>
      )}
    </div>
  );
}
