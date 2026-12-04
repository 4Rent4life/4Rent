'use client';
// The personal area ("אזור אישי", /account/*): a side menu and one section per page.
// AccountShell loads my bookings and items once (MineCtx) for every section.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { fmtPhone, marketingConsent, saveDetails, setMarketingConsent } from '@/lib/account';
import { chatOpen, dayMid, daysIn, daysText, isOpen, type BookingRow } from '@/lib/booking';
import { useStore } from '@/lib/store';
import { AvatarPicker } from './AuthDialogs';
import { Avatar, BkList, MineCtx, StatusPill, coverOf, useMine, useMineCtx } from './BookingsPage';
import { Card } from './Card';
import { Icon } from './Icon';

const msg = (e: unknown) => (e instanceof Error ? e.message : 'משהו השתבש. נסו שוב.');

// ---------------------------------------------------------------------------
// Shell: side menu (a row of tabs on phones) + the section
// ---------------------------------------------------------------------------
export function AccountShell({ children }: { children: ReactNode }) {
  const s = useStore();
  const path = usePathname();
  const router = useRouter();
  const data = useMine();
  const u = s.user;
  // the personal area is not a search page: clear what was typed in the search box
  useEffect(() => { if (s.q) s.setQ(''); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.authReady) return (
    <main id="main" className="wrap acc-page" aria-busy="true">
      <div className="acc"><div className="acc-side sk" /><div className="acc-main"><span className="sk sk-line" /></div></div>
    </main>
  );
  if (!u) return (
    <main id="main" className="wrap acc-page">
      <div className="bk-empty">
        <span className="bk-empty-ic"><Icon name="lock" /></span>
        <h1>אזור אישי</h1>
        <p>כדי לראות הזמנות, הודעות ופריטים שאהבתם צריך להתחבר.</p>
        <button type="button" className="btn-primary" onClick={() => s.open('auth', 'in')}>התחברות</button>
      </div>
    </main>
  );

  const pending = data.mine.owner.filter(r => r.status === 'requested').length;
  const items = data.items?.length ?? 0, favs = s.favs.size;
  const nav: { href: string; label: string; icon: string; badge?: number; count?: number; sub?: string }[] = [
    { href: '/account', label: 'סקירה כללית', icon: 'grid' },
    { href: '/account/bookings', label: 'ההזמנות שלי', icon: 'cal', badge: pending, sub: pending ? `${pending} בקשות מחכות לתשובה שלך` : 'בקשות והשכרות' },
    { href: '/account/chats', label: 'צ\'אטים', icon: 'chat', badge: s.chatUnread, sub: s.chatUnread ? `${s.chatUnread} הודעות חדשות` : 'שיחות עם משכירים ושוכרים' },
    { href: '/account/items', label: 'המודעות שלי', icon: 'key', count: data.items?.length, sub: items ? `${items} מודעות` : 'עוד לא פרסמת' },
    { href: '/account/favorites', label: 'פריטים שאהבתי', icon: 'heart', count: s.favs.size, sub: favs ? `${favs} פריטים שמורים` : 'עוד לא שמרת' },
    { href: '/account/details', label: 'עדכון פרטים', icon: 'user', sub: 'שם, טלפון ותמונה' },
    ...(u.admin ? [{ href: '/admin', label: 'ניהול האתר', icon: 'shield', sub: 'למנהלים' }] : []),
  ];
  const hub = path === '/account';
  const here = nav.find(n => n.href !== '/account' && path.startsWith(n.href));
  const logout = async () => { await s.logout(); s.toast('התנתקת מהחשבון'); router.push('/'); };
  return (
    <MineCtx.Provider value={data}>
      <main id="main" className={`wrap acc-page${hub ? ' is-hub' : ' is-inner'}`}>
        {/* phones: the personal area opens on a plain menu; inner pages get one clear way back */}
        {hub ? (
          <div className="acc-hub">
            <div className="acc-hub-me">
              {u.avatar
                // eslint-disable-next-line @next/next/no-img-element
                ? <img className="acc-avatar" src={u.avatar} alt="" />
                : <span className="acc-avatar" aria-hidden="true">{u.first.slice(0, 1)}</span>}
              <b>שלום, {u.first}</b>
            </div>
            <nav aria-label="אזור אישי">
              <ul className="acc-hub-list">
                {nav.filter(n => n.href !== '/account').map(n => (
                  <li key={n.href}>
                    <Link href={n.href}>
                      <span className="acc-hub-ic" aria-hidden="true"><Icon name={n.icon} /></span>
                      <span className="acc-hub-t"><b>{n.label}</b>{n.sub && <small className={n.badge ? 'hot' : undefined}>{n.sub}</small>}</span>
                      {!!n.badge && <span className="pill-count" aria-hidden="true">{n.badge}</span>}
                      <Icon name="chev-l" className="acc-hub-go" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <button type="button" className="acc-hub-out" onClick={logout}><Icon name="logout" />התנתקות</button>
          </div>
        ) : (
          <Link href="/account" className="acc-back" aria-label={here ? `חזרה לאזור האישי (עכשיו: ${here.label})` : 'חזרה לאזור האישי'}><Icon name="chev-r" />אזור אישי</Link>
        )}
        <div className="acc">
          <aside className="acc-side" aria-label="אזור אישי">
            <div className="acc-me">
              {u.avatar
                // eslint-disable-next-line @next/next/no-img-element
                ? <img className="acc-avatar" src={u.avatar} alt="" />
                : <span className="acc-avatar" aria-hidden="true">{u.first.slice(0, 1)}</span>}
              <span className="acc-me-txt"><b>{u.first} {u.last}</b><small dir="ltr">{u.username}</small></span>
            </div>
            <nav className="acc-nav" aria-label="חלקי האזור האישי">
              <ul>
                {nav.map(n => {
                  const here = n.href === '/account' ? path === '/account' : path.startsWith(n.href);
                  return (
                    <li key={n.href}>
                      <Link href={n.href} aria-current={here ? 'page' : undefined}>
                        <Icon name={n.icon} /><span>{n.label}</span>
                        {!!n.badge && <span className="pill-count">{n.badge}<span className="sr-only"> חדשים</span></span>}
                        {!n.badge && !!n.count && <span className="acc-n">{n.count}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <button type="button" className="acc-out" onClick={logout}>
              <Icon name="logout" />התנתקות
            </button>
          </aside>
          <div className="acc-main">{children}</div>
        </div>
      </main>
    </MineCtx.Provider>
  );
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
export function AccountOverview() {
  const s = useStore();
  const { rows, items, mine, err, load } = useMineCtx();
  const u = s.user!;
  const waiting = mine.owner.filter(r => r.status === 'requested');
  const myOpen = mine.renter.filter(r => r.status === 'requested').length;
  const live = (rows ?? []).filter(r => ['approved', 'paid', 'picked_up'].includes(r.status)).length;
  const listed = (items ?? []).filter(i => i.status === 'active');
  const views = listed.reduce((a, i) => a + i.views, 0);
  const recent = useMemo(() => [...(rows ?? [])]
    .filter(r => isOpen(r.status) && !(r.role === 'owner' && r.status === 'requested'))
    .sort((a, b) => Date.parse(b.last_message_at ?? b.created_at) - Date.parse(a.last_message_at ?? a.created_at))
    .slice(0, 3), [rows]);
  const n = (v: number | null) => (v === null ? '–' : v.toLocaleString('he-IL'));
  const ready = !!rows && !!items;

  const tiles = [
    { href: '/account/bookings', n: ready ? waiting.length : null, label: 'בקשות שמחכות לתשובה', hot: waiting.length > 0 },
    { href: '/account/bookings', n: ready ? live : null, label: 'השכרות מאושרות' },
    { href: '/account/chats', n: ready ? s.chatUnread : null, label: 'הודעות שלא נקראו', hot: s.chatUnread > 0 },
    { href: '/account/items', n: ready ? listed.length : null, label: 'מודעות באתר' },
    { href: '/account/items', n: ready ? views : null, label: 'צפיות במודעות' },
    { href: '/account/favorites', n: s.favs.size, label: 'פריטים שאהבתי' },
  ];
  return (
    <>
      <div className="bk-head"><h1>שלום, {u.first}</h1></div>
      {err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>}
      <ul className="acc-tiles">
        {tiles.map(t => (
          <li key={t.label}>
            <Link href={t.href} className={`acc-tile${t.hot ? ' hot' : ''}`} aria-busy={t.n === null || undefined}>
              <b>{n(t.n)}</b><span>{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      {waiting.length > 0 && (
        <>
          <BkList title={waiting.length === 1 ? 'בקשה אחת מחכה לתשובה' : `${waiting.length} בקשות מחכות לתשובה`} rows={waiting.slice(0, 3)} />
          <p className="acc-more"><Link href="/account/bookings" className="link-btn">לאישור או דחייה בהזמנות שלי</Link></p>
        </>
      )}
      {recent.length > 0 && <BkList title="פעילות אחרונה" rows={recent} />}
      {ready && !rows!.length && !myOpen && (
        <div className="acc-cta">
          <div>
            <h2>{items!.length ? 'עוד אין הזמנות' : 'מתחילים כאן'}</h2>
            <p>{items!.length ? 'כשמישהו יבקש לשכור פריט שלך, או כשתשלחו בקשה לשכור, זה יופיע כאן.' : 'אפשר לחפש משהו לשכור באזור, או לפרסם פריט שעומד בבית ומחכה לשימוש.'}</p>
          </div>
          <div className="acc-cta-btns">
            <Link href="/#items" className="btn-ghost sm"><Icon name="search" />חיפוש פריטים</Link>
            <button type="button" className="btn-primary sm" onClick={() => s.open('publish', true)}><Icon name="plus" />פרסום פריט</button>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Chats: every booking with an open conversation, newest first
// ---------------------------------------------------------------------------
export function AccountChats() {
  const { rows, err, load } = useMineCtx();
  const chats = useMemo(() => (rows ?? [])
    .filter(r => chatOpen(r.status) || r.last_message)
    .sort((a, b) => Date.parse(b.last_message_at ?? b.created_at) - Date.parse(a.last_message_at ?? a.created_at)), [rows]);
  return (
    <>
      <div className="bk-head"><h1>צ&apos;אטים</h1></div>
      {err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>}
      {!rows && !err && <ul className="bk-list" aria-busy="true" aria-label="טוען">{[0, 1, 2].map(i => <li key={i} className="bk-row sk-row"><span className="sk bk-thumb" /><span className="sk sk-line" /></li>)}</ul>}
      {rows && !chats.length && (
        <div className="bk-empty">
          <span className="bk-empty-ic"><Icon name="chat" /></span>
          <h2>עוד אין צ&apos;אטים</h2>
          <p>הצ&apos;אט נפתח אחרי שבעל הפריט מאשר שהפריט פנוי בתאריכים. מאותו רגע אפשר לתאם כאן את האיסוף.</p>
          <Link href="/account/bookings" className="btn-primary">להזמנות שלי</Link>
        </div>
      )}
      {chats.length > 0 && (
        <>
          <ChatGroup title="הפריטים שלך, בהשכרה לאחרים" tone="owner" rows={chats.filter(r => r.role === 'owner')} />
          <ChatGroup title="פריטים ששכרת מאחרים" tone="renter" rows={chats.filter(r => r.role === 'renter')} />
        </>
      )}
    </>
  );
}

function ChatGroup({ title, tone, rows }: { title: string; tone: 'owner' | 'renter'; rows: BookingRow[] }) {
  if (!rows.length) return null;
  return (
    <section className="cg" aria-label={title}>
      <h2 className={`cg-title ${tone}`}><Icon name={tone === 'owner' ? 'key' : 'bag'} />{title}<span className="tab-n"> {rows.length}</span></h2>
      <ul className="cg-list">{rows.map(r => <ChatRow key={r.id} r={r} />)}</ul>
    </section>
  );
}

/** One conversation: the item first, then who it is with, the dates and whether anything new arrived. */
function ChatRow({ r }: { r: BookingRow }) {
  const photo = coverOf(r, 200);
  const owner = r.role === 'owner';
  const name = r.other_first_name ?? (owner ? 'השוכר' : 'בעל הפריט');
  const n = daysIn(r.first_day, r.last_day);
  const dates = r.first_day === r.last_day ? dayMid(r.first_day) : `${dayMid(r.first_day)} – ${dayMid(r.last_day)}`;
  return (
    <li>
      <Link href={`/bookings/${r.id}`} className={`cr ${owner ? 'owner' : 'renter'}${r.unread ? ' unread' : ''}`}
        aria-label={`${r.item_title}, ${owner ? `בהשכרה ל${name}` : `שכירה מ${name}`}, ${dates}, ${r.unread ? `${r.unread} הודעות חדשות` : 'אין הודעות חדשות'}`}>
        <span className="cr-photo">
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} alt="" loading="lazy" />
            : <Icon name="key" />}
        </span>
        <span className="cr-body">
          <b className="cr-title">{r.item_title}</b>
          <span className="cr-who">
            <Avatar name={r.other_first_name} path={r.other_avatar_path} size={22} />
            {owner ? `בהשכרה ל${name}` : `שוכרים מ${name}`}
          </span>
          <span className="cr-dates"><Icon name="cal" />{dates}<small> · {daysText(n)}</small></span>
        </span>
        <span className="cr-side">
          {r.unread > 0
            ? <span className="cr-new">{r.unread === 1 ? 'הודעה חדשה' : `${r.unread} הודעות חדשות`}</span>
            : <span className="cr-none">אין הודעות חדשות</span>}
          <StatusPill r={r} />
          <Icon name="chev-l" className="cr-go" />
        </span>
      </Link>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------
export function AccountFavorites() {
  const s = useStore();
  const list = s.items.filter(i => s.favs.has(i.id));
  const gone = s.favs.size - list.length;
  return (
    <>
      <div className="bk-head"><h1>פריטים שאהבתי</h1></div>
      {list.length ? (
        <>
          <ul className="results-grid acc-favs">{list.map(it => <Card key={it.id} it={it} />)}</ul>
          {gone > 0 && <p className="hint-sm acc-gone">{gone === 1 ? 'פריט אחד ששמרת כבר לא זמין באתר.' : `${gone} פריטים ששמרת כבר לא זמינים באתר.`}</p>}
        </>
      ) : (
        <div className="bk-empty">
          <span className="bk-empty-ic"><Icon name="heart" /></span>
          <h2>{gone > 0 ? 'הפריטים ששמרת כבר לא זמינים' : 'עוד לא שמרת פריטים'}</h2>
          <p>לחיצה על הלב בכרטיס של פריט שומרת אותו כאן, בכל מכשיר שתתחברו ממנו.</p>
          <Link href="/#items" className="btn-primary"><Icon name="search" />לחיפוש פריטים</Link>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Details: photo, name and phone, marketing consent (the password is changed through "שכחתי סיסמה")
// ---------------------------------------------------------------------------
export function AccountDetails() {
  const s = useStore();
  const u = s.user!;
  return (
    <>
      <div className="bk-head"><h1>עדכון פרטים</h1></div>
      <div className="acc-forms">
        <section className="acc-card" aria-label="תמונת פרופיל">
          <AvatarPicker />
        </section>
        <DetailsForm key={`${u.first}|${u.last}|${u.phone}`} />
        <MarketingForm />
      </div>
    </>
  );
}

function DetailsForm() {
  const s = useStore();
  const u = s.user!;
  const start = { first: u.first, last: u.last, phone: u.phone ? fmtPhone(u.phone) : '' };
  const [f, setF] = useState(start);
  const [err, setErr] = useState<{ field?: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = f.first !== start.first || f.last !== start.last || f.phone.replace(/\D/g, '') !== start.phone.replace(/\D/g, '');
  const set = (k: keyof typeof f) => (e: ChangeEvent<HTMLInputElement>) => { setF(v => ({ ...v, [k]: e.target.value })); setErr(null); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.first.trim()) return setErr({ field: 'first', text: 'כתבו שם פרטי' });
    if (!f.last.trim()) return setErr({ field: 'last', text: 'כתבו שם משפחה' });
    if (!/^05\d{8}$/.test(f.phone.replace(/\D/g, '').replace(/^972/, '0'))) return setErr({ field: 'phone', text: 'מספר נייד ישראלי, למשל 050-1234567' });
    setBusy(true);
    try { await saveDetails(f); await s.refreshUser(); s.toast('הפרטים עודכנו'); }
    catch (e2) { setErr({ text: msg(e2), field: (e2 as { field?: string }).field }); }
    finally { setBusy(false); }
  };
  const bad = (k: string) => (err?.field === k ? { 'aria-invalid': true, 'aria-describedby': 'dErr' } : {});
  return (
    <form className="acc-card publish-form" aria-labelledby="dInfo" noValidate onSubmit={submit}>
      <h2 id="dInfo">פרטים אישיים</h2>
      <div className="acc-row2">
        <div className="f"><label htmlFor="dFirst">שם פרטי</label><input id="dFirst" autoComplete="given-name" value={f.first} onChange={set('first')} {...bad('first')} /></div>
        <div className="f"><label htmlFor="dLast">שם משפחה</label><input id="dLast" autoComplete="family-name" value={f.last} onChange={set('last')} {...bad('last')} /></div>
      </div>
      <div className="f"><label htmlFor="dPhone">טלפון נייד</label>
        <input id="dPhone" type="tel" inputMode="tel" autoComplete="tel-national" dir="ltr" value={f.phone} onChange={set('phone')} {...bad('phone')} /></div>
      <p className="hint-sm">אחרים רואים רק את השם הפרטי. שם המשפחה והטלפון נמסרים לצד השני רק אחרי תשלום דמי התפעול.</p>
      <dl className="acc-details">
        <div><dt>שם משתמש</dt><dd dir="ltr">{u.username}</dd></div>
        <div><dt>מייל</dt><dd dir="ltr">{u.email}</dd></div>
      </dl>
      <p className="hint-sm">אי אפשר לשנות כאן שם משתמש או מייל. צריך לשנות? כתבו לנו דרך &quot;צור קשר&quot; בתחתית האתר.</p>
      <div role="alert" id="dErr">{err && <p className="form-alert"><Icon name="x" />{err.text}</p>}</div>
      <button className="btn-primary" type="submit" disabled={busy || !dirty} aria-busy={busy}>{busy ? 'שומרים…' : 'שמירת השינויים'}</button>
    </form>
  );
}

function MarketingForm() {
  const s = useStore();
  const uid = s.user!.id;
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { marketingConsent(uid).then(setOn, () => setOn(false)); }, [uid]);
  const flip = async (v: boolean) => {
    setBusy(true);
    try { await setMarketingConsent(uid, v); setOn(v); s.toast(v ? 'נשלח לך עדכונים ומבצעים במייל' : 'לא נשלח לך יותר מיילי שיווק'); }
    catch (e) { s.toast(msg(e)); }
    finally { setBusy(false); }
  };
  return (
    <section className="acc-card" aria-labelledby="dMk">
      <h2 id="dMk">עדכונים ומבצעים</h2>
      <label className="remember acc-check">
        <input type="checkbox" checked={!!on} disabled={on === null || busy} onChange={e => flip(e.target.checked)} />
        <span className="remember-box" aria-hidden="true">
          <svg viewBox="0 0 24 24" style={{ width: 14, height: 14 }}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <span>לקבל במייל עדכונים, טיפים ומבצעים מ-4Rent</span>
      </label>
      <p className="hint-sm">מיילים על הזמנות, הודעות ואבטחת החשבון נשלחים בכל מקרה.</p>
    </section>
  );
}
