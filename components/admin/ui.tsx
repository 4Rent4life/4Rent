'use client';
// Building blocks shared by the admin pages.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { adminCall, dateTime, dayName } from '@/lib/admin-client';
import type { Note } from '@/lib/admin-types';
import type { BookingStatus } from '@/lib/booking';
import { Icon } from '../Icon';

export const STATUS: Record<BookingStatus, { label: string; tone: string }> = {
  requested: { label: 'מחכה לתשובה', tone: 'sun' }, approved: { label: 'אושר, לא שולם', tone: 'sky' }, paid: { label: 'שולם', tone: 'mint' },
  picked_up: { label: 'נמסר', tone: 'violet' }, completed: { label: 'הסתיים', tone: 'gray' }, declined: { label: 'נדחה', tone: 'gray' },
  expired: { label: 'פג תוקף', tone: 'gray' }, cancelled_by_renter: { label: 'השוכר ביטל', tone: 'ember' }, cancelled_by_owner: { label: 'המשכיר ביטל', tone: 'ember' },
};
export const ITEM_STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: 'באוויר', tone: 'mint' }, paused: { label: 'מושהה', tone: 'sun' }, removed: { label: 'הוסר', tone: 'ember' },
  draft: { label: 'טיוטה', tone: 'gray' }, pending_review: { label: 'בבדיקה', tone: 'gray' }, rejected: { label: 'נדחה', tone: 'ember' },
};
export const Pill = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={`pill ${tone}`}>{children}</span>;
export const BookingPill = ({ s }: { s: BookingStatus }) => <Pill tone={STATUS[s]?.tone ?? 'gray'}>{STATUS[s]?.label ?? s}</Pill>;

export const Err = ({ text, retry }: { text: string; retry?: () => void }) =>
  text ? <p className="adm-err" role="alert">{text} {retry && <button type="button" className="adm-link" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={retry}>לנסות שוב</button>}</p> : null;

export function Avatar({ name, src, size = 34 }: { name: string; src?: string | null; size?: number }) {
  return (
    <span className="av" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" /> : (name || '?').slice(0, 1)}
    </span>
  );
}

/** Vertical bars (RTL: newest on the left), with day labels every few bars. */
export function Bars({ data, color = 'var(--mint)', height = 170, label }: { data: { day: string; v: number }[]; color?: string; height?: number; label: string }) {
  const max = Math.max(1, ...data.map(d => d.v));
  const w = 100 / Math.max(data.length, 1);
  const every = Math.ceil(data.length / 7);
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 100 ${height / 3}`} preserveAspectRatio="none" style={{ width: '100%', height, stroke: 'none' }} role="img" aria-label={label}>
        {[0.25, 0.5, 0.75].map(f => <line key={f} x1="0" x2="100" y1={(height / 3) * f} y2={(height / 3) * f} stroke="rgba(255,255,255,.06)" strokeWidth=".3" />)}
        {data.map((d, i) => {
          const h = (d.v / max) * (height / 3 - 2);
          return <rect key={d.day} x={100 - (i + 1) * w + w * 0.18} width={w * 0.64} y={height / 3 - h} height={Math.max(h, 0.4)} rx={Math.min(1.2, w * 0.25)} fill={color} opacity={i === data.length - 1 ? 1 : 0.75}><title>{`${dayName(d.day)}: ${d.v}`}</title></rect>;
        })}
      </svg>
      <figcaption style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--dim)', fontSize: 11.5, marginTop: 6 }}>
        {data.filter((_, i) => i % every === 0).map(d => <span key={d.day}>{dayName(d.day)}</span>)}
      </figcaption>
    </figure>
  );
}

export function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values), n = Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => `${100 - (i / n) * 100},${28 - (v / max) * 24}`).join(' ');
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" style={{ width: '100%', height: 46, marginTop: 6 }} aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Confirm a sensitive action; the reason is required and kept in the admin log. */
export function ReasonDialog({ open, title, text, ok, danger, extra, onClose, onConfirm, noReason, canConfirm = true }: {
  open: boolean; title: string; text: string; ok: string; danger?: boolean; extra?: ReactNode; noReason?: boolean; canConfirm?: boolean;
  onClose: () => void; onConfirm: (reason: string) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) { setReason(''); setErr(''); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="adm-dialog" onClose={onClose} aria-labelledby="admDlgT">
      <div>
        <h2 id="admDlgT">{title}</h2>
        <p>{text}</p>
        {extra}
        {!noReason && (
          <div className="adm-field">
            <label htmlFor="admReason">סיבה (נשמרת ביומן הפעולות)</label>
            <textarea id="admReason" rows={3} value={reason} onChange={e => setReason(e.target.value)} autoFocus />
          </div>
        )}
        {err && <p className="adm-err" role="alert">{err}</p>}
        <div className="row">
          <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>ביטול</button>
          <button type="button" className={`adm-btn ${danger ? 'danger' : 'primary'}`} disabled={busy || !canConfirm || (!noReason && !reason.trim())} aria-busy={busy}
            onClick={async () => { setBusy(true); setErr(''); try { await onConfirm(reason.trim()); onClose(); } catch (e) { setErr(e instanceof Error ? e.message : 'משהו השתבש'); } finally { setBusy(false); } }}>
            {busy ? 'מבצעים…' : ok}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Internal notes on a user / item / booking (admins only). */
export function Notes({ type, id, initial }: { type: 'user' | 'item' | 'booking'; id: string; initial: Note[] }) {
  const [list, setList] = useState(initial), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => setList(initial), [initial]);
  const add = async () => {
    setBusy(true);
    try { setList(await adminCall<Note[]>('addNote', { type, id, body: text })); setText(''); } finally { setBusy(false); }
  };
  return (
    <section className="adm-card adm-notes" aria-labelledby="admNotes">
      <h2 id="admNotes">הערות פנימיות</h2>
      <p style={{ color: 'var(--muted)', fontSize: 13, margin: '4px 0 10px' }}>רק מנהלים רואים אותן.</p>
      <textarea rows={2} value={text} onChange={e => setText(e.target.value)} aria-label="הערה חדשה" placeholder="למשל: דיברתי איתו בטלפון…" />
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
        <button type="button" className="adm-btn primary" disabled={!text.trim() || busy} onClick={add}><Icon name="plus" />הוספת הערה</button>
      </div>
      {list.length > 0 && <ul>{list.map(n => <li key={n.id}>{n.body}<small>{n.author} · {dateTime(n.created_at)}</small></li>)}</ul>}
    </section>
  );
}

export function Pager({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <div className="adm-pager">
      <span>{total.toLocaleString('he-IL')} תוצאות</span>
      {pages > 1 && (
        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="adm-btn" disabled={page === 0} onClick={() => onPage(page - 1)}>הקודם</button>
          <span>{page + 1} / {pages}</span>
          <button type="button" className="adm-btn" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>הבא</button>
        </span>
      )}
    </div>
  );
}

export function useFlash() {
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 2600); return () => clearTimeout(t); }, [msg]);
  return [msg ? <div className="adm-toast" role="status">{msg}</div> : null, setMsg] as const;
}
