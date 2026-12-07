// Files a report about a listing, a person or a booking chat (public.report_content in the
// database: signed-in users only, at most 10 an hour, one open report per subject).
import { supabase } from '@/lib/items';

export type ReportTarget = 'item' | 'profile' | 'message';
export const REPORT_REASONS = [
  { id: 'misleading', label: 'מודעה מטעה' },
  { id: 'forbidden', label: 'פריט אסור' },
  { id: 'abusive', label: 'התנהגות פוגענית' },
  { id: 'other', label: 'אחר' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['id'];

/** Throws a Hebrew message for the visitor when the report could not be sent. */
export async function sendReport(type: ReportTarget, target: string, reason: ReportReason, details: string): Promise<void> {
  const c = supabase();
  if (!c) throw new Error('הדיווח לא זמין כרגע. נסו שוב מאוחר יותר.');
  const { error } = await c.rpc('report_content', { p_type: type, p_target: target, p_reason: reason, p_details: details.trim() || null });
  if (!error) return;
  // our own messages are Hebrew; anything else is a technical error
  throw new Error(/[א-ת]/.test(error.message) ? error.message : 'לא הצלחנו לשלוח את הדיווח. נסו שוב בעוד רגע.');
}
