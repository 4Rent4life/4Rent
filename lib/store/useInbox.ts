'use client';
// The bell (notifications), the unread chat count and finished rentals I have not rated yet
// (they stay in the bell until rated), plus my bookings for the event popups. Kept live while
// signed in.
import { useCallback, useEffect, useState } from 'react';
import type { BookingRow } from '../booking';
import { markNotesRead, myBookings, myNotes, watchMine, type Note } from '../bookings-client';

const RATE_DAYS = 30;   // after this a finished rental stops asking for a rating

export function useInbox(uid: string | null) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [chatUnread, setChatUnread] = useState(0);   // unread chat messages over all my bookings
  const [bookings, setBookings] = useState<BookingRow[] | null>(null);

  const refreshInbox = useCallback(async () => {
    if (!uid) { setNotes([]); setChatUnread(0); setBookings(null); return; }
    try {
      const [n, b] = await Promise.all([myNotes(), myBookings()]);
      setNotes(n); setBookings(b);
      setChatUnread(b.filter(r => r.status !== 'requested').reduce((a, r) => a + r.unread, 0));
    } catch { /* offline: keep what we have */ }
  }, [uid]);

  useEffect(() => {
    if (!uid) { setNotes([]); setChatUnread(0); setBookings(null); return; }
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

  const rateDue = (bookings ?? []).filter(b => b.status === 'completed' && !b.i_reviewed && b.completed_at
    && Date.now() - Date.parse(b.completed_at) < RATE_DAYS * 864e5);

  return { notes, unreadNotes, seenNotes, markNotesSeen, chatUnread, refreshInbox, bookings, rateDue };
}
