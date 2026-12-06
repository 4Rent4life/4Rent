// The username-change code: six digits, tied to the account and the new name, valid for
// the current and the previous 10-minute window only.
import { describe, expect, it } from 'vitest';
import { WINDOW_MS, codeIsRight, makeCode } from '@/lib/username-code';

const KEY = 'test-key', T = 1_800_000_000_000;

describe('username change code', () => {
  it('is six digits and the same inside a window', () => {
    const c = makeCode(KEY, 'u1', 'new.name', T);
    expect(c).toMatch(/^\d{6}$/);
    expect(makeCode(KEY, 'u1', 'new.name', T + 1000)).toBe(c);
  });
  it('only works for the same account and the same new name', () => {
    const c = makeCode(KEY, 'u1', 'new.name', T);
    expect(codeIsRight(KEY, 'u1', 'new.name', c, T)).toBe(true);
    expect(codeIsRight(KEY, 'u2', 'new.name', c, T)).toBe(false);
    expect(codeIsRight(KEY, 'u1', 'other.name', c, T)).toBe(false);
    expect(codeIsRight('other-key', 'u1', 'new.name', c, T)).toBe(false);
  });
  it('lasts the rest of its window and the next one, then expires', () => {
    const c = makeCode(KEY, 'u1', 'new.name', T);
    expect(codeIsRight(KEY, 'u1', 'new.name', c, T + WINDOW_MS)).toBe(true);
    expect(codeIsRight(KEY, 'u1', 'new.name', c, T + 2 * WINDOW_MS + 1)).toBe(false);
  });
  it('refuses wrong or malformed codes', () => {
    expect(codeIsRight(KEY, 'u1', 'new.name', '000000x', T)).toBe(false);
    expect(codeIsRight(KEY, 'u1', 'new.name', '', T)).toBe(false);
  });
});
