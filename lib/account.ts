// Real accounts (Supabase Auth): email + password users with a username.
// Sign-up verifies the email with a 6-digit code. Sign-in and password reset go
// through our server routes, because only the server may turn a username into
// an email address (email_for_username, service role).
import { SAMPLE_USER, sampleMe } from './sample';
import { avatarUrl, setRemember, supabase } from './items';

export type Account = {
  id: string; username: string; first: string; last: string; phone: string; email: string;
  admin: boolean; avatar?: string; avatarPath?: string;
  /** signed up with Google and has not yet given a phone / accepted the terms */
  needsSetup?: boolean;
};

export const USER_RE = /^[a-z0-9_.]{3,20}$/;
export const PASS_RE = /^(?=.*[A-Za-zא-ת])(?=.*\d).{8,}$/;
export const CODE_RE = /^\d{6,10}$/;            // Supabase sends 6 digits by default
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TERMS_VERSION = '2026-11';         // bump when the terms change

export const norm = (s: string) => s.trim().toLowerCase();
export const digits = (s: string) => s.replace(/\D/g, '');
/** 9725XXXXXXXX or 05XXXXXXXX -> 05X-XXXXXXX */
export const fmtPhone = (p: string) => {
  const d = digits(p).replace(/^972/, '0');
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3)}` : d;
};

const sb = () => {
  const c = supabase();
  if (!c) throw new Error('החשבונות לא זמינים כרגע. נסו שוב מאוחר יותר.');
  return c;
};

// Profile photos live in the public avatars bucket at "<uid>/<time>.jpg";
// profiles.avatar_path points at the current one, so everyone sees the same photo.
// Before 2026-11-29 photos were kept in the browser only: those are moved up once.
const oldLocalKey = (id: string) => `4rent:avatar:${id}`;

async function bearer() {
  const { data: { session } } = await sb().auth.getSession();
  return session ? { authorization: `Bearer ${session.access_token}` } : null;
}
/** Tell the server the cached pages show stale owner details (photo, name). */
async function refreshPages() {
  const h = await bearer();
  if (h) fetch('/api/refresh', { method: 'POST', headers: h }).catch(() => {});
}

/** Uploads a ready 256×256 JPEG and makes it the profile photo. Returns its path and public URL. */
export async function setProfilePhoto(uid: string, photo: Blob, oldPath?: string | null): Promise<{ path: string; url: string }> {
  const c = sb();
  const path = `${uid}/${Date.now()}.jpg`;
  const up = await c.storage.from('avatars').upload(path, photo, { contentType: 'image/jpeg', upsert: false });
  if (up.error) throw new Error('ההעלאה נכשלה. נסו שוב.');
  const { error } = await c.from('profiles').update({ avatar_path: path }).eq('id', uid);
  if (error) { await c.storage.from('avatars').remove([path]); throw new Error('לא הצלחנו לשמור את התמונה. נסו שוב.'); }
  if (oldPath) c.storage.from('avatars').remove([oldPath]).then(() => {}, () => {});
  refreshPages();
  return { path, url: avatarUrl(path) };
}

export async function removeProfilePhoto(uid: string, oldPath?: string | null) {
  const c = sb();
  const { error } = await c.from('profiles').update({ avatar_path: null }).eq('id', uid);
  if (error) throw new Error('לא הצלחנו להסיר את התמונה. נסו שוב.');
  if (oldPath) c.storage.from('avatars').remove([oldPath]).then(() => {}, () => {});
  refreshPages();
}

async function moveOldLocalPhoto(uid: string): Promise<string | null> {
  let data: string | null = null;
  try { data = localStorage.getItem(oldLocalKey(uid)); } catch { return null; }
  if (!data) return null;
  try {
    const blob = await (await fetch(data)).blob();
    const path = `${uid}/${Date.now()}.jpg`;
    const c = sb();
    if ((await c.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' })).error) return null;
    if ((await c.from('profiles').update({ avatar_path: path }).eq('id', uid)).error) return null;
    localStorage.removeItem(oldLocalKey(uid));
    refreshPages();
    return path;
  } catch { return null; }
}

/** The signed-in user's own details, or null. */
export async function loadAccount(): Promise<Account | null> {
  const sm = sampleMe();
  if (sm) return sm === 'google' ? { ...SAMPLE_USER, phone: '', needsSetup: true } : SAMPLE_USER;
  const c = supabase();
  if (!c) return null;
  const { data: { session } } = await c.auth.getSession();
  const uid = session?.user.id;
  if (!uid) return null;
  const [{ data: p }, { data: pp }] = await Promise.all([
    c.from('profiles').select('first_name, is_admin, avatar_path').eq('id', uid).maybeSingle(),
    c.from('profile_private').select('username, last_name, phone, email, terms_version').eq('user_id', uid).maybeSingle(),
  ]);
  if (!pp) return null;
  const avatarPath = p?.avatar_path ?? await moveOldLocalPhoto(uid);
  // show the sign-up phone in Supabase's own user list too (server side, once)
  // Google accounts arrive with a name and a verified email only: they finish sign-up in
  // CompleteProfileDialog (phone, terms). Until then the name comes from Google.
  const needsSetup = !pp.terms_version || !pp.phone;
  const g = googleName(session.user.user_metadata);
  if (pp.phone && !session.user.phone) fetch('/api/auth/sync-phone', { method: 'POST', headers: { authorization: `Bearer ${session.access_token}` } }).catch(() => {});
  return {
    id: uid, username: pp.username, first: p?.first_name || (needsSetup ? g.first : ''), last: pp.last_name || (needsSetup ? g.last : ''),
    phone: pp.phone ?? '', email: pp.email ?? session.user.email ?? '', admin: !!p?.is_admin,
    avatar: avatarPath ? avatarUrl(avatarPath) : undefined, avatarPath: avatarPath ?? undefined,
    needsSetup,
  };
}

/** First and last name from Google's profile (given/family name when present, else the full name split). */
function googleName(meta: Record<string, unknown> | undefined) {
  const m = meta ?? {};
  const str = (k: string) => (typeof m[k] === 'string' ? (m[k] as string).trim() : '');
  const given = str('given_name') || str('first_name'), family = str('family_name') || str('last_name');
  if (given) return { first: given.slice(0, 40), last: family.slice(0, 40) };
  const [first = '', ...rest] = (str('full_name') || str('name')).split(/\s+/);
  return { first: first.slice(0, 40), last: rest.join(' ').slice(0, 40) };
}

// ---------------------------------------------------------------------------
// Google: sign up / sign in with a Google account (Supabase OAuth, PKCE).
// Google sends the person back to /auth/callback, which finishes the sign-in
// and returns them to the page they were on.
// ---------------------------------------------------------------------------
export const AUTH_NEXT = '4rent:authNext';

/** True when Google sign-in is switched on in Supabase (Auth → Providers → Google). */
async function googleEnabled() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    const j = await r.json() as { external?: Record<string, boolean> };
    return !!j.external?.google;
  } catch { return true; }   // can't tell: let Supabase answer
}

export async function signInWithGoogle(keep = true) {
  if (!await googleEnabled()) throw new Error('ההרשמה עם Google עוד לא הופעלה. בינתיים אפשר להירשם עם מייל.');
  setRemember(keep);
  try { sessionStorage.setItem(AUTH_NEXT, location.pathname + location.search); } catch { /* private mode */ }
  const { error } = await sb().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}/auth/callback`, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw new Error('לא הצלחנו להתחבר עם Google. נסו שוב.');
}

/** On /auth/callback: trade the code Google sent back for a session. */
export async function finishGoogle(code: string) {
  const { error } = await sb().auth.exchangeCodeForSession(code);
  if (error) throw new Error('ההתחברות עם Google לא הושלמה. נסו שוב.');
}

/** Google sign-up, last step: name, phone, terms and marketing consent. */
export async function completeProfile(d: { first: string; last: string; phone: string; marketing: boolean }) {
  await postAuthed('/api/account/complete', { first: d.first.trim(), last: d.last.trim(), phone: digits(d.phone), terms_version: TERMS_VERSION, marketing: d.marketing });
  const h = await bearer();
  if (h) fetch('/api/auth/welcome', { method: 'POST', headers: h }).catch(() => {});
}

export async function usernameFree(username: string): Promise<boolean | null> {
  const c = supabase();
  if (!c) return null;
  const { data, error } = await c.rpc('username_available', { p_username: username });
  return error ? null : !!data;
}

async function post(path: string, body: object) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, ...j } as { ok: boolean; error?: string; access_token?: string; refresh_token?: string };
}

const adoptSession = async (r: { access_token?: string; refresh_token?: string }) => {
  if (!r.access_token || !r.refresh_token) throw new Error('משהו השתבש. נסו שוב.');
  const { error } = await sb().auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
  if (error) throw new Error('משהו השתבש. נסו שוב.');
};

/** keep = "השאר אותי מחובר" (stay signed in after the browser closes). */
export async function signIn(username: string, password: string, keep = true) {
  const r = await post('/api/auth/sign-in', { username: norm(username), password });
  setRemember(keep);
  if (!r.ok) throw new Error(r.error || 'שם המשתמש או הסיסמה לא נכונים');
  await adoptSession(r);
}

type SignUpData = { first: string; last: string; username: string; email: string; phone: string; password: string; marketing: boolean };

/** Creates the account and sends the email code. */
export async function signUp(d: SignUpData) {
  const { data, error } = await sb().auth.signUp({
    email: d.email.trim(), password: d.password,
    options: { data: { first_name: d.first.trim(), last_name: d.last.trim(), username: norm(d.username), display_name: norm(d.username), phone: digits(d.phone), terms_version: TERMS_VERSION, marketing: d.marketing } },
  });
  if (error) {
    if (/database error/i.test(error.message)) throw new Error('שם המשתמש תפוס. נסו שם אחר.');
    if (/rate limit|security purposes/i.test(error.message)) throw new Error('נשלחו יותר מדי קודים. נסו שוב בעוד כמה דקות.');
    if (/password/i.test(error.message)) throw new Error('הסיסמה לא עומדת בדרישות: לפחות 8 תווים, עם אות וספרה.');
    throw new Error('לא הצלחנו לפתוח את החשבון. נסו שוב.');
  }
  // Supabase hides whether an email is taken: a known email comes back with no identities
  if (data.user && data.user.identities?.length === 0) throw new Error('כתובת המייל כבר רשומה. אפשר להיכנס, או לאפס סיסמה.');
}

export async function confirmEmail(email: string, code: string) {
  const { data, error } = await sb().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
  if (error) throw new Error(/expired/i.test(error.message) ? 'פג תוקף הקוד. שלחו קוד חדש.' : 'הקוד לא נכון');
  // welcome email (once per account; the server checks the account is new)
  const token = data.session?.access_token;
  if (token) fetch('/api/auth/welcome', { method: 'POST', headers: { authorization: `Bearer ${token}` } }).catch(() => {});
}

export async function resendCode(email: string) {
  const { error } = await sb().auth.resend({ type: 'signup', email: email.trim() });
  if (error) throw new Error('אפשר לשלוח קוד חדש רק אחרי דקה. נסו שוב עוד מעט.');
}

/** Sends a reset code to the account's email (same answer whether or not the username exists). */
export async function requestReset(username: string) {
  await post('/api/auth/reset', { username: norm(username) });
}

export async function finishReset(username: string, code: string, password: string) {
  const r = await post('/api/auth/reset/confirm', { username: norm(username), code: code.trim(), password });
  if (!r.ok) throw new Error(r.error || 'הקוד לא נכון או שפג תוקפו');
  await adoptSession(r);
}

// ---------------------------------------------------------------------------
// Personal area: details, marketing consent
// ---------------------------------------------------------------------------
async function postAuthed(path: string, body: object) {
  const h = await bearer();
  if (!h) throw new Error('צריך להתחבר מחדש');
  const r = await fetch(path, { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})) as { error?: string; field?: string };
  // field: which form field the error is about
  if (!r.ok) throw Object.assign(new Error(j.error || 'משהו השתבש. נסו שוב.'), { field: j.field });
}

/** Name and mobile phone (the phone is what the other side gets after payment). */
export const saveDetails = (d: { first: string; last: string; phone: string }) =>
  postAuthed('/api/account/details', { first: d.first.trim(), last: d.last.trim(), phone: digits(d.phone) });

/** Username change, step 1: email a code to the account's email. */
export const requestUsernameChange = (username: string) => postAuthed('/api/account/username', { username: norm(username) });
/** Step 2: the emailed code makes the new username the account's. */
export const confirmUsernameChange = (username: string, code: string) =>
  postAuthed('/api/account/username/confirm', { username: norm(username), code: code.trim() });

export async function marketingConsent(uid: string): Promise<boolean> {
  const { data } = await sb().from('profile_private').select('marketing_opt_in_at').eq('user_id', uid).maybeSingle();
  return !!data?.marketing_opt_in_at;
}
export async function setMarketingConsent(uid: string, on: boolean) {
  const { error } = await sb().from('profile_private').update({ marketing_opt_in_at: on ? new Date().toISOString() : null }).eq('user_id', uid);
  if (error) throw new Error('לא הצלחנו לשמור. נסו שוב.');
}

export async function signOut() {
  await supabase()?.auth.signOut();
}
