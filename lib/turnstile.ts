// Cloudflare Turnstile (the "are you a person" check on sign-up and password reset): the server
// asks Cloudflare whether the token the browser got is real. With no TURNSTILE_SECRET_KEY the
// check is off (local development and until the keys are set), so the forms work as before.
import 'server-only';

export const turnstileOn = () => !!process.env.TURNSTILE_SECRET_KEY;

/** true = the token is valid, or the check is not switched on. */
export async function turnstileOk(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (typeof token !== 'string' || !token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    });
    const j = await r.json() as { success?: boolean };
    return !!j.success;
  } catch (e) {
    console.error('turnstile:', e);
    return false;
  }
}
