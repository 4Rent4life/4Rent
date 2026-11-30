// Welcome email, once per account, right after the email code is confirmed.
// The sign-up form calls this with the new session; it only sends for an
// account created in the last day, and the dedupe key keeps it to one email.
import { layout, mailUser } from '@/lib/mail';
import { admin, esc } from '@/lib/server';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const a = admin();
  if (!a || !token) return Response.json({ ok: false }, { status: 400 });
  const { data: { user } } = await a.auth.getUser(token);
  if (!user?.email_confirmed_at || Date.now() - Date.parse(user.created_at) > 864e5) return Response.json({ ok: false });
  const base = new URL(req.url).origin;
  const step = (n: number, title: string, text: string) =>
    `<tr><td style="vertical-align:top;padding:6px 0 6px 12px"><span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:50%;background:#C2501A;color:#fff;font-weight:bold">${n}</span></td>
     <td style="padding:6px 0"><b>${title}</b><br><span style="color:#6B5A4E">${text}</span></td></tr>`;
  const sent = await mailUser(user.id, 'account', `welcome:${user.id}`, first => {
    const subject = 'ברוכים הבאים ל-4Rent';
    const html = layout(first ? `ברוך/ה הבא/ה, ${first}!` : 'ברוכים הבאים ל-4Rent!', `
      <p>${first ? `שלום ${esc(first)},` : 'שלום,'}</p>
      <p>החשבון שלך ב-4Rent מוכן. כאן שוכרים מאנשים באזור שלכם דברים שצריך לפעם-פעמיים, ומרוויחים מדברים שעומדים בבית.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0">
        ${step(1, 'מחפשים', 'לפי מה שצריך, איפה ומתי.')}
        ${step(2, 'שולחים בקשה', 'בעל הפריט מאשר שהוא פנוי. עד אז לא משלמים כלום.')}
        ${step(3, 'מתאמים בצ\'אט ואוספים', 'את רוב המחיר משלמים ישירות לבעל הפריט באיסוף.')}
      </table>
      <p>יש לך משהו שעומד בבית? <a href="${base}">פרסמו אותו</a> בכמה דקות, והוא יתחיל להרוויח.</p>`,
      { label: 'למציאת פריטים', href: `${base}/#items` },
      'קיבלת את המייל כי נרשמת ל-4Rent. מיילי שיווק נשלחים רק למי שאישר זאת בהרשמה.');
    return { subject, html, text: `ברוכים הבאים ל-4Rent! החשבון שלך מוכן: ${base}` };
  }, { mandatory: true });
  return Response.json({ ok: sent });
}
