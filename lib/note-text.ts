// The bell shows every notification on one line: the item name as the title and one short line
// under it. The database writes longer texts (and older rows still carry older wording), so this
// file turns each known text into its short line; anything unknown keeps only its first
// sentence. A new notification text in a migration makes tests/note-text.test.ts fail until
// it has its short line here.

const SHORT: [RegExp, string][] = [
  [/^יש לך 24 שעות/, 'יש לך 24 שעות לענות'],
  [/^בעל הפריט אישר שקיבל את התשלום/, 'התשלום אושר. הכול מוסדר'],
  [/^בעל הפריט אישר/, 'אושר! אפשר לשריין'],
  [/^הפריט כבר שוריין על ידי שוכר אחר/, 'שוריין על ידי שוכר אחר'],
  [/^בעל הפריט לא יכול/, 'לא פנוי בתאריכים האלה'],
  [/^הבקשה פגה/, 'הבקשה פגה. לא חויבת'],
  [/^התשלום התקבל/, 'שוריין. פרטי הקשר זמינים'],
  [/^השוכר (שריין|שילם)/, 'שוריין. פרטי הקשר זמינים'],
  [/^השוכר סימן שהעביר/, 'השוכר סימן ששילם לך'],
  [/^הצד השני שלח את תיעוד המסירה/, 'תיעוד המסירה מחכה לאישורך'],
  [/^הצד השני שלח את תיעוד ההחזרה/, 'תיעוד ההחזרה מחכה לתשובתך'],
  [/^הצד השני אישר את מצב הפריט/, 'נשאר רק האישור שלך'],
  [/^שני הצדדים (אישרו|תיעדו)/, 'המסירה אושרה. הפריט נמסר'],
  [/^עברו 24 שעות בלי תשובה, אז המסירה/, 'המסירה נרשמה אוטומטית'],
  [/^עברו 24 שעות בלי תשובה, אז ההחזרה/, 'ההחזרה נרשמה. אפשר לדרג'],
  [/^ההשכרה הסתיימה/, 'ההשכרה הסתיימה. אפשר לדרג'],
  [/^דרגו את השוכר/, 'דרגו את השוכר'],
  [/^דרגו את ההשכרה/, 'דרגו את ההשכרה'],
];

/** One short line for a notification's body. */
export function noteLine(body: string): string {
  const t = body.trim();
  const city = /^פריט חדש להשכרה ב(.+?)\./.exec(t)?.[1];   // saved-search alert (see noteTitle)
  if (city) return `פריט שחיפשת, ב${city}`;
  for (const [re, short] of SHORT) if (re.test(t)) return short;
  return t.split(/(?<=\.)\s/)[0].replace(/\.$/, '');
}

const ALERT_TITLE = 'התפרסם פריט שחיפשת: ';

/**
 * The bell's title. A saved-search alert is written as "התפרסם פריט שחיפשת: <item>"; the ellipsis
 * would cut the item's name off, so the title is the item's name and the line says why.
 */
export function noteTitle(title: string): string {
  return title.startsWith(ALERT_TITLE) ? title.slice(ALERT_TITLE.length) : title;
}
