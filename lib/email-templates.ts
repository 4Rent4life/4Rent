// Every email the site sends, as pure functions (data in → subject, html, text out).
// The real senders (lib/booking-server.ts and the API routes) and the email test
// route (/api/dev/email-test) use the same functions, so a test checks the real thing.
import 'server-only';
import { rangeLong } from './booking';
import { contactEmail, facts, layout } from './mail';
import { esc } from './server';

export type Mail = { subject: string; html: string; text: string };

/** What a booking email needs (see info() in lib/booking-server.ts). */
export type BookingData = {
  id: number; first: string; last: string; item_title: string; owner_name: string; renter_name: string;
  price_agorot: number; deposit_agorot: number; pay_owner_agorot: number; request_message: string; item_id?: number;
};
export type ItemData = {
  id: number; title: string; category: string; price: string; city: string; description: string | null;
  cover: string | null; photos: number; videos: number;
  publisher: { name: string; username: string; email: string; phone: string };
};

const hello = (n: string) => (n ? `שלום ${esc(n)},` : 'שלום,');
const bookingLink = (base: string, id: number) => `${base}/bookings/${id}`;

// ---------------------------------------------------------------- bookings
export function newRequest(b: BookingData, first: string, base: string): Mail {
  const subject = `בקשה חדשה: ${b.item_title}`;
  const body = `<p>${hello(first)}</p><p><b>${esc(b.renter_name)}</b> רוצה לשכור ממך את <b>${esc(b.item_title)}</b>. הפריט פנוי בתאריכים האלה?</p>
    ${facts([['תאריכים', rangeLong(b.first, b.last)]])}
    ${b.request_message ? `<p style="margin:12px 0 0;padding:12px 14px;background:#F4F1EC;border-radius:12px">״${esc(b.request_message)}״</p>` : ''}
    <p>יש 24 שעות לאשר או לדחות את הבקשה. עד האישור לא מתבצע שום תשלום.</p>`;
  return { subject, html: layout(subject, body, { label: 'לאישור או דחייה', href: bookingLink(base, b.id) }),
    text: `${b.renter_name} רוצה לשכור את ${b.item_title} (${rangeLong(b.first, b.last)}). לאישור או דחייה: ${bookingLink(base, b.id)}` };
}

export function approved(b: BookingData, first: string, base: string): Mail {
  const owner = b.owner_name || 'בעל הפריט', dates = rangeLong(b.first, b.last);
  const subject = `הבקשה אושרה: ${b.item_title} פנוי בתאריכים שביקשת`;
  const body = `<p>${hello(first)}</p><p>חדשות טובות! הבקשה לשכור את <b>${esc(b.item_title)}</b> ב${esc(dates)} <b>אושרה</b>, והפריט פנוי.</p>
    <p>הצ'אט עם ${esc(owner)} פתוח עכשיו באתר, ושם אפשר לתאם את האיסוף.</p>`;
  return { subject, html: layout(subject, body, { label: `לצ'אט עם ${owner}`, href: bookingLink(base, b.id) }),
    text: `הבקשה לשכור את ${b.item_title} ב${dates} אושרה. לצ'אט עם ${owner}: ${bookingLink(base, b.id)}` };
}

/** Operating fees paid → the renter: contact details are on the booking page now. */
export function paidToRenter(b: BookingData, first: string, base: string): Mail {
  const owner = b.owner_name || 'בעל הפריט', dates = rangeLong(b.first, b.last);
  const subject = `התשלום התקבל: ${b.item_title}`;
  const body = `<p>${hello(first)}</p><p>דמי השריון על <b>${esc(b.item_title)}</b> ל${esc(dates)} שולמו. ההשכרה <b>אושרה סופית</b>.</p>
    <p>הטלפון של ${esc(owner)} וכתובת האיסוף מחכים בעמוד ההזמנה.</p>
    <p><b>מה עכשיו?</b> מתאמים עם ${esc(owner)} בצ'אט שעה ומקום לאיסוף. ביום האיסוף תיפתח באתר האופציה לתעד את הפריט בתמונות וסרטונים, ותוכלו למלא צ'ק ליסט קצר תוך כדי שאנחנו מנחים אתכם בכל שלב.</p>`;
  return { subject, html: layout(subject, body, { label: 'לפרטי האיסוף', href: bookingLink(base, b.id) }),
    text: `דמי השריון על ${b.item_title} (${dates}) שולמו. פרטי האיסוף: ${bookingLink(base, b.id)}` };
}

/** Operating fees paid → the owner: the booking is final. */
export function paidToOwner(b: BookingData, first: string, base: string): Mail {
  const renter = b.renter_name || 'השוכר', dates = rangeLong(b.first, b.last);
  const subject = `הפריט שוריין: ${b.item_title}, ${dates}`;
  const heading = `הפריט שוריין: ${b.item_title}\n${dates}`;   // inside the email the dates sit on their own line
  const body = `<p>${hello(first)}</p><p>דמי השריון שולמו על ידי ${esc(renter)}, ולכן ההשכרה של <b>${esc(b.item_title)}</b> ל${esc(dates)} <b>אושרה סופית</b>.</p>
    <p>פרטי הקשר של ${esc(renter)} מחכים בעמוד ההזמנה.</p>
    <p><b>מה עכשיו?</b> מתאמים עם ${esc(renter)} בצ'אט שעה ומקום לאיסוף. ביום האיסוף תיפתח באתר האופציה לתעד את הפריט בתמונות וסרטונים, ותוכלו למלא צ'ק ליסט קצר תוך כדי שאנחנו מנחים אתכם בכל שלב.</p>`;
  return { subject, html: layout(heading, body, { label: 'לעמוד ההזמנה', href: bookingLink(base, b.id) }),
    text: `דמי השריון על ${b.item_title} (${dates}) שולמו על ידי ${renter}. ${bookingLink(base, b.id)}` };
}

export function declined(b: BookingData, first: string, base: string): Mail {
  const dates = rangeLong(b.first, b.last);
  const subject = `${b.item_title} לא פנוי בתאריכים שביקשת`;
  const body = `<p>${hello(first)}</p><p>לצערנו, <b>${esc(b.item_title)}</b> לא פנוי ב${esc(dates)}, ולכן הבקשה <b>לא אושרה</b>. לא חויבת בכלום.</p><p>יש באתר עוד פריטים דומים, אולי אחד מהם פנוי.</p>`;
  return { subject, html: layout(subject, body, { label: 'לחיפוש פריט אחר', href: `${base}/#items` }), text: `${b.item_title} לא פנוי ב${dates}. לא חויבת.` };
}

/** The owner approved another request for the same dates, so this waiting one could not be approved. */
export function bookedMeanwhile(b: BookingData, first: string, base: string): Mail {
  const dates = rangeLong(b.first, b.last);
  const subject = `${b.item_title} כבר שוריין על ידי שוכר אחר`;
  const body = `<p>${hello(first)}</p><p>הבקשה שלך ל<b>${esc(b.item_title)}</b> ב${esc(dates)} <b>לא אושרה</b>, כי בינתיים אושרה בקשה אחרת לאותם תאריכים.</p><p>לא חויבת בכלום. אפשר לבקש תאריכים אחרים, או לחפש פריט דומה.</p>`;
  return { subject, html: layout(subject, body, { label: 'לבחירת תאריכים אחרים', href: b.item_id ? `${base}/item/${b.item_id}` : `${base}/#items` }),
    text: `הבקשה שלך ל${b.item_title} ב${dates} לא אושרה: הפריט הוזמן בינתיים. לא חויבת בכלום.` };
}

export function cancelledByRenter(b: BookingData, first: string, base: string): Mail {
  const renter = b.renter_name || 'השוכר', dates = rangeLong(b.first, b.last);
  const subject = `ההזמנה של ${b.item_title} בוטלה`;
  const body = `<p>${hello(first)}</p><p>ההזמנה של <b>${esc(b.item_title)}</b> ל${esc(dates)} בוטלה על ידי ${esc(renter)}. התאריכים פנויים שוב להזמנות אחרות.</p>`;
  return { subject, html: layout(subject, body, { label: 'להשכרות שלי', href: `${base}/bookings` }), text: `ההזמנה של ${b.item_title} (${dates}) בוטלה על ידי ${renter}.` };
}

export function cancelledByOwner(b: BookingData, first: string, base: string): Mail {
  const owner = b.owner_name || 'בעל הפריט', dates = rangeLong(b.first, b.last);
  const subject = `ההזמנה של ${b.item_title} בוטלה`;
  const body = `<p>${hello(first)}</p><p>מצטערים, ההזמנה של <b>${esc(b.item_title)}</b> ל${esc(dates)} בוטלה על ידי ${esc(owner)}. אם שילמת דמי שריון, הם יוחזרו במלואם.</p>`;
  return { subject, html: layout(subject, body, { label: 'לחיפוש פריט אחר', href: `${base}/#items` }), text: `ההזמנה של ${b.item_title} בוטלה על ידי ${owner}.` };
}

export function newMessage(b: BookingData, first: string, base: string, from: string, text: string): Mail {
  const subject = `הודעה חדשה מ${from} על ${b.item_title}`;
  const body = `<p>${hello(first)}</p><p>הודעה חדשה מ<b>${esc(from)}</b>:</p>
    <p style="margin:8px 0;padding:12px 14px;background:#E7F6EC;border-radius:12px">${esc(text.slice(0, 400))}${text.length > 400 ? '…' : ''}</p>`;
  return { subject, html: layout(subject, body, { label: 'לתשובה בצ\'אט', href: bookingLink(base, b.id) }), text: `${from}: ${text.slice(0, 400)}\n${bookingLink(base, b.id)}` };
}

export function reminder(b: BookingData, first: string, base: string, hoursLeft: number): Mail {
  const subject = `תזכורת: ${b.renter_name || 'שוכר'} מחכה לתשובה על ${b.item_title}`;
  const body = `<p>${hello(first)}</p><p>הבקשה ל${esc(rangeLong(b.first, b.last))} עדיין מחכה לך. נשארו כ-${hoursLeft} שעות לפני שהיא פגה.</p>`;
  return { subject, html: layout(subject, body, { label: 'לאישור או דחייה', href: bookingLink(base, b.id) }), text: `${b.item_title}: הבקשה מחכה לתשובה. ${bookingLink(base, b.id)}` };
}

/** A finished rental that this side has not rated yet (a day and three days after the return). */
export function rateReminder(b: BookingData, first: string, base: string, renter: boolean): Mail {
  const other = (renter ? b.owner_name : b.renter_name) || (renter ? 'בעל הפריט' : 'השוכר');
  const subject = `איך היה עם ${other}? הדירוג שלך חשוב`;
  const body = `<p>${hello(first)}</p><p>ההשכרה של <b>${esc(b.item_title)}</b> הסתיימה, ועוד לא דירגת את ${esc(other)}.</p>
    <p><b>הדירוג הוא מה שבונה אמון ב-4Rent.</b> בזכותו ${renter ? 'שוכרים' : 'משכירים'} הבאים יודעים על מי אפשר לסמוך, ו${esc(other)} מקבל/ת את ההכרה שמגיעה לו/ה. מספיק לבחור כוכבים: זה לוקח 10 שניות.</p>`;
  return { subject, html: layout(subject, body, { label: `לדרג את ${other}`, href: bookingLink(base, b.id) }),
    text: `ההשכרה של ${b.item_title} הסתיימה. לדרג את ${other}: ${bookingLink(base, b.id)}` };
}

/** The other side sent their handover / return documentation and waits for an answer. */
export function handoverReminder(b: BookingData, first: string, base: string, stage: 'pickup' | 'return', fromOwner: boolean, hoursLeft: number): Mail {
  const other = (fromOwner ? b.owner_name : b.renter_name) || (fromOwner ? 'בעל הפריט' : 'השוכר');
  const what = stage === 'pickup' ? 'תיעוד המסירה' : 'תיעוד ההחזרה';
  const subject = `${other} מחכה לאישור שלך על ${what}`;
  const body = `<p>${hello(first)}</p><p>${esc(other)} שלח/ה את ${what} של <b>${esc(b.item_title)}</b>: תמונות, רשימת בדיקה והערות.</p>
    <p>כדאי לעבור על זה ולאשר${stage === 'return' ? ', או לכתוב אם משהו לא מדויק' : ''}. אם לא תהיה תשובה בעוד כ-${hoursLeft} שעות, ${stage === 'pickup' ? 'המסירה' : 'ההחזרה'} תירשם לפי התיעוד שנשלח.</p>`;
  const href = `${base}/bookings/${b.id}/pickup`;
  return { subject, html: layout(subject, body, { label: 'למעבר על התיעוד', href }), text: `${other} שלח/ה את ${what} של ${b.item_title}. לאישור: ${href}` };
}

export function expiredToRenter(b: BookingData, first: string, base: string): Mail {
  const subject = `לא התקבלה תשובה על ${b.item_title}`;
  const body = `<p>${hello(first)}</p><p>לא התקבלה תשובה על הבקשה לשכור את <b>${esc(b.item_title)}</b> תוך 24 שעות, ולכן היא פגה. לא חויבת בכלום.</p><p>אולי פריט דומה באזור פנוי בתאריכים שלך?</p>`;
  return { subject, html: layout(subject, body, { label: 'לחיפוש פריט אחר', href: `${base}/#items` }), text: `הבקשה על ${b.item_title} פגה. לא חויבת.` };
}

export function expiredToOwner(b: BookingData, first: string, base: string): Mail {
  const renter = b.renter_name || 'שוכר';
  const subject = `פספסת בקשה מ${renter} על ${b.item_title}`;
  const body = `<p>${hello(first)}</p><p>הגיעה בקשה מ${esc(renter)} לשכור את <b>${esc(b.item_title)}</b> ל${esc(rangeLong(b.first, b.last))}, אבל היא פגה כי לא התקבלה תשובה תוך 24 שעות.</p>
    <p>תשובה מהירה עוזרת למצוא שוכרים. בפעם הבאה שתגיע בקשה, אפשר לאשר או לדחות בלחיצה אחת, גם מהטלפון.</p>
    <p style="font-size:14px;color:#6B5A4E">הפריט כבר לא זמין לתקופה? אפשר להשהות אותו ב״ההשכרות שלי״ ← ״הפריטים שלי״, ואז לא יגיעו בקשות.</p>`;
  return { subject, html: layout(subject, body, { label: 'להשכרות שלי', href: `${base}/bookings` }), text: `הבקשה של ${renter} על ${b.item_title} פגה בלי תשובה. ${base}/bookings` };
}

// ---------------------------------------------------------------- items
const img = (src: string | null) => (src ? `<img src="${src}" alt="" width="468" style="display:block;width:100%;max-width:468px;height:auto;border-radius:12px;margin:6px 0">` : '');

/** To the staff (ADMIN_EMAIL). Returns the body; mailStaff wraps it. */
export function staffNewItem(it: ItemData, link: string): Mail & { title: string; cta: { label: string; href: string } } {
  const p = it.publisher;
  const html = `
    <p style="margin:0 0 12px">הועלה פריט חדש לאתר על ידי <b>${esc(p.name)}</b>. היכנסו לקישור כדי לבחון אותו.</p>
    ${img(it.cover)}
    ${facts([['שם הפריט', it.title], ['קטגוריה', it.category], ['מחיר', it.price], ['יישוב', it.city], ['מדיה', `${it.photos} תמונות${it.videos ? `, ${it.videos} סרטונים` : ''}`]])}
    ${it.description ? `<p style="margin:10px 0 4px;color:#6B5A4E;font-size:14px">תיאור</p><p style="margin:0;white-space:pre-line">${esc(it.description.slice(0, 600))}${it.description.length > 600 ? '…' : ''}</p>` : ''}
    <p style="margin:16px 0 4px;color:#6B5A4E;font-size:14px">פרטי המפרסם</p>
    ${facts([['שם', p.name], ['שם משתמש', p.username], ['מייל', p.email], ...(p.phone ? [['טלפון', p.phone] as [string, string]] : [])])}`;
  return { subject: `פריט חדש הועלה לאתר: ${it.title}`, html, title: 'פריט חדש הועלה לאתר', cta: { label: 'לבחינת הפריט באתר', href: link },
    text: `הועלה פריט חדש לאתר על ידי ${p.name}: ${it.title} (${it.category}, ${it.price}, ${it.city}). לבחינה: ${link}` };
}

/** To the staff when a new listing is held for review (a forbidden word in it). */
export function staffHeldItem(it: ItemData, link: string): Mail & { title: string; cta: { label: string; href: string } } {
  const p = it.publisher;
  const html = `
    <p style="margin:0 0 12px">מודעה של <b>${esc(p.name)}</b> לא עלתה לאתר, כי יש בה מילה מהרשימה האסורה. היא ממתינה לאישור שלכם: אפשר להפעיל אותה או להסיר אותה בדף המודעות באזור הניהול.</p>
    ${img(it.cover)}
    ${facts([['שם הפריט', it.title], ['קטגוריה', it.category], ['מחיר', it.price], ['יישוב', it.city]])}
    ${it.description ? `<p style="margin:10px 0 4px;color:#6B5A4E;font-size:14px">תיאור</p><p style="margin:0;white-space:pre-line">${esc(it.description.slice(0, 600))}</p>` : ''}
    <p style="margin:16px 0 4px;color:#6B5A4E;font-size:14px">פרטי המפרסם</p>
    ${facts([['שם', p.name], ['שם משתמש', p.username], ['מייל', p.email]])}`;
  return { subject: `מודעה ממתינה לאישור: ${it.title}`, html, title: 'מודעה ממתינה לאישור', cta: { label: 'לבחינת המודעה', href: link },
    text: `מודעה של ${p.name} ממתינה לאישור: ${it.title} (${it.category}, ${it.price}, ${it.city}). לבחינה: ${link}` };
}

export function itemLive(it: ItemData, first: string, link: string, base: string): Mail {
  const shareText = `${it.title} להשכרה ב-4Rent: ${link}`;
  const btn = (href: string, label: string, bg: string) =>
    `<a href="${href}" style="display:inline-block;margin:0 0 8px 8px;padding:10px 16px;border-radius:10px;background:${bg};color:#fff;text-decoration:none;font-weight:bold;font-size:15px">${label}</a>`;
  const html = layout('הפריט שלך באוויר!', `
    <p>${hello(first)}</p>
    <p><b>${esc(it.title)}</b> פורסם ב-4Rent ומופיע עכשיו ב״חדש להשכרה״. כשתגיע בקשה לשכור אותו, נשלח לך מייל עם כל הפרטים.</p>
    ${img(it.cover)}
    ${facts([['מחיר', it.price], ['יישוב', it.city]])}
    <p style="margin:14px 0 8px">רוצה שיגיע מהר לאנשים? שתפו אותו:</p>
    <p style="margin:0">
      ${btn(`https://wa.me/?text=${encodeURIComponent(shareText)}`, 'שיתוף בוואטסאפ', '#1FA855')}
      ${btn(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`, 'שיתוף בפייסבוק', '#1877F2')}
    </p>
    <p style="margin:6px 0 0;font-size:14px;color:#6B5A4E">או העתיקו את הקישור: <a href="${link}">${link}</a></p>
    <p style="margin:14px 0 0;font-size:14px;color:#6B5A4E">אפשר להשהות או להסיר את הפריט בכל רגע, ב״ההשכרות שלי״ ← ״הפריטים שלי״.</p>`,
    { label: 'לצפייה בפריט', href: link });
  return { subject: `הפריט שלך באוויר: ${it.title}`, html, text: `${it.title} פורסם ב-4Rent. לצפייה ולשיתוף: ${link}\nלניהול הפריטים: ${base}/bookings` };
}

/** To everyone who asked "קבלו התראה כשיתפרסם פריט מתאים" for this category (and region). */
export function categoryAlert(it: ItemData, first: string, link: string, base: string, word = ''): Mail {
  const why = word ? `שמתאים לחיפוש ״${esc(word)}״` : `ב<b>${esc(it.category)}</b>`;
  const html = layout('התפרסם פריט חדש שביקשת לדעת עליו', `
    <p>${hello(first)}</p>
    <p>התפרסם ב-4Rent פריט חדש ${why}: <b>${esc(it.title)}</b>. כדאי לבדוק לפני שמישהו אחר מזמין אותו.</p>
    ${img(it.cover)}
    ${facts([['מחיר', it.price], ['יישוב', it.city]])}
    <p style="margin:14px 0 0;font-size:14px;color:#6B5A4E">קיבלת את המייל כי ביקשת התראות על ${word ? 'החיפוש' : 'הקטגוריה'}. כדי להפסיק, אפשר להסיר ${word ? 'אותו' : 'אותה'} ב״פריטים שאהבתי״ באזור האישי.</p>`,
    { label: 'לצפייה בפריט', href: link });
  return { subject: `פריט חדש ${word ? `ל״${word}״` : `ב${it.category}`}: ${it.title}`, html, text: `התפרסם פריט חדש ${word ? `שמתאים ל״${word}״` : `ב${it.category}`}: ${it.title} (${it.price}, ${it.city}). ${link}\nלהפסקת ההתראות: ${base}/account/favorites` };
}

// ---------------------------------------------------------------- account
export function passwordChanged(first: string, base: string, when: string): Mail {
  const contact = contactEmail();
  const html = layout('הסיסמה שלך שונתה', `
    <p>${hello(first)}</p>
    <p>הסיסמה של החשבון שלך ב-4Rent שונתה עכשיו (${esc(when)}).</p>
    <p>אם השינוי נעשה על ידך, אין צורך לעשות כלום.</p>
    <p style="padding:12px 14px;background:#FDECEA;border-radius:12px;color:#7A1F17"><b>לא שינית את הסיסמה?</b> ייתכן שמישהו אחר נכנס לחשבון. אפסו את הסיסמה מיד (״כניסה״ ← ״שכחתי סיסמה״)${contact ? ` וכתבו לנו ל-<a href="mailto:${contact}">${contact}</a>` : ''}.</p>`,
    { label: 'לאתר 4Rent', href: base }, 'מייל אבטחה. נשלח לכל שינוי סיסמה, ואי אפשר לבטל אותו.');
  return { subject: 'הסיסמה שלך ב-4Rent שונתה', html, text: `הסיסמה שלך ב-4Rent שונתה (${when}). לא אתה? אפס סיסמה מיד${contact ? ` וכתוב ל-${contact}` : ''}.` };
}

export function usernameCode(first: string, code: string, newName: string): Mail {
  const html = layout('קוד לשינוי שם המשתמש', `
    <p>${hello(first)}</p>
    <p>ביקשת לשנות את שם המשתמש שלך ב-4Rent ל-<b dir="ltr">${esc(newName)}</b>. הקוד לאישור:</p>
    <p style="margin:14px 0;font-size:30px;font-weight:bold;letter-spacing:6px;direction:ltr;text-align:center;color:#1F2A44">${esc(code)}</p>
    <p>הקוד תקף לכמה דקות. כתבו אותו באזור האישי כדי לסיים את השינוי.</p>
    <p style="font-size:14px;color:#6B5A4E">לא ביקשת? אפשר להתעלם מהמייל, ושום דבר לא ישתנה.</p>`);
  return { subject: 'קוד לשינוי שם המשתמש ב-4Rent', html, text: `קוד לשינוי שם המשתמש ל-${newName}: ${code}. לא ביקשת? אפשר להתעלם.` };
}

export function usernameChanged(first: string, oldName: string, newName: string, base: string, when: string): Mail {
  const contact = contactEmail();
  const html = layout('שם המשתמש שלך שונה', `
    <p>${hello(first)}</p>
    <p>שם המשתמש שלך ב-4Rent שונה עכשיו (${esc(when)}) מ-<b dir="ltr">${esc(oldName)}</b> ל-<b dir="ltr">${esc(newName)}</b>. מעכשיו נכנסים עם השם החדש.</p>
    <p style="padding:12px 14px;background:#FDECEA;border-radius:12px;color:#7A1F17"><b>לא שינית?</b> אפסו את הסיסמה מיד (״כניסה״ ← ״שכחתי סיסמה״)${contact ? ` וכתבו לנו ל-<a href="mailto:${contact}">${contact}</a>` : ''}.</p>`,
    { label: 'לאתר 4Rent', href: base }, 'מייל אבטחה. נשלח לכל שינוי שם משתמש, ואי אפשר לבטל אותו.');
  return { subject: 'שם המשתמש שלך ב-4Rent שונה', html, text: `שם המשתמש שלך שונה מ-${oldName} ל-${newName} (${when}). לא אתה? אפס סיסמה מיד${contact ? ` וכתוב ל-${contact}` : ''}.` };
}

export function welcome(first: string, base: string): Mail {
  const step = (n: number, title: string, text: string) =>
    `<tr><td dir="rtl" align="right" style="vertical-align:top;padding:6px 0 6px 12px;direction:rtl"><span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:50%;background:#C2501A;color:#fff;font-weight:bold">${n}</span></td>
     <td dir="rtl" align="right" style="padding:6px 0;direction:rtl;text-align:right"><b>${title}</b><br><span style="color:#6B5A4E">${text}</span></td></tr>`;
  const html = layout(first ? `ברוכים הבאים, ${first}!` : 'ברוכים הבאים ל-4Rent!', `
    <p>${hello(first)}</p>
    <p>החשבון שלך ב-4Rent מוכן. כאן שוכרים מאנשים באזור דברים שצריך רק מדי פעם, ומשכירים לאחרים את מה שעומד בבית ומחכה לשימוש.</p>
    <table role="presentation" dir="rtl" cellpadding="0" cellspacing="0" style="margin:10px 0;direction:rtl;text-align:right">
      ${step(1, 'מחפשים', 'לפי מה שצריך, איפה ומתי.')}
      ${step(2, 'שולחים בקשה', 'מחכים לאישור שהפריט פנוי בתאריכים.')}
      ${step(3, 'מתאמים בצ\'אט ונפגשים', 'סוגרים יחד את כל הפרטים ונפגשים לאיסוף.')}
    </table>
    <p>יש בבית משהו שאפשר להשכיר? <a href="${base}">הפרסום</a> לוקח כמה דקות, ואולי מישהו באזור מחפש בדיוק אותו.</p>`,
    { label: 'למציאת פריטים', href: `${base}/#items` },
    'קיבלת את המייל כי נרשמת ל-4Rent. מיילי שיווק נשלחים רק לאחר אישור מפורש בהרשמה.');
  return { subject: 'ברוכים הבאים ל-4Rent', html, text: `ברוכים הבאים ל-4Rent! החשבון שלך מוכן: ${base}` };
}

/** To the staff when one side disagrees with the other side's return documentation. */
export function staffDispute(d: {
  id: number; item: string; first: string; last: string; who: string; whoRole: 'owner' | 'renter'; other: string;
  reason: string; outcome: 'ok' | 'issue' | null; note: string | null; chatUntil: string;
}, link: string): Mail & { title: string; cta: { label: string; href: string } } {
  const role = d.whoRole === 'owner' ? 'בעל הפריט' : 'השוכר', otherRole = d.whoRole === 'owner' ? 'השוכר' : 'בעל הפריט';
  const html = `
    <p style="margin:0 0 12px"><b>${esc(d.who)}</b> (${role}) לא מסכים/ה עם התיעוד של ${esc(d.other)} (${otherRole}) בהחזרה. ההזמנה מסומנת בניהול כ״במחלוקת״.</p>
    ${facts([['הזמנה', `#${d.id}`], ['פריט', d.item], ['תאריכים', rangeLong(d.first, d.last)],
      ...(d.outcome ? [['לפי בעל הפריט', d.outcome === 'ok' ? 'הפריט חזר תקין' : 'הפריט חזר עם הערה או פער'] as [string, string]] : []),
      ...(d.note ? [[`ההערה של ${d.other}`, d.note] as [string, string]] : []),
      [`למה ${d.who} לא מסכים/ה`, d.reason], ['הצ\'אט ביניהם פתוח עד', d.chatUntil]])}
    <p style="margin:12px 0 0;color:#6B5A4E;font-size:14px">4Rent לא מכריעה ביניהם. בדף ההזמנה בניהול אפשר לראות את התמונות מתחילת ההשכרה ומסופה, זו לצד זו.</p>`;
  return { subject: `מחלוקת על החזרה בהזמנה #${d.id}: ${d.item}`, html, title: 'מחלוקת על תיעוד ההחזרה', cta: { label: 'להזמנה בניהול', href: link },
    text: `${d.who} (${role}) לא מסכים/ה עם תיעוד ההחזרה בהזמנה #${d.id} (${d.item}): ${d.reason.replace(/[.!?\s]+$/, "")}. להזמנה: ${link}` };
}

