// The bell's one-line texts (lib/note-text.ts): known database texts get their short line,
// old wording never shows, anything else keeps only its first sentence.
import { describe, expect, it } from 'vitest';
import { noteLine } from '@/lib/note-text';

describe('noteLine', () => {
  it('shortens known texts', () => {
    expect(noteLine('השוכר סימן שהעביר לך את התשלום. אם קיבלת, אפשר לאשר בעמוד ההזמנה.')).toBe('השוכר סימן ששילם לך');
    expect(noteLine('הצד השני אישר את מצב הפריט. נשאר רק האישור שלך.')).toBe('נשאר רק האישור שלך');
    expect(noteLine('בעל הפריט אישר שקיבל את התשלום. הכול מוסדר.')).toBe('התשלום אושר. הכול מוסדר');
  });
  it('never shows the old fee wording', () => {
    expect(noteLine('השוכר שילם את דמי התפעול. פרטי הקשר זמינים עכשיו.')).toBe('שוריין. פרטי הקשר זמינים');
    expect(noteLine('בעל הפריט אישר. אפשר לשלם את מקדמת השירות.')).toBe('אושר! אפשר לשריין');
  });
  it('keeps the first sentence of an unknown text', () => {
    expect(noteLine('פריט חדש להשכרה בחיפה. כדאי לבדוק לפני שמישהו אחר יזמין.')).toBe('פריט חדש להשכרה בחיפה');
    expect(noteLine('בוזואים')).toBe('בוזואים');
  });
});
