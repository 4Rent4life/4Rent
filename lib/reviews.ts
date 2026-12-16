// Demo reviews. Real reviews live in public.reviews (one per side per booking)
// and arrive with the booking flow; until then every demo listing gets
// believable reviews generated from a fixed seed, so they never change between
// visits. Counts and averages match the item's rating and review count.
import type { Item } from './data';

export type Review = {
  id: string;
  author: string;          // first name only, like everywhere on the site
  authorCity: string;
  rating: number;          // 1–5
  body: string;
  date: string;            // ISO
  itemId: number;
  itemTitle: string;
  aboutRenter: boolean;    // true: an owner reviewing this person as a renter
};

/** A person's profile key: their account id (stays the same when they change their name).
 *  Items without an owner id (the offline demo list) fall back to first name + city. */
type OwnerRef = Pick<Item, 'ownerFirstName' | 'city' | 'ownerId'>;
export const ownerKey = (it: OwnerRef) => it.ownerId ?? `${it.ownerFirstName}-${it.city}`.replace(/\s+/g, '_');
export const ownerHref = (it: OwnerRef) => `/owner/${encodeURIComponent(ownerKey(it))}`;
export const profileHref = (userId: string) => `/owner/${userId}`;
export const isUserId = (key: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);

function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

const NAMES = ['נועה', 'איתי', 'מאיה', 'יונתן', 'תמר', 'עומר', 'שירה', 'אלון', 'רוני', 'דניאל', 'יעל', 'גיא', 'הילה', 'אורי', 'מיכל', 'עידן', 'ליאור', 'נטע', 'אביב', 'הדס', 'אסף', 'קרן', 'עמית', 'רותם', 'בר', 'שקד', 'יובל', 'אופיר', 'טל', 'אדם'];
const CITIES = ['תל אביב', 'חיפה', 'ירושלים', 'רמת גן', 'פתח תקווה', 'נתניה', 'ראשון לציון', 'כפר סבא', 'רחובות', 'באר שבע', 'מודיעין', 'הרצליה', 'חולון', 'אשדוד'];

const GOOD = [
  'הכול היה בדיוק כמו בתמונות. {o} הסביר איך להשתמש וענה מהר להודעות. ממליץ בחום!',
  'איסוף והחזרה בלי שום בעיה, הפריט נקי ותקין לגמרי. בטוח אשכור שוב.',
  'חסך לי לקנות משהו שהייתי משתמש בו פעם אחת. {o} נחמד וגמיש בשעות האיסוף.',
  'תקשורת מעולה, הכול היה מוכן בזמן ואפילו קיבלתי טיפים לשימוש.',
  'שירות אדיב ומקצועי. הפריט במצב מצוין, בדיוק מה שהייתי צריך.',
  'פעם שנייה שאני שוכרת מ{o}, ושוב הכול חלק. תודה!',
  'מחיר הוגן, פריט איכותי ואיסוף ממש קרוב לבית. חוויה טובה מההתחלה ועד הסוף.',
  '{o} אישר את הבקשה תוך כמה דקות. הכול עבד מצוין.',
  'הגעתי לאסוף ו{o} כבר חיכה עם הכול ארוז ומסודר. מומלץ.',
  'עשה את העבודה בדיוק כמו שצריך. אין לי שום הערה.',
];
const OK = [
  'הפריט עבד טוב. האיסוף התעכב קצת, אבל {o} עדכן מראש.',
  'בסך הכול טוב. היה חסר אביזר קטן, ו{o} הוריד מהמחיר בלי ויכוח.',
  'עבד כמו שצריך. היה קצת קשה לתאם שעה, אבל הסתדרנו.',
];
const BY_CAT: Record<string, string[]> = {
  camping: ['האוהל מרווח ונפתח בקלות, גם בלילה הקר היה לנו נוח.', 'יצאנו לסופ״ש בגליל והציוד היה מושלם. חסכנו מלא כסף.'],
  ski: ['הציוד במידה המדויקת ובמצב מעולה. נסיעה מוצלחת!', 'נוח וחם, החזיק יום שלם על המסלול.'],
  electronics: ['עבד מצוין בערב משחקים עם חברים. השלטים טעונים ונקיים.', 'הגיע עם כל הכבלים, חיבור פשוט לטלוויזיה.'],
  photo: ['צילמתי אירוע שלם והתוצאות מדהימות. סוללות טעונות וכרטיס זיכרון ריק.', 'הציוד שמור ומטופל, רואים שאכפת לו מהדברים שלו.'],
  tools: ['הספיק לי לכל השיפוץ של הסופ״ש. חזק ועם סוללה טובה.', 'קיבלתי גם הסבר קצר על בטיחות. סגרתי את העבודה בשעה.'],
  sport: ['יום מושלם בים. הציוד במצב מצוין ושלם.', 'קל להרכבה ולהובלה. נהנינו מאוד.'],
  party: ['הרים את המסיבה! סאונד חזק ונקי.', 'היה להיט באירוע, כל האורחים שאלו מאיפה.'],
  kids: ['נקי ומטופל, ממש הציל לנו את החופשה עם הקטנה.', 'קל לקפל ולהכניס לרכב. מאוד ממליצה להורים.'],
  travel: ['חזק ומרווח, עבר טיסה בשלום.', 'הרכבה קלה על הרכב, נסענו בראש שקט.'],
  music: ['הכלי מכוון ונשמע נהדר. ניגנתי בהופעה קטנה בלי בעיה.', 'במצב מעולה, עם נרתיק ואביזרים.'],
  clothing: ['ישבה עליי בול וקיבלתי מלא מחמאות. נקייה ומגוהצת.', 'במצב כמו חדש. חסכתי הרבה כסף לאירוע.'],
};
const ABOUT_RENTER = [
  '{n} החזיר/ה הכול בזמן ובמצב מושלם. שוכר/ת מומלץ/ת!',
  'תקשורת נעימה, הגיע/ה בזמן ושמר/ה על הפריט. אשמח להשכיר שוב.',
  'אמין/ה ומסודר/ת. ממליץ/ה בחום לכל משכיר.',
];

const DAY = 864e5;
const NOW = Date.UTC(2026, 10, 26);

/** Reviews of one listing, newest first. */
export function itemReviews(it: Item): Review[] {
  if (it.rating === null || !it.reviews) return [];
  const r = rng(`item:${it.id}:${it.title}`);
  // exactly enough 5★ (the rest 4★) for the average to match the listing, in a shuffled order
  const fives = Math.round(Math.min(1, Math.max(0, it.rating - 4)) * it.reviews);
  const ratings: number[] = Array.from({ length: it.reviews }, (_, i) => (i < fives ? 5 : 4));
  for (let i = ratings.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ratings[i], ratings[j]] = [ratings[j], ratings[i]]; }
  let t = NOW - Math.floor(r() * 10) * DAY;
  return Array.from({ length: it.reviews }, (_, i) => {
    const rating = ratings[i];
    const pool = rating === 5 ? [...GOOD, ...(BY_CAT[it.categoryId] ?? [])] : OK;
    const body = pool[Math.floor(r() * pool.length)].replaceAll('{o}', it.ownerFirstName);
    t -= Math.floor(4 + r() * 22) * DAY;
    return {
      id: `${it.id}-${i}`, author: NAMES.filter(n => n !== it.ownerFirstName)[Math.floor(r() * (NAMES.length - 1))], authorCity: CITIES[Math.floor(r() * CITIES.length)],
      rating, body, date: new Date(t).toISOString(), itemId: it.id, itemTitle: it.title, aboutRenter: false,
    };
  });
}

/** Demo owners only: a sample "average rating they gave" (fixed per person, 4.3–4.9, 6–25 ratings). */
export function sampleGivenRatings(key: string): { n: number; avg: number } {
  const r = rng(`given:${key}`);
  return { n: 6 + Math.floor(r() * 20), avg: 4.3 + Math.round(r() * 6) / 10 };
}

/** Demo owners only: the sample reviews about them, as an owner (their listings) and as a
 *  renter. Real people's reviews come from the database (lib/reviews-db.ts). */
export function personReviews(key: string, items: Item[]): Review[] {
  const mine = items.filter(it => ownerKey(it) === key);
  if (!mine.length) return [];
  const r = rng(`renter:${key}`);
  const asRenter: Review[] = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, i) => ({
    id: `${key}-r${i}`, author: NAMES[Math.floor(r() * NAMES.length)], authorCity: CITIES[Math.floor(r() * CITIES.length)],
    rating: 5, body: ABOUT_RENTER[i % ABOUT_RENTER.length].replaceAll('{n}', mine[0].ownerFirstName),
    date: new Date(NOW - (20 + Math.floor(r() * 200)) * DAY).toISOString(), itemId: 0, itemTitle: '', aboutRenter: true,
  }));
  return [...mine.flatMap(itemReviews), ...asRenter].sort((a, b) => b.date.localeCompare(a.date));
}

export const reviewDate = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { month: 'numeric', year: 'numeric' });
