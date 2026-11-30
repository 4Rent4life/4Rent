'use client';
// Every admin action and every look at private data: who, what, why, when.
import Link from 'next/link';
import { useState } from 'react';
import { dateTime, useAdmin } from '@/lib/admin-client';
import { ACTION_LABEL, type LogRow } from '@/lib/admin-types';
import { Err, Pager } from './ui';

const href = (l: LogRow) => (l.target_type === 'user' ? `/admin/users/${l.target_id}` : l.target_type === 'booking' ? `/admin/bookings/${l.target_id}` : l.target_type === 'item' ? `/admin/items?q=${l.target_id}` : null);

export function AdminLog() {
  const [page, setPage] = useState(0);
  const { data, err, loading, reload } = useAdmin<{ rows: LogRow[]; total: number; size: number }>('log', { page }, []);
  return (
    <>
      <div className="adm-page-head"><h1>יומן פעולות</h1></div>
      <Err text={err} retry={reload} />
      <div className="adm-table-wrap" aria-busy={loading}>
        <table className="adm-table">
          <thead><tr><th>מתי</th><th>מנהל</th><th>פעולה</th><th>על מה</th><th>סיבה</th></tr></thead>
          <tbody>
            {(data?.rows ?? []).map(l => {
              const h = href(l);
              return (
                <tr key={l.id} style={{ cursor: 'default' }}>
                  <td className="num muted">{dateTime(l.at)}</td><td>{l.admin || '—'}</td><td><b>{ACTION_LABEL[l.action] ?? l.action}</b></td>
                  <td>{h ? <Link href={h} className="adm-link">{l.target_type === 'user' ? 'משתמש' : l.target_type === 'booking' ? `הזמנה #${l.target_id}` : `מודעה #${l.target_id}`}</Link> : '—'}</td>
                  <td className="muted">{l.reason || '—'}</td>
                </tr>
              );
            })}
            {data && !data.rows.length && <tr><td colSpan={5} className="adm-empty">עוד אין פעולות ביומן</td></tr>}
          </tbody>
        </table>
      </div>
      {data && <Pager page={page} total={data.total} size={data.size} onPage={setPage} />}
    </>
  );
}
