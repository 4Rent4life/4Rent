// What a listing IS, and what goes with it.
//
// A "concept" is one kind of thing people rent (a tent, a drone, a drill), with the words
// people use for it, the category it belongs to, and the concepts that are rented together
// with it. Search uses the words as synonyms ("טיסן" finds "רחפן"), and the item page uses
// "goes with" for "שוכרים של X לקחו גם", so it only ever shows things that really belong
// together, and nothing at all when we don't know (no "בושם" next to a tent).
// Later, real co-rentals (renters who booked both) can be added on top of this list.
import type { Item } from './data';

type Concept = { id: string; cat: string; words: string[]; goes: string[] };

export const CONCEPTS: Concept[] = [
  // camping
  { id: 'tent', cat: 'camping', words: ['אוהל', 'אוהלים', 'טנט', 'גזיבו'], goes: ['sleeping', 'stove', 'cooler', 'lamp', 'campfurn', 'backpack'] },
  { id: 'sleeping', cat: 'camping', words: ['שק שינה', 'שקי שינה', 'מזרן', 'מזרון', 'מזרנים', 'מזרן מתנפח'], goes: ['tent', 'lamp', 'backpack'] },
  { id: 'stove', cat: 'camping', words: ['גזיה', 'כיריים', 'פויקה', 'מנגל', 'גריל', 'קומקום שטח'], goes: ['cooler', 'campfurn', 'tent', 'lamp'] },
  { id: 'cooler', cat: 'camping', words: ['צידנית', 'צידניות', 'מקרר נייד'], goes: ['stove', 'campfurn', 'tent', 'sup'] },
  { id: 'lamp', cat: 'camping', words: ['פנס', 'פנסים', 'עששית', 'תאורת קמפינג', 'פנס ראש'], goes: ['tent', 'sleeping', 'stove'] },
  { id: 'campfurn', cat: 'camping', words: ['כיסא מתקפל', 'כיסאות קמפינג', 'שולחן קמפינג', 'שולחן מתקפל', 'ערסל', 'כיסאות מתקפלים'], goes: ['stove', 'cooler', 'tent'] },
  { id: 'backpack', cat: 'camping', words: ['תרמיל', 'תיק גב', 'תיק טיולים'], goes: ['tent', 'sleeping', 'lamp'] },
  // photo
  { id: 'camera', cat: 'photo', words: ['מצלמה', 'מצלמת', 'מצלמות', 'קנון', 'canon', 'ניקון', 'nikon', 'סוני', 'sony', 'פוג׳י', 'fuji', 'dslr', 'מירורלס'], goes: ['lens', 'tripod', 'studiolight', 'mic', 'drone'] },
  { id: 'lens', cat: 'photo', words: ['עדשה', 'עדשות', 'עדשת'], goes: ['camera', 'tripod'] },
  { id: 'tripod', cat: 'photo', words: ['חצובה', 'חצובות', 'גימבל', 'מייצב', 'סטדיקם'], goes: ['camera', 'lens', 'studiolight'] },
  { id: 'drone', cat: 'photo', words: ['רחפן', 'רחפנים', 'טיסן', 'טיסנים', 'דרון', 'drone', 'dji'], goes: ['actioncam', 'camera'] },
  { id: 'actioncam', cat: 'photo', words: ['גופרו', 'gopro', 'מצלמת אקסטרים', 'מצלמת אקשן', 'insta360'], goes: ['drone', 'snorkel', 'sup', 'surf', 'bike', 'skis'] },
  { id: 'studiolight', cat: 'photo', words: ['תאורת סטודיו', 'פלאש', 'סופטבוקס', 'רינג לייט', 'ring light'], goes: ['camera', 'tripod', 'mic'] },
  { id: 'mic', cat: 'photo', words: ['מיקרופון', 'מיקרופונים', 'מיק אלחוטי'], goes: ['camera', 'speaker', 'guitar'] },
  // sport and sea
  { id: 'sup', cat: 'sport', words: ['סאפ', 'sup', 'קיאק', 'קאנו', 'משוט', 'חתירה'], goes: ['snorkel', 'actioncam', 'cooler', 'surf'] },
  { id: 'snorkel', cat: 'sport', words: ['שנורקל', 'צלילה', 'מסכת צלילה', 'סנפירים', 'חליפת צלילה'], goes: ['sup', 'actioncam', 'surf'] },
  { id: 'surf', cat: 'sport', words: ['גלשן', 'גלשנים', 'גלישה', 'קייט', 'בוגי'], goes: ['sup', 'snorkel', 'actioncam'] },
  { id: 'bike', cat: 'sport', words: ['אופניים', 'אופני', 'קורקינט', 'אופני הרים', 'אופני כביש'], goes: ['bikerack', 'actioncam', 'helmet'] },
  { id: 'fitness', cat: 'sport', words: ['משקולות', 'הליכון', 'אופני כושר', 'מוט מתח', 'קטלבל', 'ספסל'], goes: ['fitness'] },
  { id: 'racket', cat: 'sport', words: ['טניס', 'פאדל', 'מחבט', 'מחבטים', 'כדורים'], goes: ['racket'] },
  // ski
  { id: 'skis', cat: 'ski', words: ['סקי', 'מגלשיים', 'סנובורד', 'snowboard'], goes: ['skiboots', 'skiwear', 'helmet', 'goggles', 'actioncam', 'roofbox'] },
  { id: 'skiboots', cat: 'ski', words: ['מגפי סקי', 'נעלי סקי', 'מגפי סנובורד'], goes: ['skis', 'skiwear', 'helmet'] },
  { id: 'skiwear', cat: 'ski', words: ['חליפת סקי', 'מעיל סקי', 'מכנסי סקי', 'כפפות', 'מעיל שלג', 'ביגוד חורף'], goes: ['skis', 'skiboots', 'goggles', 'helmet'] },
  { id: 'helmet', cat: 'ski', words: ['קסדה', 'קסדת', 'קסדות'], goes: ['skis', 'skiwear', 'goggles', 'bike'] },
  { id: 'goggles', cat: 'ski', words: ['משקפת סקי', 'משקפי סקי', 'משקפי שלג'], goes: ['skis', 'skiwear', 'helmet'] },
  // tools
  { id: 'drill', cat: 'tools', words: ['מקדחה', 'מקדח', 'מקדחים', 'מברגה', 'דריל', 'פטישון'], goes: ['ladder', 'saw', 'sander', 'paint'] },
  { id: 'ladder', cat: 'tools', words: ['סולם', 'סולמות', 'פיגום'], goes: ['drill', 'paint', 'saw'] },
  { id: 'saw', cat: 'tools', words: ['מסור', 'מסורית', 'דיסק חיתוך', 'משור'], goes: ['drill', 'sander', 'ladder'] },
  { id: 'sander', cat: 'tools', words: ['מלטשת', 'מלטש', 'ליטוש'], goes: ['saw', 'drill', 'paint'] },
  { id: 'paint', cat: 'tools', words: ['רולר צבע', 'מרסס צבע', 'מכונת ריסוס', 'צביעה'], goes: ['ladder', 'sander'] },
  { id: 'generator', cat: 'tools', words: ['גנרטור', 'גנרטורים', 'מחולל'], goes: ['washer', 'garden', 'lamp', 'speaker'] },
  { id: 'washer', cat: 'tools', words: ['מכונת שטיפה', 'קרצר', 'karcher', 'שטיפה בלחץ'], goes: ['generator', 'garden'] },
  { id: 'compressor', cat: 'tools', words: ['קומפרסור', 'מדחס'], goes: ['drill', 'paint'] },
  { id: 'garden', cat: 'tools', words: ['מכסחה', 'מכסחת', 'גוזם', 'חרמש', 'גיזום', 'מפוח עלים'], goes: ['generator', 'washer'] },
  // events and parties
  { id: 'speaker', cat: 'party', words: ['רמקול', 'רמקולים', 'בידורית', 'jbl', 'מערכת הגברה', 'הגברה', 'סאונד'], goes: ['partylights', 'mic', 'projector', 'dj'] },
  { id: 'partylights', cat: 'party', words: ['תאורת אירועים', 'תאורת מסיבה', 'מכונת עשן', 'לייזר', 'פרוז׳קטור', 'פרוז\'קטור'], goes: ['speaker', 'dj'] },
  { id: 'eventfurn', cat: 'party', words: ['שולחנות', 'כיסאות', 'שולחן אירועים', 'כיסאות אירועים', 'אוהל אירועים', 'מפות'], goes: ['speaker', 'partylights', 'popcorn'] },
  { id: 'projector', cat: 'party', words: ['מקרן', 'מקרנים', 'מסך הקרנה', 'בד הקרנה'], goes: ['speaker', 'laptop'] },
  { id: 'popcorn', cat: 'party', words: ['פופקורן', 'צמר גפן מתוק', 'מכונת ברד', 'מכונת סלאש', 'מכונת קרח'], goes: ['eventfurn', 'inflatable'] },
  { id: 'inflatable', cat: 'kids', words: ['מתנפח', 'מתקן מתנפח', 'טרמפולינה'], goes: ['popcorn', 'eventfurn'] },
  // kids
  { id: 'stroller', cat: 'kids', words: ['עגלה', 'עגלת', 'עגלות', 'טיולון'], goes: ['carseat', 'carrier', 'crib'] },
  { id: 'carseat', cat: 'kids', words: ['כיסא בטיחות', 'סלקל', 'בוסטר'], goes: ['stroller', 'crib'] },
  { id: 'crib', cat: 'kids', words: ['לול', 'עריסה', 'מיטת תינוק', 'מיטת תינוקות'], goes: ['stroller', 'carseat'] },
  { id: 'carrier', cat: 'kids', words: ['מנשא', 'מנשאים'], goes: ['stroller'] },
  // travel
  { id: 'suitcase', cat: 'travel', words: ['מזוודה', 'מזוודות', 'טרולי'], goes: ['roofbox', 'carseat'] },
  { id: 'roofbox', cat: 'travel', words: ['גגון', 'ארגז גג', 'מנשא אופניים', 'וו גרירה'], goes: ['bike', 'skis', 'tent', 'suitcase'] },
  // electronics
  { id: 'console', cat: 'electronics', words: ['פלייסטיישן', 'playstation', 'ps5', 'ps4', 'אקסבוקס', 'xbox', 'נינטנדו', 'nintendo', 'קונסולה'], goes: ['screen', 'vr'] },
  { id: 'vr', cat: 'electronics', words: ['vr', 'משקפי מציאות', 'אוקולוס', 'quest'], goes: ['console'] },
  { id: 'laptop', cat: 'electronics', words: ['מחשב נייד', 'לפטופ', 'מחשב', 'מקבוק', 'macbook'], goes: ['projector', 'screen'] },
  { id: 'tablet', cat: 'electronics', words: ['אייפד', 'ipad', 'טאבלט'], goes: ['laptop'] },
  { id: 'screen', cat: 'electronics', words: ['מסך', 'מסכים', 'טלוויזיה', 'מוניטור'], goes: ['console', 'laptop'] },
  // music
  { id: 'guitar', cat: 'music', words: ['גיטרה', 'גיטרות', 'בס', 'אוקולילי', 'יוקללי'], goes: ['amp', 'mic'] },
  { id: 'keys', cat: 'music', words: ['קלידים', 'פסנתר', 'אורגן', 'סינתיסייזר'], goes: ['amp', 'mic'] },
  { id: 'drums', cat: 'music', words: ['תופים', 'מערכת תופים', 'קחון'], goes: ['amp', 'mic'] },
  { id: 'dj', cat: 'music', words: ['עמדת די ג׳יי', 'די ג\'יי', 'dj', 'מיקסר', 'קונטרולר'], goes: ['speaker', 'partylights'] },
  { id: 'amp', cat: 'music', words: ['מגבר', 'מגברים'], goes: ['guitar', 'keys', 'mic'] },
  // clothing
  { id: 'dress', cat: 'clothing', words: ['שמלה', 'שמלת', 'שמלות', 'שמלת ערב', 'שמלת כלה'], goes: ['jewelry', 'eveningbag'] },
  { id: 'suit', cat: 'clothing', words: ['חליפה', 'חליפת ערב', 'טוקסידו', 'ז׳קט', 'ז\'קט'], goes: ['jewelry'] },
  { id: 'costume', cat: 'clothing', words: ['תחפושת', 'תחפושות'], goes: ['costume'] },
  { id: 'jewelry', cat: 'clothing', words: ['תכשיט', 'תכשיטים', 'שרשרת', 'עגילים'], goes: ['dress', 'suit'] },
  { id: 'eveningbag', cat: 'clothing', words: ['תיק ערב', 'תיק יד'], goes: ['dress'] },
];

const BY_ID = new Map(CONCEPTS.map(c => [c.id, c]));
const norm = (s: string) => s.toLowerCase().replace(/[״"׳'()\-–,.:;!?]/g, ' ').replace(/\s+/g, ' ').trim();
// a word "is in" a text when a token starts with it (מצלמ → מצלמת) or a multi-word phrase appears
const has = (text: string, word: string) => {
  const w = norm(word);
  if (!w) return false;
  if (w.includes(' ')) return text.includes(w);
  return text.split(' ').some(t => t === w || (w.length >= 3 && t.startsWith(w) && t.length - w.length <= 2));
};

/** Which concepts a listing is about (from its title first; the description only if the title says nothing). */
export function conceptsOf(it: Pick<Item, 'title' | 'description'>): string[] {
  const title = norm(it.title);
  const fromTitle = CONCEPTS.filter(c => c.words.some(w => has(title, w))).map(c => c.id);
  if (fromTitle.length) return fromTitle;
  const desc = norm(it.description ?? '');
  return CONCEPTS.filter(c => c.words.some(w => has(desc, w))).map(c => c.id);
}

/** Concepts a search word points to ("טיסן" → drone). */
export const conceptsOfWord = (word: string) => {
  const w = norm(word);
  return CONCEPTS.filter(c => c.words.some(x => { const n = norm(x); return n === w || (!n.includes(' ') && w.length >= 3 && (n.startsWith(w) || w.startsWith(n)) && Math.abs(n.length - w.length) <= 2); }));
};

/** All the words that mean the same thing as a search word (for matching titles). */
export const synonymsOf = (word: string) => [...new Set(conceptsOfWord(word).flatMap(c => c.words.map(norm)))];

/** Category a concept lives in (for guessing a search's category). */
export const conceptCategory = (id: string) => BY_ID.get(id)?.cat;

/**
 * "שוכרים של X לקחו גם": items whose concepts go with this item's concepts. Items we can't
 * place (no known concept) are never shown; better an empty row than an embarrassing one.
 */
export function goesWith(it: Item, all: Item[], dist: (x: Item) => number | null): Item[] {
  const mine = conceptsOf(it);
  if (!mine.length) return [];
  const want = new Set(mine.flatMap(id => BY_ID.get(id)?.goes ?? []).filter(id => !mine.includes(id)));
  if (!want.size) return [];
  return all
    .filter(x => x.id !== it.id)
    .map(x => ({ x, n: conceptsOf(x).filter(id => want.has(id)).length }))
    .filter(r => r.n > 0)
    .sort((a, b) => b.n - a.n || (dist(a.x) ?? 0) - (dist(b.x) ?? 0))
    .slice(0, 8)
    .map(r => r.x);
}

/** "פריטים דומים": same kind of thing first, then the rest of the category. Only items we can
 *  place (a known concept) are shown, and only on items we can place. */
export function similarTo(it: Item, all: Item[], dist: (x: Item) => number | null): Item[] {
  const mine = new Set(conceptsOf(it));
  if (!mine.size) return [];
  return all
    .filter(x => x.id !== it.id && x.categoryId === it.categoryId && conceptsOf(x).length > 0)
    .map(x => ({ x, same: conceptsOf(x).some(id => mine.has(id)) ? 0 : 1 }))
    .sort((a, b) => a.same - b.same || (dist(a.x) ?? 0) - (dist(b.x) ?? 0) || Math.abs(a.x.price - it.price) - Math.abs(b.x.price - it.price))
    .slice(0, 8)
    .map(r => r.x);
}
