'use client';
// The bell (notifications) and the unread chat count, kept live while signed in.
import { useCallback, useEffect, useState } from 'react';
import { markNotesRead, myBookings, myNotes, watchMine, type Note } from '../bookings-client';

export function useInbox(uid: string | null) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [chatUnread, setChatUnread] = useState(0);   // unread chat messages over all my bookings

  const refreshInbox = useCallback(async () => {
    if (!uid) { setNotes([]); setChatUnread(0); return; }
    try {
      const [n, b] = await Promise.all([myNotes(), myBookings()]);
      setNotes(n);
      setChatUnread(b.filter(r => r.status !== 'requested').reduce((a, r) => a + r.unread, 0));
    } catch { /* offline: keep what we have */ }
  }, [uid]);

  useEffect(() => {
    if (!uid) { setNotes([]); setChatUnread(0); return; }
    refreshInbox();
    return watchMine(uid, refreshInbox);
  }, [uid, refreshInbox]);

  const unreadNotes = notes.filter(n => !n.read_at).length;
  const seenNotes = unreadNotes === 0;
  /** Opening the bell marks every notification read. */
  const markNotesSeen = useCallback(() => {
    setNotes(list => list.map(n => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
    markNotesRead().catch(() => {});
  }, []);

  return { notes, unreadNotes, seenNotes, markNotesSeen, chatUnread, refreshInbox };
}
