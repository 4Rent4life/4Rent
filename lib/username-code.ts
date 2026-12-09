// The 6-digit code that confirms a username change (personal area). Nothing is stored: the code
// is computed from the account, the new username and the current 10-minute window with a secret
// key, so it is only valid for that account and that exact new name, for 10–20 minutes.
// Wrong guesses are limited by the routes (lib/server.ts `limited`).
import { createHmac, timingSafeEqual } from 'node:crypto';

export const WINDOW_MS = 10 * 60e3;

const codeFor = (key: string, uid: string, name: string, window: number) =>
  String(createHmac('sha256', key).update(`username|${uid}|${name}|${window}`).digest().readUInt32BE(0) % 1_000_000).padStart(6, '0');

export const makeCode = (key: string, uid: string, name: string, now = Date.now()) =>
  codeFor(key, uid, name, Math.floor(now / WINDOW_MS));

export function codeIsRight(key: string, uid: string, name: string, given: string, now = Date.now()): boolean {
  const w = Math.floor(now / WINDOW_MS), g = Buffer.from(given.trim());
  return [w, w - 1].some(x => {
    const right = Buffer.from(codeFor(key, uid, name, x));
    return right.length === g.length && timingSafeEqual(right, g);
  });
}
