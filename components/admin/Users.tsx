'use client';
// Users: a sortable, filterable list; ?id=<user> opens the user's card on the same
// page (instant, no server round trip for the page itself).
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { adminCall, ago, dateShort, dateTime, ils, invalidateAdmin, phone, useAdmin, useNow } from '@/lib/admin-client';
import { ACTION_LABEL, USER_ACTIONS, bookingHref, itemHref, userHref, type IdStatus, type UserAction, type UserDetail, type UserRow } from '@/lib/admin-types';
import { CityBox, type City } from '@/components/publish/CityBox';
import { Icon } from '@/components/ui/Icon';
import { DataTable, type Col } from './DataTable';
import { Avatar, BookingPill, Err, ITEM_STATUS, Notes, Pill, AdminConfirm, useFlash } from './ui';

const TAG: Record<string, { label: string; tone: string }> = {
  suspended: { label: 'מושעה', tone: 'ember' }, admin: { label: 'מנהל', tone: 'violet' }, verified: { label: 'זהות מאומתת', tone: 'mint' },
  trusted: { label: 'משכיר אמין', tone: 'sky' }, strikes: { label: 'יש נקודות אמינות', tone: 'sun' }, regular: { label: 'רגיל', tone: 'gray' },
};
const tagsOf = (u: UserRow) => {
  const t = [u.suspended && 'suspended', u.is_admin && 'admin', u.verified && 'verified', u.trusted && 'trusted', u.strikes > 0 && 'strikes'].filter(Boolean) as string[];
  return t.length ? t : ['regular'];
};
// Identity verification by ID card (Didit). "פטור" = staff let the user rent without it (quiet).
const ID: Record<IdStatus | 'exempt', { label: string; tone: string }> = {
  approved: { label: 'מאומת', tone: 'mint' }, exempt: { label: 'פטור', tone: 'violet' }, in_review: { label: 'ת״ז כפולה, לאישור', tone: 'sun' },
  pending: { label: 'באמצע אימות', tone: 'sky' }, declined: { label: 'נדחה', tone: 'ember' }, unverified: { label: 'לא מאומת', tone: 'gray' },
};
// The document Didit read, in words (Didit's document_type values)
const DOC: Record<string, string> = { 'Identity Card': 'תעודת זהות', 'Driving License': 'רישיון נהיגה', Passport: 'דרכון' };
const idOf = (u: UserRow): IdStatus | 'exempt' => (u.id_status !== 'approved' && u.id_exempt ? 'exempt' : u.id_status);
const IdPill = ({ u }: { u: UserRow }) => <Pill tone={ID[idOf(u)].tone}>{ID[idOf(u)].label}</Pill>;

const UserTags = ({ u }: { u: UserRow }) => (
  <span className="pills">{tagsOf(u).filter(t => t !== 'regular').map(t => <Pill key={t} tone={TAG[t].tone}>{t === 'strikes' ? `${u.strikes} נק׳ אמינות` : TAG[t].label}</Pill>)}</span>
);

const PastTags = ({ u }: { u: UserRow }) => (
  <span className="pills">
    {u.erased_at ? <Pill tone="gray">הפרטים נמחקו</Pill> : <Pill tone="sun">חשבון שנמחק</Pill>}
    {u.blocked && <Pill tone="ember">חסום להרשמה מחדש</Pill>}
  </span>
);

export function AdminUsers() {
  const sp = useSearchParams();
  const id = sp.get('id');
  return id ? <AdminUser id={id} /> : <UsersList />;
}

function UsersList() {
  const router = useRouter();
  const sp = useSearchParams();
  const now = useNow();
  const { data, err, loading, reload } = useAdmin<UserRow[]>('users');
  const [showTest, setShowTest] = useState(false);
  const past = sp.get('past') === '1';
  const rows = useMemo(() => (data ?? []).filter(u => !!u.deleted_at === past && (showTest || !u.test)), [data, showTest, past]);
  const initialStatus = sp.get('f.status');
  const cols: Col<UserRow>[] = [
    { key: 'name', label: 'משתמש', sort: 'text', value: u => `${u.first} ${u.last}`,
      render: u => <Link href={`/admin/users?id=${u.id}`} className="adm-who"><Avatar name={u.first} src={u.avatar} /><span><b>{u.first} {u.last}</b><small dir="ltr">{u.email}</small></span></Link> },
    { key: 'contact', label: 'פרטי קשר', render: u => <span className="two"><span dir="ltr">{u.phone ? phone(u.phone) : '—'}</span><small dir="ltr">{u.email}</small></span> },
    { key: 'city', label: 'עיר', sort: 'text', value: u => u.city ?? '', filter: u => u.city ?? 'לא צוינה', render: u => u.city ?? <span className="muted">—</span> },
    { key: 'items', label: 'מודעות', sort: 'number', value: u => u.items, render: u => u.items, nowrap: true },
    { key: 'bookings', label: 'הזמנות', sort: 'number', value: u => u.bookings, render: u => u.bookings, nowrap: true },
    { key: 'joined', label: 'הצטרף', sort: 'date', value: u => u.created_at, render: u => <span title={dateTime(u.created_at)}>{dateShort(u.created_at)}</span>, nowrap: true },
    { key: 'seen', label: 'כניסה אחרונה', sort: 'date', value: u => u.last_sign_in_at, render: u => (u.last_sign_in_at ? <span title={dateTime(u.last_sign_in_at)}>{ago(u.last_sign_in_at, now)}</span> : <span className="muted">אף פעם</span>), nowrap: true },
    { key: 'idv', label: 'אימות ת״ז', sort: 'text', value: u => ID[idOf(u)].label, filter: u => idOf(u), filterLabel: v => ID[v as IdStatus]?.label ?? v,
      filterOrder: Object.keys(ID), render: u => <span className="two"><IdPill u={u} />{u.id_number && <small dir="ltr">{u.id_number}</small>}</span>, nowrap: true },
    { key: 'status', label: 'סטטוס', filter: tagsOf, filterLabel: v => TAG[v]?.label ?? v, filterOrder: Object.keys(TAG), render: u => <UserTags u={u} /> },
  ];
  if (past) cols.splice(-1, 1,
    { key: 'deleted', label: 'נמחק', sort: 'date', value: u => u.deleted_at, render: u => <span title={dateTime(u.deleted_at!)}>{dateShort(u.deleted_at!)}</span>, nowrap: true },
    { key: 'state', label: 'מצב', render: u => <PastTags u={u} /> });
  return (
    <>
      <div className="adm-page-head"><h1>{past ? 'משתמשי עבר' : 'משתמשים'}</h1>
        <Link className="adm-btn" href={past ? '/admin/users' : '/admin/users?past=1'}>{past ? 'למשתמשים הפעילים' : 'משתמשי עבר'}</Link></div>
      <Err text={err} retry={reload} />
      <DataTable key={past ? 'past' : 'live'} id={past ? 'users-past' : 'users'} rows={rows} cols={cols} rowKey={u => u.id} loading={loading}
        onRow={u => router.push(`/admin/users?id=${u.id}`)} rowLabel={u => `${u.first} ${u.last}, לכרטיס המשתמש`}
        search={u => `${u.first} ${u.last} ${u.email} ${u.phone} ${u.phone.replace(/^972/, '0')} ${u.id_number ?? ''}`} searchLabel="חיפוש לפי שם, מייל, טלפון או ת״ז"
        initial={initialStatus ? { filters: { status: [initialStatus] } } : null} defaults={{ sort: { key: 'joined', dir: 'desc' } }}
        empty={past ? 'אין משתמשים שמחקו את החשבון' : 'לא נמצאו משתמשים'}
        toolbar={<label className="dt-toggle"><input type="checkbox" checked={showTest} onChange={e => setShowTest(e.target.checked)} />להציג גם חשבונות דוגמה</label>} />
    </>
  );
}

function AdminUser({ id }: { id: string }) {
  const { data, err, loading, reload } = useAdmin<UserDetail>('user', { id });
  const [act, setAct] = useState<UserAction | null>(null);
  const [mail, setMail] = useState(false);
  const [cityEdit, setCityEdit] = useState(false);
  const [flash, say] = useFlash();
  const now = useNow();
  const gone = !!data?.user.deleted_at;
  const back = <Link href={gone ? '/admin/users?past=1' : '/admin/users'} className="adm-back"><Icon name="chev-r" />{gone ? 'לכל משתמשי העבר' : 'לכל המשתמשים'}</Link>;
  if (err) return <>{back}<Err text={err} retry={reload} /></>;
  if (loading || !data) return <>{back}<div className="adm-sk" style={{ height: 400 }} /></>;
  const u = data.user;
  const actions: UserAction[] = u.deleted_at ? (u.erased_at ? [] : ['restore', 'erase']) : [
    u.suspended ? 'unsuspend' : 'suspend', u.verified ? 'unverify' : 'verify', u.trusted ? 'untrust' : 'trust',
    ...(u.strikes > 0 ? ['resetStrikes' as const] : []), u.is_admin ? 'removeAdmin' : 'makeAdmin',
    ...(u.id_status === 'in_review' ? ['idApprove' as const, 'idReject' as const] : []),
    ...(u.id_status === 'approved' ? [] : [u.id_exempt ? 'idUnexempt' as const : 'idExempt' as const]),
  ];
  const texts: Partial<Record<UserAction, string>> = {
    restore: 'החשבון יחזור כמו שהיה: המשתמש יוכל להתחבר, והמודעות שהוסרו במחיקה יחזרו לאתר. אם כבר נפתח חשבון חדש עם אותו מייל או ת״ז, ההחזרה תיחסם.',
    erase: `שם המשפחה, הטלפון, התמונה, הכתובות ופרטי הת״ז יימחקו לצמיתות, והשם הפרטי יוחלף ב"משתמש". הזמנות, תשלומים, ביקורות והודעות נשארים. אחרי זה אי אפשר להחזיר את החשבון.${u.blocked ? ' החשבון חסום, ולכן המייל והת״ז נשמרים כדי שלא יוכל להירשם מחדש.' : ''}`,
    suspend: 'המשתמש יתנתק ולא יוכל להתחבר, והמודעות שלו יוסתרו מהאתר. אפשר לבטל בכל רגע, והמודעות יחזרו.',
    unsuspend: 'המשתמש יוכל להתחבר שוב, והמודעות שהוסתרו בהשעיה יחזרו לאתר.',
    makeAdmin: 'המשתמש יקבל גישה מלאה למסך הניהול, כולל טלפונים, מיילים וכתובות של כל המשתמשים.',
    verify: 'יופיע ליד השם שלו תג "זהות מאומתת". מסמנים אחרי שבדקתם תעודה מזהה.',
    trust: 'יופיע תג "משכיר אמין" בפרופיל ובמודעות שלו.',
    resetStrikes: 'נקודות האמינות מתאפסות. השעיה קיימת לא מתבטלת מזה.',
    idExempt: 'המשתמש יוכל לשכור ולהשכיר בלי אימות ת״ז. זה לא מופיע בשום מקום באתר, ואף משתמש אחר לא יודע על זה.',
    idUnexempt: 'מעכשיו המשתמש יצטרך לאמת ת״ז לפני ההשכרה הבאה.',
    idApprove: 'מספר הת״ז שלו כבר רשום אצל משתמש אחר. אישור יסמן אותו כמאומת למרות זאת.',
    idReject: 'האימות שלו יסומן כנדחה, והוא לא יוכל לשכור או להשכיר עד שיאמת שוב בהצלחה.',
  };
  const done = (text: string) => { say(text); invalidateAdmin(); reload(); };
  return (
    <>
      {back}
      <div className="adm-detail">
        <div style={{ minWidth: 0 }}>
          <section className="adm-card">
            <div className="adm-profile">
              <Avatar name={u.first} src={u.avatar} size={72} />
              <div style={{ minWidth: 0 }}>
                <h1>{u.first} {u.last}</h1>
                <p style={{ color: 'var(--muted)', margin: '2px 0 8px' }} dir="ltr">{u.email}</p>
                {u.deleted_at ? <PastTags u={u} /> : <UserTags u={u} />}
                {u.deleted_at && <p className="muted-s">נמחק ב-{dateTime(u.deleted_at)}</p>}
              </div>
            </div>
            <dl className="adm-dl" style={{ marginTop: 18 }}>
              <dt>מייל</dt><dd><a className="adm-link" href={`mailto:${u.email}`} dir="ltr">{u.email}</a> {u.email_verified ? <Pill tone="mint">מאומת</Pill> : <Pill tone="sun">לא אומת</Pill>}</dd>
              <dt>טלפון</dt><dd>{u.phone ? <a className="adm-link" href={`tel:+${u.phone}`} dir="ltr">{phone(u.phone)}</a> : '—'}</dd>
              <dt>עיר</dt><dd className="dd-edit">{u.city ?? <span className="muted">לא ידועה</span>}<button type="button" className="adm-btn sm" onClick={() => setCityEdit(true)} aria-label={`עריכת העיר של ${u.first}`}><Icon name="pin" />עריכה</button></dd>
              <dt>הצטרף</dt><dd>{dateTime(u.created_at)} ({ago(u.created_at, now)})</dd>
              <dt>כניסה אחרונה</dt><dd>{u.last_sign_in_at ? `${dateTime(u.last_sign_in_at)} (${ago(u.last_sign_in_at, now)})` : 'עוד לא התחבר'}</dd>
              <dt>אימות ת״ז</dt><dd><IdPill u={u} /></dd>
              <dt>מספר ת״ז</dt><dd>{u.id_number ? <><span dir="ltr">{u.id_number}</span>{u.id_doc && <small className="muted"> ({DOC[u.id_doc] ?? u.id_doc})</small>}</> : <span className="muted">—</span>}</dd>
              {u.id_status === 'in_review' && <><dt>למה לאישור ידני</dt><dd>מספר הת״ז כבר רשום אצל משתמש אחר.{u.id_dup_of && <> <Link className="adm-link" href={userHref(u.id_dup_of)}>לכרטיס של המשתמש הזה</Link></>} לאשר או לדחות: בכפתורים "אישור ת״ז כפולה" או "דחיית ת״ז כפולה" בתיבת הפעולות.</dd></>}
              <dt>תנאי שימוש</dt><dd>{u.terms_at ? `אישר ב-${dateShort(u.terms_at)}` : '—'}</dd>
              <dt>דיוור שיווקי</dt><dd>{u.marketing ? 'מסכים לקבל' : 'לא מסכים'}</dd>
            </dl>
          </section>

          <section className="adm-section">
            <h2>מודעות ({data.items.length})</h2>
            <div className="adm-table-wrap"><table className="adm-table">
              <thead><tr><th>מודעה</th><th>מחיר</th><th>צפיות</th><th>הזמנות</th><th>סטטוס</th></tr></thead>
              <tbody>
                {data.items.map(it => (
                  <tr key={it.id}>
                    <td><Link className="adm-link" href={itemHref(it.id)}>{it.title}</Link> <small className="muted">#{it.id}</small></td><td className="num">{ils(it.price)}</td><td className="num">{it.views}</td><td className="num">{it.bookings}</td>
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
              <thead><tr><th>מספר</th><th>פריט</th><th>בתפקיד</th><th>תאריכים</th><th>סטטוס</th></tr></thead>
              <tbody>
                {data.bookings.map(b => (
                  <tr key={b.id}>
                    <td className="num"><Link className="adm-link" href={bookingHref(b.id)}>#{b.id}</Link></td><td>{b.item}</td><td className="muted">{b.owner_id === u.id ? `משכיר ל${b.renter}` : `שוכר מ${b.owner}`}</td>
                    <td className="num muted"><bdi dir="ltr">{dateShort(b.first_day)} – {dateShort(b.last_day)}</bdi></td><td><BookingPill s={b.status} /></td>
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
              {!u.deleted_at && <button type="button" className="adm-btn primary" onClick={() => setMail(true)}><Icon name="mail" />שליחת מייל</button>}
              {actions.map(a => <button key={a} type="button" className={`adm-btn${a === 'suspend' || a === 'removeAdmin' || a === 'erase' ? ' danger' : ''}`} onClick={() => setAct(a)}>{USER_ACTIONS[a]}</button>)}
            </div>
            <p className="muted-s" style={{ marginTop: 10 }}>כל פעולה מבקשת אישור ונרשמת ביומן.</p>
          </section>
          <Notes type="user" id={u.id} initial={data.notes} />
          <section className="adm-card">
            <h2 style={{ marginBottom: 10 }}>היסטוריית ניהול</h2>
            {data.log.length ? <ul className="adm-feed">{data.log.map(l => <li key={l.id}><div className="row"><span className="t"><b>{ACTION_LABEL[l.action] ?? l.action}</b><small>{l.admin} · {dateTime(l.at)}{l.reason ? ` · ${l.reason}` : ''}</small></span></div></li>)}</ul>
              : <p className="muted-s">אין עדיין פעולות ניהול על המשתמש.</p>}
          </section>
        </aside>
      </div>

      <AdminConfirm open={!!act} title={act ? `${USER_ACTIONS[act]}: ${u.first} ${u.last}` : ''} text={(act && texts[act]) || 'הפעולה תירשם ביומן הפעולות.'}
        ok={act ? USER_ACTIONS[act] : ''} danger={act === 'suspend' || act === 'removeAdmin' || act === 'erase'} onClose={() => setAct(null)}
        onConfirm={async () => { await adminCall('userAction', { id: u.id, action: act }); done('בוצע'); }} />
      <CityDialog open={cityEdit} name={u.first} current={u.city} onClose={() => setCityEdit(false)}
        onSave={async city => { await adminCall('userCity', { id: u.id, city }); done(city ? `העיר עודכנה ל${city}` : 'העיר נמחקה'); }} />
      <MailDialog open={mail} name={u.first} onClose={() => setMail(false)} onSend={async (subject, body) => { await adminCall('message', { id: u.id, subject, body }); done('המייל נשלח'); }} />
      {flash}
    </>
  );
}

function MailDialog({ open, name, onClose, onSend }: { open: boolean; name: string; onClose: () => void; onSend: (s: string, b: string) => Promise<void> }) {
  const [subject, setSubject] = useState(''), [body, setBody] = useState('');
  return (
    <AdminConfirm open={open} title={`מייל ל${name}`} text="המייל יישלח מכתובת 4Rent, בעיצוב של האתר, ויירשם ביומן." ok="שליחה" onClose={onClose}
      canConfirm={!!subject.trim() && !!body.trim()}
      extra={<>
        <div className="adm-field"><label htmlFor="mSub">נושא</label><input id="mSub" value={subject} onChange={e => setSubject(e.target.value)} /></div>
        <div className="adm-field"><label htmlFor="mBody">תוכן</label><textarea id="mBody" rows={6} value={body} onChange={e => setBody(e.target.value)} /></div>
      </>}
      onConfirm={async () => { await onSend(subject, body); setSubject(''); setBody(''); }} />
  );
}

/** Change a user's city: pick a locality from the full list (same search as the publish form). */
function CityDialog({ open, name, current, onClose, onSave }: { open: boolean; name: string; current: string | null; onClose: () => void; onSave: (city: string) => Promise<void> }) {
  const [city, setCity] = useState<City | null>(null);
  return (
    <AdminConfirm open={open} title={`העיר של ${name}`} ok="שמירה" onClose={() => { setCity(null); onClose(); }}
      text={`עכשיו: ${current ?? 'לא ידועה'}. העיר מופיעה ליד השם בפרופיל ובכרטיס המשתמש.`}
      canConfirm={!!city}
      extra={<div className="adm-field adm-city"><label htmlFor="admCity">עיר חדשה</label><CityBox inputId="admCity" value={city} onChange={setCity} /></div>}
      onConfirm={async () => { await onSave(city!.name); setCity(null); }} />
  );
}
