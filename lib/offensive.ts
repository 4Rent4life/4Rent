// Offensive words, so a joke search never shows up as a suggestion to owners
// ("מה מחפשים באזור שלך", lib/demand.ts). A search is hidden when ANY of its words is on the
// list (also with the Hebrew one-letter prefixes ה ו ב ל מ כ ש). Whole words only, so ordinary
// words that merely contain a listed word are never hidden. Add words here when needed.

const HEBREW = [
  'זונה', 'שרמוטה', 'שרמוט', 'מניאק', 'בן זונה', 'בת זונה', 'חרא', 'חארות', 'זין', 'כוסית', 'כוסאמק',
  'אידיוט', 'מטומטם', 'דפוק', 'דפוקה', 'מזדיין', 'לזיין', 'זיון', 'פורנו', 'פורנוגרפיה', 'פדופיל',
  'נאצי', 'ערבוש', 'מנוול', 'חלאה', 'מפגר',
];
const ENGLISH = [
  'fuck', 'fucking', 'shit', 'bitch', 'asshole', 'dick', 'pussy', 'cunt', 'porn', 'sex', 'nazi', 'nigger',
  'whore', 'slut', 'bastard', 'cock', 'rape', 'faggot',
];

const clean = (s: string) => s.toLowerCase().replace(/[֑-ׇ]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ');
const BAD = new Set([...HEBREW, ...ENGLISH].flatMap(w => w.split(' ').length > 1 ? [] : [w]));
const PHRASES = [...HEBREW, ...ENGLISH].filter(w => w.includes(' '));
const PREFIXES = ['ה', 'ו', 'ב', 'ל', 'מ', 'כ', 'ש'];

/** True when the search has an offensive word in it. */
export function isOffensive(text: string): boolean {
  const t = clean(text).replace(/\s+/g, ' ').trim();
  if (PHRASES.some(p => t.includes(p))) return true;
  return t.split(' ').some(w => BAD.has(w) || (w.length > 3 && PREFIXES.includes(w[0]) && BAD.has(w.slice(1))));
}
