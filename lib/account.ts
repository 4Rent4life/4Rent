// Real accounts (Supabase Auth): email + password users with a username.
// Sign-up verifies the email with a 6-digit code. Sign-in and password reset go
// through our server routes, because only the server may turn a username into
// an email address (email_for_username, service role).
import { supabase } from './items';

export type Account = {
  id: string; username: string; first: string; last: string; phone: string; email: string;
  admin: boolean; avatar?: string;
};

export const USER_RE = /^[a-z0-9_.]{3,20}$/;
export const PASS_RE = /^(?=.*[A-Za-zא-ת])(?=.*\d).{8,}$/;
export const CODE_RE = /^\d{6,10}$/;            // Supabase sends 6 digits by default
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const TERMS_VERSION = '2026-11';         // bump when the terms change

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

const avatarKey = (id: string) => `4rent:avatar:${id}`;
export const savedAvatar = (id: string) => { try { return localStorage.getItem(avatarKey(id)) ?? undefined; } catch { return undefined; } };
export const saveAvatar = (id: string, dataUrl: string | undefined) => {
  try { if (dataUrl) localStorage.setItem(avatarKey(id), dataUrl); else localStorage.removeItem(avatarKey(id)); } catch { /* private mode */ }
};

/** The signed-in user's own details, or null. */
export async function loadAccount(): Promise<Account | null> {
  const c = supabase();
  if (!c) return null;
  const { data: { session } } = await c.auth.getSession();
  const uid = session?.user.id;
  if (!uid) return null;
  const [{ data: p }, { data: pp }] = await Promise.all([
    c.from('profiles').select('first_name, is_admin').eq('id', uid).maybeSingle(),
    c.from('profile_private').select('username, last_name, phone, email').eq('user_id', uid).maybeSingle(),
  ]);
  if (!pp) return null;
  return {
    id: uid, username: pp.username, first: p?.first_name ?? '', last: pp.last_name ?? '',
    phone: pp.phone ?? '', email: pp.email ?? session.user.email ?? '', admin: !!p?.is_admin, avatar: savedAvatar(uid),
  };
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

export async function signIn(username: string, password: string) {
  const r = await post('/api/auth/sign-in', { username: norm(username), password });
  if (!r.ok) throw new Error(r.error || 'שם המשתמש או הסיסמה לא נכונים');
  await adoptSession(r);
}

export type SignUpData = { first: string; last: string; username: string; email: string; phone: string; password: string; marketing: boolean };

/** Creates the account and sends the email code. */
export async function signUp(d: SignUpData) {
  const { data, error } = await sb().auth.signUp({
    email: d.email.trim(), password: d.password,
    options: { data: { first_name: d.first.trim(), last_name: d.last.trim(), username: norm(d.username), phone: digits(d.phone), terms_version: TERMS_VERSION, marketing: d.marketing } },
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
  const { error } = await sb().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
  if (error) throw new Error(/expired/i.test(error.message) ? 'פג תוקף הקוד. שלחו קוד חדש.' : 'הקוד לא נכון');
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

export async function signOut() {
  await supabase()?.auth.signOut();
}
