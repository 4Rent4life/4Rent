'use client';
// The signed-in account (Supabase keeps the session in this browser), the profile photo,
// and "sign in first, then do it" (requireLogin).
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { loadAccount, removeProfilePhoto, setProfilePhoto, signOut, type Account } from '../account';
import type { Item } from '../data';
import { supabase } from '../items';
import type { Dialogs } from './useDialogs';

type Deps = {
  setItems: Dispatch<SetStateAction<Item[]>>;    // my own listings show my new photo / name at once
  open: <K extends keyof Dialogs>(k: K, v: Dialogs[K]) => void;
};

export function useAccount({ setItems, open }: Deps) {
  const [user, setUser] = useState<Account | null>(null);
  const [authReady, setAuthReady] = useState(false);   // the first account check finished
  // the action waiting for the visitor to sign in (or to finish a Google sign-up)
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    const c = supabase();
    if (!c) { setAuthReady(true); return; }
    let alive = true;
    // a sign-in event that arrives while the first check is still running would repeat the same queries
    let running = false;
    const refresh = () => {
      if (running) return;
      running = true;
      loadAccount().then(a => { if (alive) setUser(a); }, () => { if (alive) setUser(null); })
        .finally(() => { running = false; if (alive) setAuthReady(true); });
    };
    refresh();
    const { data } = c.auth.onAuthStateChange(ev => {
      if (ev === 'SIGNED_OUT') setUser(null);
      else if (ev === 'SIGNED_IN' || ev === 'USER_UPDATED') setTimeout(refresh, 0);   // not inside the auth callback
    });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);

  // profile photo: stored in Supabase, so every visitor sees it on the owner's listings and profile
  const userRef = useRef(user);
  userRef.current = user;
  const setAvatar = useCallback(async (photo: Blob | undefined) => {
    const u = userRef.current;
    if (!u) return;
    let next: { path?: string; url?: string } = {};
    if (photo) next = await setProfilePhoto(u.id, photo, u.avatarPath);
    else await removeProfilePhoto(u.id, u.avatarPath);
    setUser(cur => (cur ? { ...cur, avatar: next.url, avatarPath: next.path } : cur));
    setItems(list => list.map(it => (it.ownerId === u.id ? { ...it, ownerAvatar: next.url } : it)));
  }, [setItems]);

  const logout = useCallback(async () => { await signOut(); setUser(null); }, []);

  const refreshUser = useCallback(async () => {
    const a = await loadAccount();
    setUser(a);
    // a changed first name shows on my own listings at once (other visitors get it from the
    // rebuilt pages; chats and profiles read the name live from the database)
    if (a) setItems(list => list.map(it => (it.ownerId === a.id && it.ownerFirstName !== a.first ? { ...it, ownerFirstName: a.first } : it)));
  }, [setItems]);

  /** Runs `action` now when signed in; otherwise asks to sign in (with `message`) and runs it after. */
  const requireLogin = useCallback((action: () => void, message: string) => {
    if (user && !user.needsSetup) return action();
    pending.current = action;
    if (!user) open('gate', message);   // a Google account still finishing sign-up: runs after it
  }, [user, open]);
  /** Called once the visitor signed in: runs the waiting action. */
  const runPending = useCallback(() => {
    const a = pending.current; pending.current = null;
    if (a) setTimeout(a, 150);
  }, []);
  const dropPending = useCallback(() => { pending.current = null; }, []);

  return { user, authReady, userRef, setAvatar, logout, refreshUser, requireLogin, runPending, dropPending };
}
