'use client';
// Which site-wide dialog is open (guide, sign-in, publish, ...) and the toast message.
import { useCallback, useState } from 'react';

export type GuideTab = 'steps' | 'trust' | 'owners';
export type AuthView = 'in' | 'up' | 'reset';
export type LegalDoc = 'terms' | 'privacy' | 'access' | 'contact';

export type Dialogs = {
  guide: GuideTab | null;
  auth: AuthView | null;
  gate: string | null;          // "please sign in first": the message to show
  panel: 'favs' | 'notes' | null;
  publish: boolean;
  legal: LegalDoc | null;
  share: number | null;         // id of the item being shared
};
const NO_DIALOGS: Dialogs = { guide: null, auth: null, gate: null, panel: null, publish: false, legal: null, share: null };

/** done (check), saved to favourites (heart), something failed (x). */
export type ToastKind = 'ok' | 'fav' | 'err';

export function useDialogs() {
  const [dialogs, setDialogs] = useState<Dialogs>(NO_DIALOGS);
  const [toastMsg, setToastMsg] = useState<{ text: string; kind: ToastKind; n: number } | null>(null);

  /** Opens (or, with null/false, closes) one dialog. */
  const open = useCallback(<K extends keyof Dialogs>(k: K, v: Dialogs[K]) => setDialogs(d => ({ ...d, [k]: v })), []);
  const closeAll = useCallback(() => setDialogs(NO_DIALOGS), []);
  /** Shows a one-line message at the bottom; `n` changes every time so the same text shows again. */
  const toast = useCallback((text: string, kind: ToastKind = 'ok') => setToastMsg(t => ({ text, kind, n: (t?.n ?? 0) + 1 })), []);

  return { dialogs, open, closeAll, toast, toastMsg };
}
