'use client';
// Reports from users about listings, people and chats: open the subject, then mark the report
// as being handled, handled, or "no problem found" (each after "are you sure?", kept in the log).
import Link from 'next/link';
import { useState } from 'react';
import { adminCall, ago, dateTime, invalidateAdmin, useAdmin, useNow } from '@/lib/admin-client';
import { REPORT_ACTIONS, userHref, type ReportAction, type ReportRow } from '@/lib/admin-types';
import { DataTable, type Col } from './DataTable';
import { AdminConfirm, Err, Pill, RowMenu, useFlash } from './ui';

const ST: Record<string, { label: string; tone: string }> = {
  open: { label: 'חדש', tone: 'ember' }, in_review: { label: 'בטיפול', tone: 'sun' }, resolved: { label: 'טופל', tone: 'mint' }, dismissed: { label: 'לא נמצאה בעיה', tone: 'gray' },
};

export function AdminReports() {
  const now = useNow();
  const { data, err, loading, reload } = useAdmin<ReportRow[]>('reports');
  const [act, setAct] = useState<{ r: ReportRow; a: ReportAction } | null>(null);
  const [flash, say] = useFlash();
  const cols: Col<ReportRow>[] = [
    { key: 'at', label: 'מתי', sort: 'date', value: r => r.at, render: r => <span title={dateTime(r.at)}>{ago(r.at, now)}</span>, nowrap: true },
    { key: 'about', label: 'על מה', sort: 'text', value: r => r.about, render: r => <Link className="adm-link" href={r.href}>{r.about}</Link> },
    { key: 'reason', label: 'סיבה', filter: r => r.reason, render: r => <><b>{r.reason}</b>{r.details && <small className="muted"> · {r.details}</small>}</> },
    { key: 'reporter', label: 'מי דיווח', sort: 'text', value: r => r.reporter, render: r => <Link className="adm-link" href={userHref(r.reporter_id)}>{r.reporter}</Link> },
    { key: 'status', label: 'מצב', filter: r => r.status, filterLabel: v => ST[v]?.label ?? v, filterOrder: ['open', 'in_review', 'resolved', 'dismissed'],
      render: r => <Pill tone={ST[r.status]?.tone ?? 'gray'}>{ST[r.status]?.label ?? r.status}</Pill> },
    { key: 'actions', label: '', render: r => <RowMenu label={r.about} items={(Object.keys(REPORT_ACTIONS) as ReportAction[]).map(a => ({ text: REPORT_ACTIONS[a], onClick: () => setAct({ r, a }) }))} /> },
  ];
  return (
    <>
      <div className="adm-page-head"><h1>דיווחים</h1></div>
      <p className="page-lead">דיווחים של משתמשים על מודעות, משתמשים ושיחות. הבטחנו להם תשובה תוך 24 שעות.</p>
      <Err text={err} retry={reload} />
      <DataTable id="reports" rows={data ?? []} cols={cols} rowKey={r => r.id} loading={loading}
        search={r => `${r.about} ${r.reason} ${r.details} ${r.reporter}`} searchLabel="חיפוש בדיווחים"
        defaults={{ sort: { key: 'at', dir: 'desc' }, filters: { status: ['open', 'in_review'] } }} empty="אין דיווחים" />
      <AdminConfirm open={!!act} title={act ? `${REPORT_ACTIONS[act.a]}: ${act.r.about}` : ''} text="המצב של הדיווח יתעדכן ויירשם ביומן."
        ok={act ? REPORT_ACTIONS[act.a] : ''} onClose={() => setAct(null)}
        onConfirm={async () => { await adminCall('reportAction', { id: act!.r.id, action: act!.a }); say('בוצע'); invalidateAdmin(); reload(); }} />
      {flash}
    </>
  );
}
