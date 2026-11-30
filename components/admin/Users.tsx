'use client';
// Users: searchable list, and one user's card with actions, listings, bookings, notes and history.
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { adminCall, ago, dateShort, dateTime, ils, phone, useAdmin } from '@/lib/admin-client';
import { ACTION_LABEL, USER_ACTIONS, type UserAction, type UserDetail, type UserRow } from '@/lib/admin-types';
import { Icon } from '../Icon';
import { Avatar, BookingPill, Err, ITEM_STATUS, Notes, Pager, Pill, ReasonDialog, useFlash } from './ui';

const FILTERS: [string, string][] = [['all', 'כולם'], ['new', 'חדשים (7 ימים)'], ['suspended', 'מושעים'], ['admins', 'מנהלים'], ['test', 'חשבונות דוגמה']];

export function UserTags({ u }: { u: UserRow }) {
  return (
    <span className="pills">
      {u.suspended && <Pill tone="ember">מושעה</Pill>}
      {u.is_admin && <Pill tone="violet">מנהל</Pill>}
      {u.verified && <Pill tone="mint">מאומת</Pill>}
      {u.trusted && <Pill tone="sky">משכיר אמין</Pill>}
      {u.strikes > 0 && <Pill tone="sun">{u.strikes} נק׳ אמינות</Pill>}
    </span>
  );
}

export function AdminUsers() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(''), [filter, setFilter] = useState(sp.get('filter') ?? 'all'), [page, setPage] = useState(0);
  const [term, setTerm] = useState('');
  const { data, err, loading, reload } = useAdmin<{ rows: UserRow[]; total: number; size: number }>('users', { q: term, filter, page }, []);
  return (
    <>
      <div className="adm-page-head">
        <h1>משתמשים</h1>
        <form onSubmit={e => { e.preventDefault(); setPage(0); setTerm(q); }} style={{ display: 'flex', gap: 8 }}>
          <input className="adm-filter" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="שם, שם משתמש, מייל או טלפון" aria-label="חיפוש משתמשים" style={{ width: 260 }} />
          <button className="adm-btn" type="submit"><Icon name="search" />חיפוש</button>
        </form>
        <select className="adm-filter" value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }} aria-label="סינון">
          {FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <Err text={err} retry={reload} />
      <div className="adm-table-wrap" aria-busy={loading}>
        <table className="adm-table">
          <thead><tr><th>משתמש</th><th>טלפון</th><th>עיר</th><th>מודעות</th><th>הזמנות</th><th>הצטרף</th><th>כניסה אחרונה</th><th>סטטוס</th></tr></thead>
          <tbody>
            {(data?.rows ?? []).map(u => (
              <tr key={u.id} onClick={() => router.push(`/admin/users/${u.id}`)}>
                <td><Link href={`/admin/users/${u.id}`} className="adm-who" onClick={e => e.stopPropagation()}><Avatar name={u.first} src={u.avatar} /><span><b>{u.first} {u.last}</b><small dir="ltr" style={{ textAlign: 'right' }}>{u.username} · {u.email}</small></span></Link></td>
                <td className="num" dir="ltr" style={{ textAlign: 'right' }}>{u.phone ? phone(u.phone) : '—'}</td>
                <td className="muted">{u.city ?? '—'}</td>
                <td className="num">{u.items}</td>
                <td className="num">{u.bookings}</td>
                <td className="num muted">{dateShort(u.created_at)}</td>
                <td className="num muted">{u.last_sign_in_at ? ago(u.last_sign_in_at) : '—'}</td>
                <td><UserTags u={u} /></td>
              </tr>
            ))}
            {data && !data.rows.length && <tr><td colSpan={8} className="adm-empty">לא נמצאו משתמשים</td></tr>}
          </tbody>
        </table>
      </div>
      {data && <Pager page={page} total={data.total} size={data.size} onPage={setPage} />}
    </>
  );
}

export function AdminUser({ id }: { id: string }) {
  const { data, err, reload } = useAdmin<UserDetail>('user', { id }, [id]);
  const [act, setAct] = useState<UserAction | null>(null);
  const [mail, setMail] = useState(false);
  const [flash, say] = useFlash();
  if (err) return <Err text={err} retry={reload} />;
  if (!data) return <div className="adm-sk" style={{ height: 400 }} />;
  const u = data.user;
  const actions: UserAction[] = [
    u.suspended ? 'unsuspend' : 'suspend', u.verified ? 'unverify' : 'verify', u.trusted ? 'untrust' : 'trust',
    ...(u.strikes > 0 ? ['resetStrikes' as const] : []), u.is_admin ? 'removeAdmin' : 'makeAdmin',
  ];
  const texts: Partial<Record<UserAction, string>> = {
    suspend: 'המשתמש לא יוכל להתחבר, והמודעות שלו יושהו ויוסתרו מהאתר. אפשר לבטל בכל רגע.',
    unsuspend: 'המשתמש יוכל להתחבר שוב, והמודעות שהושהו בהשעיה יחזרו לאתר.',
    makeAdmin: 'המשתמש יקבל גישה מלאה למסך הניהול, כולל פרטים פרטיים של כל המשתמשים.',
  };
  return (
    <>
      <Link href="/admin/users" className="adm-back"><Icon name="chev-r" />כל המשתמשים</Link>
      <div className="adm-detail">
        <div style={{ minWidth: 0 }}>
          <section className="adm-card">
            <div className="adm-profile">
              <Avatar name={u.first} src={u.avatar} size={72} />
              <div style={{ minWidth: 0 }}>
                <h1>{u.first} {u.last}</h1>
                <p style={{ color: 'var(--muted)', margin: '2px 0 8px' }} dir="ltr">{u.username}</p>
                <UserTags u={u} />
              </div>
            </div>
            <dl className="adm-dl" style={{ marginTop: 18 }}>
              <dt>מייל</dt><dd dir="ltr" style={{ textAlign: 'right' }}>{u.email} {u.email_verified ? '✓' : ''}</dd>
              <dt>טלפון</dt><dd dir="ltr" style={{ textAlign: 'right' }}>{u.phone ? phone(u.phone) : '—'}</dd>
              <dt>עיר</dt><dd>{u.city ?? '—'}</dd>
              <dt>הצטרף</dt><dd>{dateTime(u.created_at)}</dd>
              <dt>כניסה אחרונה</dt><dd>{u.last_sign_in_at ? dateTime(u.last_sign_in_at) : '—'}</dd>
              <dt>תנאי שימוש</dt><dd>{u.terms_at ? `אושרו ${dateShort(u.terms_at)}` : '—'}</dd>
              <dt>דיוור שיווקי</dt><dd>{u.marketing ? 'מאשר' : 'לא מאשר'}</dd>
            </dl>
          </section>

          <section className="adm-section">
            <h2>מודעות ({data.items.length})</h2>
            <div className="adm-table-wrap"><table className="adm-table">
              <thead><tr><th>מודעה</th><th>מחיר</th><th>צפיות</th><th>הזמנות</th><th>סטטוס</th></tr></thead>
              <tbody>
                {data.items.map(it => (
                  <tr key={it.id} onClick={() => window.open(`/item/${it.id}`, '_blank')}>
                    <td><b>{it.title}</b> <small className="muted">#{it.id}</small></td><td className="num">{ils(it.price)}</td><td className="num">{it.views}</td><td className="num">{it.bookings}</td>
                    <td><Pill tone={ITEM_STATUS[it.status]?.tone ?? 'gray'}>{ITEM_STATUS[it.status]?.label ?? it.status}</Pill></td>
                  </tr>
                ))}
                {!data.items.length && <tr><td colSpan={5} className="adm-empty">אין מודעות</td></tr>}
              </tbody>
            </table></div>
          </section>

          <section className="adm-section">
            <h2>הזמנות ({data.bookings.length})</h2>
            <div className="adm-table-wrap"><table className="adm-table">
              <thead><tr><th>#</th><th>פריט</th><th>תפקיד</th><th>תאריכים</th><th>סטטוס</th></tr></thead>
              <tbody>
                {data.bookings.map(b => (
                  <tr key={b.id} onClick={() => location.assign(`/admin/bookings/${b.id}`)}>
                    <td className="num">#{b.id}</td><td>{b.item}</td><td className="muted">{b.owner_id === u.id ? `משכיר ל${b.renter}` : `שוכר מ${b.owner}`}</td>
                    <td className="num muted">{dateShort(b.first_day)} – {dateShort(b.last_day)}</td><td><BookingPill s={b.status} /></td>
                  </tr>
                ))}
                {!data.bookings.length && <tr><td colSpan={5} className="adm-empty">אין הזמנות</td></tr>}
              </tbody>
            </table></div>
          </section>
        </div>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="adm-card">
            <h2 style={{ marginBottom: 12 }}>פעולות</h2>
            <div className="adm-actions">
              {actions.map(a => <button key={a} type="button" className={`adm-btn${a === 'suspend' || a === 'removeAdmin' ? ' danger' : ''}`} onClick={() => setAct(a)}>{USER_ACTIONS[a]}</button>)}
              <button type="button" className="adm-btn primary" onClick={() => setMail(true)}><Icon name="mail" />שליחת מייל</button>
            </div>
          </section>
          <Notes type="user" id={u.id} initial={data.notes} />
          {data.log.length > 0 && (
            <section className="adm-card">
              <h2 style={{ marginBottom: 10 }}>היסטוריית ניהול</h2>
              <ul className="adm-feed">{data.log.map(l => <li key={l.id}><div className="row"><span className="t"><b>{ACTION_LABEL[l.action] ?? l.action}</b><small>{l.admin} · {dateTime(l.at)}{l.reason ? ` · ${l.reason}` : ''}</small></span></div></li>)}</ul>
            </section>
          )}
        </aside>
      </div>

      <ReasonDialog open={!!act} title={act ? `${USER_ACTIONS[act]}: ${u.first} ${u.last}` : ''} text={(act && texts[act]) || 'הפעולה תירשם ביומן הפעולות.'}
        ok={act ? USER_ACTIONS[act] : ''} danger={act === 'suspend' || act === 'removeAdmin'} onClose={() => setAct(null)}
        onConfirm={async reason => { await adminCall('userAction', { id: u.id, action: act, reason }); say('בוצע'); reload(); }} />
      <MailDialog open={mail} name={u.first} onClose={() => setMail(false)} onSend={async (subject, body) => { await adminCall('message', { id: u.id, subject, body }); say('המייל נשלח'); reload(); }} />
      {flash}
    </>
  );
}

function MailDialog({ open, name, onClose, onSend }: { open: boolean; name: string; onClose: () => void; onSend: (s: string, b: string) => Promise<void> }) {
  const [subject, setSubject] = useState(''), [body, setBody] = useState('');
  return (
    <ReasonDialog open={open} title={`מייל ל${name}`} text="המייל יישלח מכתובת 4Rent, בעיצוב של האתר." ok="שליחה" onClose={onClose} noReason canConfirm={!!subject.trim() && !!body.trim()}
      extra={<>
        <div className="adm-field"><label htmlFor="mSub">נושא</label><input id="mSub" value={subject} onChange={e => setSubject(e.target.value)} /></div>
        <div className="adm-field"><label htmlFor="mBody">תוכן</label><textarea id="mBody" rows={6} value={body} onChange={e => setBody(e.target.value)} /></div>
      </>}
      onConfirm={async () => { await onSend(subject, body); setSubject(''); setBody(''); }} />
  );
}
