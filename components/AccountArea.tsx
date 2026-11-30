'use client';
// The personal area ("אזור אישי", /account/*): a side menu and one section per page.
// AccountShell loads my bookings and items once (MineCtx) for every section.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { changePassword, fmtPhone, marketingConsent, saveDetails, setMarketingConsent, PASS_RE } from '@/lib/account';
import { chatOpen, isOpen, rangeShort, whenShort, type BookingRow } from '@/lib/booking';
import { useStore } from '@/lib/store';
import { AvatarPicker, PasswordInput } from './AuthDialogs';
import { Avatar, BkList, MineCtx, coverOf, useMine, useMineCtx } from './BookingsPage';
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
  // phones: the menu is a row of tabs, keep the current one in view
  useEffect(() => {
    const a = document.querySelector<HTMLElement>('.acc-nav a[aria-current="page"]');
    const row = a?.closest('ul');
    if (a && row && row.scrollWidth > row.clientWidth) row.scrollTo({ left: a.offsetLeft - (row.clientWidth - a.offsetWidth) / 2, behavior: 'instant' as ScrollBehavior });
  }, [path, u]);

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
  const nav: { href: string; label: string; icon: string; badge?: number; count?: number }[] = [
    { href: '/account', label: 'סקירה כללית', icon: 'grid' },
    { href: '/account/bookings', label: 'ההזמנות שלי', icon: 'cal', badge: pending },
    { href: '/account/chats', label: 'צ\'אטים', icon: 'chat', badge: s.chatUnread },
    { href: '/account/items', label: 'המודעות שלי', icon: 'key', count: data.items?.length },
    { href: '/account/favorites', label: 'פריטים שאהבתי', icon: 'heart', count: s.favs.size },
    { href: '/account/details', label: 'עדכון פרטים', icon: 'user' },
  ];
  return (
    <MineCtx.Provider value={data}>
      <main id="main" className="wrap acc-page">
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
            <button type="button" className="acc-out" onClick={async () => { await s.logout(); s.toast('התנתקת מהחשבון'); router.push('/'); }}>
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
        <ul className="bk-list chat-list">
          {chats.map(r => <ChatRow key={r.id} r={r} />)}
        </ul>
      )}
    </>
  );
}

function ChatRow({ r }: { r: BookingRow }) {
  const photo = coverOf(r, 96);
  const preview = r.last_message ? `${r.last_message_mine ? 'אני: ' : ''}${r.last_message}` : 'הצ\'אט פתוח. אפשר לכתוב ולתאם את האיסוף.';
  const side = r.role === 'owner' ? 'שוכר ממך' : 'משכיר לך';
  return (
    <li className={`bk-row${r.unread ? ' unread' : ''}`}>
      <Link href={`/bookings/${r.id}`} className="bk-main" aria-label={`צ'אט עם ${r.other_first_name ?? ''} על ${r.item_title}${r.unread ? `, ${r.unread} הודעות חדשות` : ''}`}>
        <span className="chat-av">
          <Avatar name={r.other_first_name} path={r.other_avatar_path} size={52} />
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" loading="lazy" />
          )}
        </span>
        <span className="bk-txt">
          <span className="bk-top"><b>{r.other_first_name ?? '—'}</b><small>{whenShort(r.last_message_at ?? r.created_at)}</small></span>
          <span className="bk-item">{r.item_title} · {rangeShort(r.first_day, r.last_day)} · {side}</span>
          <span className="bk-bottom">
            <span className="bk-preview">{preview}</span>
            {r.unread > 0 && <span className="pill-count" aria-hidden="true">{r.unread}</span>}
          </span>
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
// Details: photo, name and phone, password, marketing consent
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
        <PasswordForm />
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
      <p className="hint-sm">אחרים רואים רק את השם הפרטי. שם המשפחה והטלפון נמסרים לצד השני רק אחרי תשלום דמי השירות.</p>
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

function PasswordForm() {
  const s = useStore();
  const [cur, setCur] = useState(''), [next, setNext] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cur) return setErr('כתבו את הסיסמה הנוכחית');
    if (!PASS_RE.test(next)) return setErr('הסיסמה החדשה צריכה לפחות 8 תווים, עם אות אחת וספרה אחת');
    setBusy(true);
    try { await changePassword(cur, next); setCur(''); setNext(''); setErr(''); s.toast('הסיסמה עודכנה. שלחנו על כך מייל.'); }
    catch (e2) { setErr(msg(e2)); }
    finally { setBusy(false); }
  };
  return (
    <form className="acc-card publish-form" aria-labelledby="dPass" noValidate onSubmit={submit}>
      <h2 id="dPass">שינוי סיסמה</h2>
      {/* lets password managers attach the new password to the right account */}
      <input type="text" name="username" autoComplete="username" value={s.user!.username} readOnly hidden />
      <div className="f"><label htmlFor="pCur">סיסמה נוכחית</label>
        <PasswordInput id="pCur" value={cur} onChange={v => { setCur(v); setErr(''); }} autoComplete="current-password" invalid={!!err && !cur} /></div>
      <div className="f"><label htmlFor="pNew">סיסמה חדשה</label>
        <PasswordInput id="pNew" value={next} onChange={v => { setNext(v); setErr(''); }} autoComplete="new-password" describedBy="pHint" /></div>
      <p className="hint-sm" id="pHint">לפחות 8 תווים, עם אות אחת וספרה אחת. שכחת את הסיסמה הנוכחית? <button type="button" className="link-btn" onClick={() => s.open('auth', 'reset')}>איפוס בקוד למייל</button></p>
      <div role="alert">{err && <p className="form-alert"><Icon name="x" />{err}</p>}</div>
      <button className="btn-primary" type="submit" disabled={busy || !cur || !next} aria-busy={busy}>{busy ? 'מעדכנים…' : 'עדכון סיסמה'}</button>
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
