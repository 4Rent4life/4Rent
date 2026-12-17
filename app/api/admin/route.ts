// One endpoint for the admin area: POST { op, ...args }. requireAdmin() checks the
// session and profiles.is_admin on every call; lib/admin-server.ts does the work
// and writes admin_log.
import * as S from '@/lib/admin-server';
import type { ItemAction, Range, ReportAction, UserAction } from '@/lib/admin-types';
import { originOf } from '@/lib/booking-server';

type Body = Record<string, unknown> & { op?: string };
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})) as Body;
  try {
    const { a, uid, name } = await S.requireAdmin(req);
    switch (b.op) {
      case 'overview': return ok(await S.overview(a, ([7, 30, 90, 0].includes(num(b.range)) ? num(b.range) : 30) as Range));
      case 'search': return ok(await S.search(a, str(b.q)));
      case 'users': return ok(await S.users(a));
      case 'user': return ok(await S.userDetail(a, uid, str(b.id)));
      case 'userAction': await S.userAction(a, uid, str(b.id), str(b.action) as UserAction); return ok({ done: true });
      case 'handle': await S.markHandled(a, uid, Array.isArray(b.keys) ? (b.keys as unknown[]).map(String) : [], str(b.note)); return ok({ done: true });
      case 'userCity': await S.setUserCity(a, uid, str(b.id), str(b.city)); return ok({ done: true });
      case 'message': await S.messageUser(a, uid, str(b.id), str(b.subject), str(b.body)); return ok({ done: true });
      case 'items': return ok(await S.items(a));
      case 'itemAction': await S.itemAction(a, uid, num(b.id), str(b.action) as ItemAction); return ok({ done: true });
      case 'bookings': return ok(await S.bookings(a));
      case 'booking': return ok(await S.bookingDetail(a, num(b.id)));
      case 'bookingChat': return ok(await S.bookingChat(a, uid, num(b.id)));
      case 'bookingCancel': await S.bookingCancel(a, uid, num(b.id), str(b.side) === 'owner' ? 'owner' : 'renter', originOf(req)); return ok({ done: true });
      case 'refundDone': await S.refundDone(a, uid, num(b.id)); return ok({ done: true });
      case 'emails': return ok(await S.emails(a, num(b.days) || 30));
      case 'reports': return ok(await S.reports(a));
      case 'reportAction': await S.reportAction(a, uid, num(b.id), str(b.action) as ReportAction); return ok({ done: true });
      case 'notes': return ok(await S.notes(a, str(b.type), str(b.id)));
      case 'addNote': await S.addNote(a, uid, str(b.type), str(b.id), str(b.body)); return ok(await S.notes(a, str(b.type), str(b.id)));
      case 'log': return ok(await S.adminLog(a));
      case 'export': return ok(await S.financeExport(a, uid, name, str(b.from), str(b.to)));
      default: return Response.json({ error: 'פעולה לא מוכרת' }, { status: 400 });
    }
  } catch (e) {
    if (e instanceof S.AdminError) return Response.json({ error: e.message }, { status: e.status });
    console.error('admin', b.op, e);
    return Response.json({ error: 'משהו השתבש בשרת. נסו שוב.' }, { status: 500 });
  }
}
const ok = (data: unknown) => Response.json({ data });
