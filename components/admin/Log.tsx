'use client';
// Every admin action and every look at private data: who, what, why, when.
import Link from 'next/link';
import { ago, dateTime, useAdmin, useNow } from '@/lib/admin-client';
import { ACTION_LABEL, bookingHref, itemHref, userHref, type LogRow } from '@/lib/admin-types';
import { DataTable, type Col } from './DataTable';
import { Err } from './ui';

const TARGET: Record<string, string> = { user: 'משתמש', booking: 'הזמנה', item: 'מודעה', export: 'ייצוא', system: 'מערכת' };
const href = (l: LogRow) => (!l.target_id ? null : l.target_type === 'user' ? userHref(l.target_id) : l.target_type === 'booking' ? bookingHref(l.target_id) : l.target_type === 'item' ? itemHref(l.target_id) : null);

export function AdminLog() {
  const now = useNow();
  const { data, err, loading, reload } = useAdmin<LogRow[]>('log');
  const cols: Col<LogRow>[] = [
    { key: 'at', label: 'מתי', sort: 'date', value: l => l.at, render: l => <span title={dateTime(l.at)}>{ago(l.at, now)}</span>, nowrap: true },
    { key: 'admin', label: 'מנהל', sort: 'text', value: l => l.admin, filter: l => l.admin || '—', render: l => l.admin || '—' },
    { key: 'action', label: 'פעולה', filter: l => l.action, filterLabel: v => ACTION_LABEL[v] ?? v, render: l => <b>{ACTION_LABEL[l.action] ?? l.action}</b> },
    { key: 'target', label: 'על מה', filter: l => l.target_type, filterLabel: v => TARGET[v] ?? v,
      render: l => { const h = href(l); return h ? <Link href={h} className="adm-link">{TARGET[l.target_type]}{l.target_type !== 'user' ? ` #${l.target_id}` : ''}</Link> : TARGET[l.target_type] ?? '—'; } },
    { key: 'reason', label: 'סיבה', render: l => l.reason || <span className="muted">—</span> },
  ];
  return (
    <>
      <div className="adm-page-head"><h1>יומן פעולות</h1></div>
      <p className="page-lead">כל פעולה של מנהל, וכל צפייה בפרטים פרטיים של משתמשים, נרשמות כאן עם מי, מתי ולמה. אי אפשר למחוק רשומות.</p>
      <Err text={err} retry={reload} />
      <DataTable id="log" rows={data ?? []} cols={cols} rowKey={l => l.id} loading={loading}
        search={l => `${l.admin} ${ACTION_LABEL[l.action] ?? l.action} ${l.reason}`} searchLabel="חיפוש ביומן" defaults={{ sort: { key: 'at', dir: 'desc' } }}
        empty="עוד אין פעולות ביומן" />
    </>
  );
}
