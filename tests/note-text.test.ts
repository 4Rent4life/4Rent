// The bell's one-line texts (lib/note-text.ts): known database texts get their short line,
// old wording never shows, anything else keeps only its first sentence. The last block reads
// every notification text in supabase/migrations, so a new one fails until it has a short line.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { noteLine, noteTitle } from '@/lib/note-text';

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
    expect(noteLine('משהו חדש קרה. כדאי לבדוק.')).toBe('משהו חדש קרה');
    expect(noteLine('בוזואים')).toBe('בוזואים');
  });
  it('a saved-search alert shows the item name as the title and why in the line', () => {
    expect(noteTitle('התפרסם פריט שחיפשת: מגלשי סקי')).toBe('מגלשי סקי');
    expect(noteTitle('אוהל משפחתי')).toBe('אוהל משפחתי');
    expect(noteLine('פריט חדש להשכרה בחיפה. כדאי לבדוק לפני שמישהו אחר יזמין.')).toBe('פריט שחיפשת, בחיפה');
  });
});

// Guard: every notification text a migration writes must come out as one short line in the
// bell. A new text in a migration fails here until it gets its short line in lib/note-text.ts.
const MAX = 28;
function migrationTexts(): string[] {
  const dir = path.join(process.cwd(), 'supabase', 'migrations');
  const out = new Set<string>();
  for (const f of fs.readdirSync(dir)) {
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const call of sql.split('notify_user(').slice(1)) {
      const args = call.slice(0, call.indexOf(');') + 1);
      for (const m of args.matchAll(/'([^']*[א-ת][^']*\.)'/g)) out.add(m[1]);
    }
  }
  return [...out];
}

describe('every notification text in the database is one short line', () => {
  const texts = migrationTexts();
  it('finds the texts', () => expect(texts.length).toBeGreaterThan(10));
  it.each(texts)('%s', t => expect(noteLine(t).length).toBeLessThanOrEqual(MAX));
});
