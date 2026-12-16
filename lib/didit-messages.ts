// What Didit's verification frame tells our page (window.postMessage), read into one of a few
// plain actions for DiditFrame. Only messages from Didit's own origin count; anything else on
// the page that posts messages is ignored. Docs: https://docs.didit.me/integration/web-sdks/incontext-iframe

export const DIDIT_ORIGIN = 'https://verify.didit.me';

export type DiditAction = 'ready' | 'completed' | 'camera' | 'closed' | null;

/** Didit's session link, asking for the embedded layout (it then reports its height and direction). */
export function embeddedUrl(url: string): string {
  try { const u = new URL(url); u.searchParams.set('sdk_presentation', 'embedded'); return u.toString(); }
  catch { return url; }
}

/** The envelope is { type: 'didit:<event>', data: {...}, timestamp }. */
export function readDiditMessage(origin: string, msg: unknown): DiditAction {
  if (origin !== DIDIT_ORIGIN || !msg || typeof msg !== 'object') return null;
  const { type, data } = msg as { type?: unknown; data?: { error?: unknown } };
  switch (type) {
    case 'didit:ready': case 'didit:started': return 'ready';
    case 'didit:completed': return 'completed';
    case 'didit:cancelled': case 'didit:close_request': return 'closed';
    case 'didit:error': return /camera/i.test(String(data?.error ?? '')) ? 'camera' : null;
    default: return null;
  }
}

/** The status Didit reports with "completed" ("Approved", "Declined", "In Review"...), or null.
 *  Only a hint for the screen: the decision that counts comes by webhook. */
export function completedStatus(origin: string, msg: unknown): string | null {
  if (origin !== DIDIT_ORIGIN || !msg || typeof msg !== 'object') return null;
  const { type, data } = msg as { type?: unknown; data?: { status?: unknown; data?: { status?: unknown } } };
  if (type !== 'didit:completed') return null;
  const s = data?.status ?? data?.data?.status;
  return typeof s === 'string' ? s : null;
}
