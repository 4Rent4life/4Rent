'use client';
// Listings: search by title or number, filter by status, pause / restore / remove / feature.
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { adminCall, dateShort, ils, useAdmin } from '@/lib/admin-client';
import { ITEM_ACTIONS, type ItemAction, type ItemRow } from '@/lib/admin-types';
import { Icon } from '../Icon';
import { Err, ITEM_STATUS, Pager, Pill, ReasonDialog, useFlash } from './ui';

const UNIT: Record<string, string> = { day: 'ליום', weekend: 'לסופ״ש', week: 'לשבוע', event: 'לאירוע' };

export function AdminItems() {
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? ''), [term, setTerm] = useState(sp.get('q') ?? '');
  const [status, setStatus] = useState('all'), [page, setPage] = useState(0);
  const { data, err, loading, reload } = useAdmin<{ rows: ItemRow[]; total: number; size: number }>('items', { q: term, status, page }, []);
  const [act, setAct] = useState<{ it: ItemRow; a: ItemAction } | null>(null);
  const [flash, say] = useFlash();
  const actionsFor = (it: ItemRow): ItemAction[] => [
    ...(it.status === 'active' ? ['pause' as const] : it.status !== 'removed' ? ['activate' as const] : []),
    it.featured ? 'unfeature' : 'feature', ...(it.status !== 'removed' ? ['remove' as const] : ['activate' as const]),
  ];
  return (
    <>
      <div className="adm-page-head">
        <h1>מודעות</h1>
        <form onSubmit={e => { e.preventDefault(); setPage(0); setTerm(q); }} style={{ display: 'flex', gap: 8 }}>
          <input className="adm-filter" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="שם מודעה או מספר" aria-label="חיפוש מודעות" style={{ width: 230 }} />
          <button className="adm-btn" type="submit"><Icon name="search" />חיפוש</button>
        </form>
        <select className="adm-filter" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }} aria-label="סטטוס">
          <option value="all">כל הסטטוסים</option>{Object.entries(ITEM_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>
      <Err text={err} retry={reload} />
      <div className="adm-table-wrap" aria-busy={loading}>
        <table className="adm-table">
          <thead><tr><th>מודעה</th><th>בעלים</th><th>מחיר</th><th>צפיות</th><th>הזמנות</th><th>פורסם</th><th>סטטוס</th><th>פעולות</th></tr></thead>
          <tbody>
            {(data?.rows ?? []).map(it => (
              <tr key={it.id} style={{ cursor: 'default' }}>
                <td><a href={`/item/${it.id}`} target="_blank" rel="noopener noreferrer" className="adm-who">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {it.cover ? <img className="adm-thumb" src={it.cover} alt="" /> : <span className="adm-thumb"><Icon name="key" /></span>}
                  <span><b>{it.title}</b><small>#{it.id} · {it.category} · {it.city}</small></span></a></td>
                <td><Link href={`/admin/users/${it.owner_id}`} className="adm-link">{it.owner}</Link></td>
                <td className="num">{ils(it.price)} <small className="muted">{UNIT[it.unit]}</small></td>
                <td className="num">{it.views.toLocaleString('he-IL')}</td>
                <td className="num">{it.bookings}</td>
                <td className="num muted">{dateShort(it.created_at)}</td>
                <td><span className="pills"><Pill tone={ITEM_STATUS[it.status]?.tone ?? 'gray'}>{ITEM_STATUS[it.status]?.label ?? it.status}</Pill>{it.featured && <Pill tone="sun">מומלץ</Pill>}</span></td>
                <td><span className="pills">{actionsFor(it).map(a => (
                  <button key={a} type="button" className={`adm-btn${a === 'remove' ? ' danger' : ''}`} style={{ height: 32, padding: '0 10px', fontSize: 13 }} onClick={() => setAct({ it, a })}>{ITEM_ACTIONS[a]}</button>
                ))}</span></td>
              </tr>
            ))}
            {data && !data.rows.length && <tr><td colSpan={8} className="adm-empty">לא נמצאו מודעות</td></tr>}
          </tbody>
        </table>
      </div>
      {data && <Pager page={page} total={data.total} size={data.size} onPage={setPage} />}
      <ReasonDialog open={!!act} title={act ? `${ITEM_ACTIONS[act.a]}: ${act.it.title}` : ''}
        text={act?.a === 'remove' ? 'המודעה תיעלם מהאתר. בעל הפריט יראה אותה כ"הוסרה" ברשימה שלו.' : 'השינוי יופיע באתר תוך דקה.'}
        ok={act ? ITEM_ACTIONS[act.a] : ''} danger={act?.a === 'remove'} onClose={() => setAct(null)}
        onConfirm={async reason => { await adminCall('itemAction', { id: act!.it.id, action: act!.a, reason }); say('בוצע'); reload(); }} />
      {flash}
    </>
  );
}
