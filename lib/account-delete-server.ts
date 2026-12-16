// Deleting, restoring and erasing accounts (server only). The work itself is done by the
// database functions of migration 35; each returns here as a Hebrew error text or null.
import 'server-only';
import type { admin } from './server';

type A = NonNullable<ReturnType<typeof admin>>;

async function run(a: A, fn: 'delete_account' | 'restore_account', id: string): Promise<string | null> {
  const { error } = await a.rpc(fn, { p_user: id });
  if (!error) return null;
  // our own refusals are written in Hebrew; anything else is a fault
  if (/[א-ת]/.test(error.message)) return error.message;
  console.error(fn, error.message);
  return 'משהו השתבש. נסו שוב.';
}

export const deleteAccount = (a: A, id: string) => run(a, 'delete_account', id);
export const restoreAccount = (a: A, id: string) => run(a, 'restore_account', id);

/** Personal details of a deleted account, profile photo file included. */
export async function eraseAccount(a: A, id: string): Promise<string | null> {
  const { data, error } = await a.rpc('erase_account', { p_user: id });
  if (error) return /[א-ת]/.test(error.message) ? error.message : 'מחיקת הפרטים נכשלה';
  if (typeof data === 'string' && data) await a.storage.from('avatars').remove([data]);
  return null;
}
