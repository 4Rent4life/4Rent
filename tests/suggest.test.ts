// Search suggestions (lib/suggest.ts).
import { describe, expect, it } from 'vitest';
import { suggestTitles } from '@/lib/suggest';

const items = ['אוהל ל-4 אנשים', 'אוהל זוגי', 'מצלמת GoPro', 'שק שינה', 'אוהל זוגי', 'עגלת אוהל'].map(title => ({ title }));

describe('suggestTitles', () => {
  it('needs two letters', () => expect(suggestTitles('א', items)).toEqual([]));
  it('names that start with the text come first, shortest first, no repeats', () =>
    expect(suggestTitles('אוה', items)).toEqual(['אוהל זוגי', 'אוהל ל 4 אנשים'.replace('ל 4', 'ל-4'), 'עגלת אוהל']));
  it('matches a word inside the name', () => expect(suggestTitles('שינה', items)).toEqual(['שק שינה']));
  it('nothing when the text already is the name', () => expect(suggestTitles('שק שינה', items)).toEqual([]));
});
