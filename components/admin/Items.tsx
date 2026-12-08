'use client';
// Listings: sort and filter every column, search by title or number, pause /
// restore / remove / feature (each after "are you sure?", kept in the log).
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { adminCall, dateShort, dateTime, ils, invalidateAdmin, useAdmin } from '@/lib/admin-client';
import { ITEM_ACTIONS, userHref, type ItemAction, type ItemRow } from '@/lib/admin-types';
import { Icon } from '@/components/ui/Icon';
import { DataTable, type Col } from './DataTable';
import { Err, ITEM_STATUS, Pill, AdminConfirm, RowMenu, useFlash } from './ui';

const UNIT: Record<string, string> = { day: 'ליום', week: 'לשבוע' };
/** A listing held for review is approved or rejected, not "restored" or "removed". */
const PENDING_LABEL: Partial<Record<ItemAction, string>> = { activate: 'אישור ופרסום', remove: 'דחייה' };

export function AdminItems() {
  const sp = useSearchParams();
  const q = sp.get('q') ?? '';
  const { data, err, loading, reload } = useAdmin<ItemRow[]>('items');
  const [showTest, setShowTest] = useState(false);
  const [act, setAct] = useState<{ it: ItemRow; a: ItemAction } | null>(null);
  const [flash, say] = useFlash();
  const rows = (data ?? []).filter(i => showTest || !i.test || (q && String(i.id) === q));
  const actionsFor = (it: ItemRow): ItemAction[] => [
    ...(it.status === 'active' ? ['pause' as const] : ['activate' as const]),
    it.featured ? 'unfeature' : 'feature', ...(it.status !== 'removed' ? ['remove' as const] : []),
  ];
  const cols: Col<ItemRow>[] = [
    { key: 'title', label: 'מודעה', sort: 'text', value: i => i.title,
      render: i => <a href={`/item/${i.id}`} target="_blank" rel="noopener noreferrer" className="adm-who" title="פתיחת המודעה באתר (בלשונית חדשה)">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {i.cover ? <img className="adm-thumb" src={i.cover} alt="" /> : <span className="adm-thumb" aria-hidden="true"><Icon name="key" /></span>}
        <span><b>{i.title}</b><small>מודעה #{i.id}</small></span></a> },
    { key: 'owner', label: 'בעל הפריט', sort: 'text', value: i => i.owner, render: i => <Link href={userHref(i.owner_id)} className="adm-link">{i.owner || '—'}</Link> },
    { key: 'category', label: 'קטגוריה', sort: 'text', value: i => i.category, filter: i => i.category, render: i => i.category },
    { key: 'city', label: 'עיר', sort: 'text', value: i => i.city, filter: i => i.city, render: i => i.city },
    { key: 'price', label: 'מחיר', sort: 'number', value: i => i.price, render: i => <>{ils(i.price)} <small className="muted">{UNIT[i.unit]}</small></>, nowrap: true },
    { key: 'views', label: 'צפיות', sort: 'number', value: i => i.views, render: i => i.views.toLocaleString('he-IL'), nowrap: true },
    { key: 'bookings', label: 'הזמנות', sort: 'number', value: i => i.bookings, render: i => i.bookings, nowrap: true },
    { key: 'created', label: 'פורסם', sort: 'date', value: i => i.created_at, render: i => <span title={dateTime(i.created_at)}>{dateShort(i.created_at)}</span>, nowrap: true },
    { key: 'status', label: 'סטטוס', filter: i => i.status, filterLabel: v => ITEM_STATUS[v]?.label ?? v, filterOrder: Object.keys(ITEM_STATUS),
      render: i => <Pill tone={ITEM_STATUS[i.status]?.tone ?? 'gray'}>{ITEM_STATUS[i.status]?.label ?? i.status}</Pill> },
    { key: 'featured', label: 'בהמלצות', filter: i => (i.featured ? 'yes' : 'no'), filterLabel: v => (v === 'yes' ? 'כן' : 'לא'), filterOrder: ['yes', 'no'],
      render: i => (i.featured ? <Pill tone="sun"><Icon name="star" />מומלץ</Pill> : <span className="muted">—</span>) },
    { key: 'actions', label: '', render: i => <RowMenu label={i.title} items={actionsFor(i).map(a => ({ text: i.status === 'pending_review' ? PENDING_LABEL[a] ?? ITEM_ACTIONS[a] : ITEM_ACTIONS[a], danger: a === 'remove', onClick: () => setAct({ it: i, a }) }))} /> },
  ];
  return (
    <>
      <div className="adm-page-head"><h1>מודעות</h1></div>
      <Err text={err} retry={reload} />
      <DataTable id="items" rows={rows} cols={cols} rowKey={i => i.id} loading={loading}
        search={i => `${i.title} #${i.id} ${i.id} ${i.owner}`} searchLabel="חיפוש לפי שם מודעה, מספר או בעל הפריט"
        initial={q ? { q } : sp.get('f.status') ? { filters: { status: [sp.get('f.status')!] } } : null} defaults={{ sort: { key: 'created', dir: 'desc' } }}
        empty="לא נמצאו מודעות"
        toolbar={<label className="dt-toggle"><input type="checkbox" checked={showTest} onChange={e => setShowTest(e.target.checked)} />להציג גם פריטי דוגמה</label>} />
      <AdminConfirm open={!!act} title={act ? `${act.it.status === 'pending_review' ? PENDING_LABEL[act.a] ?? ITEM_ACTIONS[act.a] : ITEM_ACTIONS[act.a]}: ${act.it.title}` : ''}
        text={act?.it.status === 'pending_review' && act.a === 'activate' ? 'המודעה תעלה לאתר.' : act?.it.status === 'pending_review' && act?.a === 'remove' ? 'המודעה לא תעלה לאתר. בעל הפריט יראה אותה כ"הוסרה".' : act?.a === 'remove' ? 'המודעה תיעלם מהאתר ומהחיפוש. בעל הפריט יראה אותה כ"הוסרה". אפשר להחזיר אחר כך.' : act?.a === 'pause' ? 'המודעה תוסתר מהאתר עד שתוחזר.' : 'השינוי יופיע באתר תוך דקה.'}
        ok={act ? (act.it.status === 'pending_review' ? PENDING_LABEL[act.a] ?? ITEM_ACTIONS[act.a] : ITEM_ACTIONS[act.a]) : ''} danger={act?.a === 'remove'} onClose={() => setAct(null)}
        onConfirm={async () => { await adminCall('itemAction', { id: act!.it.id, action: act!.a }); say('בוצע'); invalidateAdmin(); reload(); }} />
      {flash}
    </>
  );
}
