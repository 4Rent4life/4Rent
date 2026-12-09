// Hebrew wording helpers (lib/hebrew.ts): counts read naturally.
import { describe, expect, it } from 'vitest';
import { itemsText } from '@/lib/hebrew';

describe('itemsText', () => {
  it('says "פריט אחד" for one', () => expect(itemsText(1)).toBe('פריט אחד'));
  it('uses the number otherwise', () => {
    expect(itemsText(0)).toBe('0 פריטים');
    expect(itemsText(12)).toBe('12 פריטים');
  });
});
