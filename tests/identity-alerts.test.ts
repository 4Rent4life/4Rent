// The staff email for a duplicate ID number: the reason in words, only the last 4 digits,
// and a button to the user's admin card.
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/server', () => ({ admin: () => null, esc: (s: string) => s.replace(/</g, '&lt;') }));
vi.mock('@/lib/mail', () => ({ mailStaff: vi.fn(), siteUrl: () => 'https://www.4rentnow.co.il' }));
const { duplicateIdMail } = await import('@/lib/identity-alerts');

const q = { user_id: 'u-new', document_number: '123456789', first_name: 'דנה', last_name: 'לוי', existing_user_id: 'u-old', didit_session_id: 's1', created_at: '2026-12-16T08:00:00Z' };

describe('duplicateIdMail', () => {
  it('names both users, gives the reason and only the last 4 digits', () => {
    const m = duplicateIdMail(q, { id: 'u-new', first_name: 'דנה', last_name: 'לוי', username: 'dana' },
      { id: 'u-old', first_name: 'עמרי', last_name: 'ל', username: 'omri' }, 'https://www.4rentnow.co.il');
    expect(m.subject).toBe('ת״ז כפולה מחכה לאישור - דנה לוי');
    expect(m.text).toContain('מסתיים ב-6789');
    expect(m.text).toContain('עמרי ל (omri)');
    expect(m.text).not.toContain('123456789');
    expect(m.html).not.toContain('123456789');
    expect(m.cta.href).toBe('https://www.4rentnow.co.il/admin/users?id=u-new');
  });
  it('falls back to the name Didit read, and to "another user"', () => {
    const m = duplicateIdMail({ ...q, existing_user_id: null }, null, null, 'https://x');
    expect(m.subject).toContain('דנה לוי');
    expect(m.text).toContain('כבר רשום אצל משתמש אחר');
  });
});
