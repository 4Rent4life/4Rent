// Handover and return documentation (migration 24): the checklist texts, the rental terms,
// and loading / sending / answering the reports. Each side documents on their own phone:
// photos (lib/handover-queue.ts keeps them in the browser until they are uploaded), the
// checklist, an optional note, then "send". The other side answers the sent report; when both
// did, the booking moves on. 24 hours after the last report, missing answers become "no_answer".
import { supabase } from './items';
import { sampleMe } from './sample';
import type { BookingRow } from './booking';

export type Stage = 'pickup' | 'return';
export type Side = 'owner' | 'renter';
export type Answer = 'approved' | 'disputed' | 'no_answer';
export type Report = {
  stage: Stage; side: Side; user_id: string; checks: string[]; note: string | null; no_media: boolean;
  outcome: 'ok' | 'issue' | null; submitted_at: string; answer: Answer | null; answer_note: string | null; answered_at: string | null;
};

/** At most this many per side and stage (the database enforces it too). */
export const MAX_PHOTOS = 5, MAX_VIDEOS = 1, VIDEO_SECONDS = 60;

/** The checklist lines, in order; keys match handover_required_checks() in the database. */
export function checklist(stage: Stage, side: Side, noMedia: boolean): { key: string; text: string; hint?: string }[] {
  const photos = noMedia ? [] : [{ key: 'photos', text: stage === 'pickup'
    ? 'צילמתי את הפריט מכל הצדדים, כולל שריטות או פגמים שכבר קיימים'
    : 'צילמתי את הפריט כמו שהוא עכשיו' }];
  if (stage === 'pickup') return [...photos,
    { key: 'works', text: 'בדקנו יחד שהפריט שלם ועובד', hint: 'הפעילו אותו מול שניכם, אם אפשר.' },
    { key: 'parts', text: 'כל האביזרים והחלקים שסיכמנו נמסרו' },
    { key: 'return_plan', text: 'סיכמנו מתי ואיפה מחזירים את הפריט' }];
  if (side === 'owner') return [...photos,
    { key: 'compared', text: 'השוויתי את הפריט לתיעוד מהמסירה' },
    { key: 'parts_counted', text: 'בדקתי שכל האביזרים והחלקים חזרו' }];
  return [...photos,
    { key: 'handed_back', text: 'החזרתי את הפריט לבעליו' },
    { key: 'parts_back', text: 'החזרתי את כל מה שקיבלתי, ואם משהו חסר כתבתי את זה בהערות' }];
}

/** The rental terms both sides accept: the renter with the request, the owner with the approval. */
export const TERMS = [
  { title: 'מצב הפריט במסירה', text: 'מה שמתועד בצילומים במסירה ובמודעה הוא נקודת הייחוס למצב הפריט.' },
  { title: 'בלאי סביר', text: 'סימני שימוש רגילים, שלא פוגעים בתפקוד או במראה של הפריט, אינם נזק.' },
  { title: 'נזק, תקלה או חוסר', text: 'כל מה שמעבר לבלאי סביר מסוכם ישירות בין השוכר לבעל הפריט, על סמך התיעוד וההסכמות ביניהם.' },
];
export const TERMS_NOTE = '4Rent מספקת את הפלטפורמה ואת הכלים לתיעוד בזמן אמת, ואינה משמשת בוררת, אינה מכריעה במחלוקות ואינה גובה פיצויים או קנסות מטעמה.';

const sb = () => {
  const c = supabase();
  if (!c) throw new Error('השירות לא זמין כרגע. נסו שוב מאוחר יותר.');
  return c;
};

/** Which stage is open for documenting now (null when none). */
export function openStage(b: BookingRow, today: string): Stage | null {
  if (b.status === 'paid' && b.first_day.slice(0, 10) <= today) return 'pickup';
  if (b.status === 'picked_up') return 'return';
  return null;
}

export async function loadReports(id: number): Promise<Report[]> {
  if (sampleMe()) return [];
  const { data, error } = await sb().from('handover_reports')
    .select('stage, side, user_id, checks, note, no_media, outcome, submitted_at, answer, answer_note, answered_at').eq('booking_id', id);
  if (error) throw new Error('לא הצלחנו לטעון את התיעוד. נסו לרענן.');
  return (data ?? []) as Report[];
}

const rpc = async (fn: string, args: Record<string, unknown>) => {
  const { error } = await sb().rpc(fn, args);
  if (error) throw new Error(error.message || 'התיעוד לא נשמר, כנראה בגלל חיבור לא יציב. בדקו את החיבור ונסו שוב.');
};

export const submitReport = (id: number, stage: Stage, r: { checks: string[]; note: string; noMedia: boolean; outcome: 'ok' | 'issue' | null }) =>
  rpc('submit_handover', { p_booking_id: id, p_stage: stage, p_checks: r.checks, p_note: r.note || null, p_no_media: r.noMedia, p_outcome: r.outcome });

export const answerReport = (id: number, stage: Stage, answer: 'approved' | 'disputed', note?: string) =>
  rpc('answer_handover', { p_booking_id: id, p_stage: stage, p_answer: answer, p_note: note || null });

export const reopenReport = (id: number, stage: Stage) => rpc('reopen_handover', { p_booking_id: id, p_stage: stage });

/** When a sent report moves on by itself if nobody answers (24 hours after the last one sent). */
export function autoAt(reports: Report[], stage: Stage): Date | null {
  const sent = reports.filter(r => r.stage === stage);
  if (!sent.length) return null;
  return new Date(Math.max(...sent.map(r => +new Date(r.submitted_at))) + 24 * 36e5);
}
