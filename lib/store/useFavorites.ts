'use client';
// "פריטים שאהבתי": the hearts. They live in the database (they follow the account to every
// device); the browser keeps a copy so the hearts show at once.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Account } from '../account';
import { addFav, loadFavs, removeFav } from '../bookings-client';
import { read, write } from './storage';
import type { ToastKind } from './useDialogs';

type Deps = {
  uid: string | null;
  userRef: RefObject<Account | null>;
  requireLogin: (action: () => void, message: string) => void;
  toast: (text: string, kind?: ToastKind) => void;
};

export function useFavorites({ uid, userRef, requireLogin, toast }: Deps) {
  const [favs, setFavs] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!uid) { setFavs(new Set()); return; }
    let alive = true;
    const local = [...new Set([...read<number[]>(`favs:${uid}`, []), ...read<number[]>('favs', [])])];
    setFavs(new Set(local));
    loadFavs().then(async db => {
      // hearts saved in this browser before favorites moved to the database
      const missing = local.filter(id => !db.includes(id));
      const moved = (await Promise.all(missing.map(id => addFav(id).then(() => id, () => null)))).filter((x): x is number => x !== null);
      try { localStorage.removeItem('4rent:favs'); } catch { /* private mode */ }
      const all = [...db, ...moved];
      write(`favs:${uid}`, all);
      if (alive) setFavs(new Set(all));
    }, () => { /* offline: keep the local copy */ });
    return () => { alive = false; };
  }, [uid]);

  const favsRef = useRef(favs);
  favsRef.current = favs;
  /** Heart / un-heart a listing (asks to sign in first). Shows at once, undone if saving fails. */
  const toggleFav = useCallback((id: number) => {
    requireLogin(() => {
      const me = userRef.current?.id;
      const next = new Set(favsRef.current);
      const added = !next.has(id);
      if (added) next.add(id); else next.delete(id);
      setFavs(next);
      if (me) write(`favs:${me}`, [...next]);
      toast(added ? 'נשמר בפריטים שאהבתי' : 'הוסר מהפריטים שאהבתי', added ? 'fav' : 'ok');
      (added ? addFav(id) : removeFav(id)).catch(() => {
        setFavs(cur => { const back = new Set(cur); if (added) back.delete(id); else back.add(id); if (me) write(`favs:${me}`, [...back]); return back; });
        toast('לא הצלחנו לשמור. נסו שוב', 'err');
      });
    }, 'כדי לשמור פריטים שאהבתם צריך להתחבר קודם.');
  }, [requireLogin, toast, userRef]);

  return { favs, toggleFav };
}
