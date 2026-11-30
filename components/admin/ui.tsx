'use client';
// Building blocks shared by the admin pages.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { adminCall, dateTime, dayLong, dayName } from '@/lib/admin-client';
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

/**
 * Daily bars (right to left: oldest on the right, today on the left). Hovering,
 * tapping or moving with the arrow keys shows that day's value above the chart
 * and in a bubble over the bar; screen readers hear it too (live region).
 */
export function Bars({ data, color = 'var(--mint)', unit, label, height = 180 }: { data: { day: string; v: number }[]; color?: string; unit: (n: number) => string; label: string; height?: number }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...data.map(d => d.v));
  const every = Math.max(1, Math.ceil(data.length / 7));
  const total = data.reduce((s, d) => s + d.v, 0);
  const avg = data.length ? total / data.length : 0;
  const cur = sel !== null ? data[sel] : null;
  const key = (e: KeyboardEvent) => {
    if (!data.length) return;
    const i = sel ?? data.length - 1;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setSel(Math.min(data.length - 1, i + 1)); }      // later day (RTL)
    if (e.key === 'ArrowRight') { e.preventDefault(); setSel(Math.max(0, i - 1)); }                    // earlier day
    if (e.key === 'Home') { e.preventDefault(); setSel(0); }
    if (e.key === 'End') { e.preventDefault(); setSel(data.length - 1); }
    if (e.key === 'Escape') setSel(null);
  };
  return (
    <figure className="bars-fig">
      <p className="bars-now" aria-live="polite">
        {cur ? <><b>{unit(cur.v)}</b> ב{dayLong(cur.day)}</> : <>ממוצע <b>{avg.toLocaleString('he-IL', { maximumFractionDigits: 1 })}</b> ביום · העבירו את העכבר על עמודה (או חצים במקלדת) לערך של כל יום</>}
      </p>
      <div className="bars" style={{ height }} role="group" tabIndex={0} aria-label={`${label}. חצים ימינה ושמאלה עוברים בין הימים`} onKeyDown={key}
        onMouseLeave={() => setSel(null)} onBlur={() => setSel(null)}>
        <span className="bars-max" aria-hidden="true">{max}</span>
        <span className="bars-avg" style={{ bottom: `${(avg / max) * 100}%` }} aria-hidden="true" />
        {data.map((d, i) => (
          <span key={d.day} className={`cbar${sel === i ? ' on' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => setSel(i)} aria-hidden="true">
            <i style={{ height: `${Math.max((d.v / max) * 100, d.v ? 3 : 1)}%`, background: color }} />
            {sel === i && <span className="bar-tip">{dayName(d.day)} · {unit(d.v)}</span>}
          </span>
        ))}
      </div>
      <figcaption className="bars-x" aria-hidden="true">
        {data.map((d, i) => <span key={d.day}>{i % every === 0 || i === data.length - 1 ? dayName(d.day) : ''}</span>)}
      </figcaption>
    </figure>
  );
}

/**
 * "משולב": several daily series as lines in different colours (right to left: oldest
 * on the right). Hover, tap or the arrow keys show every series' value for that day.
 */
export function Lines({ days, series, height = 180, label }: {
  days: string[]; series: { name: string; color: string; values: number[]; unit: (n: number) => string }[]; height?: number; label: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const n = days.length;
  const max = Math.max(1, ...series.flatMap(s => s.values));
  const every = Math.max(1, Math.ceil(n / 7));
  const x = (i: number) => 100 - ((i + 0.5) / n) * 100;
  const y = (v: number) => 100 - (v / max) * 94;
  const key = (e: KeyboardEvent) => {
    if (!n) return;
    const i = sel ?? n - 1;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setSel(Math.min(n - 1, i + 1)); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setSel(Math.max(0, i - 1)); }
    if (e.key === 'Home') { e.preventDefault(); setSel(0); }
    if (e.key === 'End') { e.preventDefault(); setSel(n - 1); }
    if (e.key === 'Escape') setSel(null);
  };
  return (
    <figure className="bars-fig">
      <ul className="lines-legend" aria-hidden="true">
        {series.map(s => <li key={s.name}><i style={{ background: s.color }} />{s.name} <b>{s.values.reduce((a, v) => a + v, 0)}</b></li>)}
      </ul>
      <p className="bars-now" aria-live="polite">
        {sel !== null
          ? <>ב{dayLong(days[sel])}: {series.map((s, k) => <span key={s.name} className="lines-val">{k ? ' · ' : ''}<i style={{ background: s.color }} aria-hidden="true" /><b>{s.unit(s.values[sel])}</b></span>)}</>
          : <>העבירו את העכבר על הגרף (או חצים במקלדת) לערכים של כל יום</>}
      </p>
      <div className="bars lines" style={{ height }} role="group" tabIndex={0} aria-label={`${label}. חצים ימינה ושמאלה עוברים בין הימים`} onKeyDown={key}
        onMouseLeave={() => setSel(null)} onBlur={() => setSel(null)}>
        <span className="bars-max" aria-hidden="true">{max}</span>
        <div className="lines-area">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="lines-svg" aria-hidden="true">
          {[25, 50, 75].map(g => <line key={g} x1="0" x2="100" y1={g} y2={g} stroke="rgba(255,255,255,.06)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
          {sel !== null && <line x1={x(sel)} x2={x(sel)} y1="0" y2="100" stroke="rgba(255,255,255,.25)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
          {series.map(s => (
            <polyline key={s.name} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={s.color}
              strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {sel !== null && series.map(s => (
          <span key={s.name} className="lines-dot" style={{ right: `${100 - x(sel)}%`, top: `${y(s.values[sel])}%`, background: s.color }} aria-hidden="true" />
        ))}
        <div className="lines-hit" aria-hidden="true">
          {days.map((d, i) => <span key={d} onMouseEnter={() => setSel(i)} onClick={() => setSel(i)} />)}
        </div>
        </div>
      </div>
      <figcaption className="bars-x" aria-hidden="true">
        {days.map((d, i) => <span key={d}>{i % every === 0 || i === n - 1 ? dayName(d) : ''}</span>)}
      </figcaption>
    </figure>
  );
}

/** "פעולות ▾": one compact menu per table row instead of a row of buttons. */
export function RowMenu({ label, items }: { label: string; items: { text: string; danger?: boolean; onClick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    const shut = () => setOpen(false);
    document.addEventListener('mousedown', out); window.addEventListener('scroll', shut, true); window.addEventListener('resize', shut);
    box.current?.querySelector<HTMLElement>('button')?.focus();
    return () => { document.removeEventListener('mousedown', out); window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut); };
  }, [open]);
  const toggle = () => { const r = btn.current?.getBoundingClientRect(); if (r) setPos({ top: r.bottom + 4, right: Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - 206)) }); setOpen(o => !o); };
  return (
    <span className="row-menu">
      <button ref={btn} type="button" className="adm-btn sm" aria-haspopup="menu" aria-expanded={open} aria-label={`פעולות: ${label}`} onClick={toggle}>
        פעולות<svg viewBox="0 0 10 6" style={{ width: 10, height: 6 }} aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
      </button>
      {open && (
        <div ref={box} className="row-menu-list" role="menu" style={pos ? { top: pos.top, right: pos.right } : undefined} onKeyDown={e => {
          if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const all = [...(box.current?.querySelectorAll<HTMLElement>('button') ?? [])], i = all.indexOf(document.activeElement as HTMLElement);
            all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
          }
        }}>
          {items.map(it => <button key={it.text} type="button" role="menuitem" className={it.danger ? 'danger' : undefined} onClick={() => { setOpen(false); it.onClick(); }}>{it.text}</button>)}
        </div>
      )}
    </span>
  );
}

/** A small "?" that opens a plain-language explanation under it. */
export function Help({ id, children }: { id: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="help-btn" aria-expanded={open} aria-controls={id} aria-label="מה זה אומר?" title="מה זה אומר?" onClick={() => setOpen(o => !o)}>?</button>
      <span id={id} className="help-text" hidden={!open}>{children}</span>
    </>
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
  const uid = useId(), reasonId = `r${uid}`, titleId = `t${uid}`;
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) { setReason(''); setErr(''); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="adm-dialog" onClose={onClose} aria-labelledby={titleId}>
      <div>
        <h2 id={titleId}>{title}</h2>
        <p>{text}</p>
        {extra}
        {!noReason && (
          <div className="adm-field">
            <label htmlFor={reasonId}>סיבה (נשמרת ביומן הפעולות)</label>
            <textarea id={reasonId} rows={3} value={reason} onChange={e => setReason(e.target.value)} autoFocus />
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
