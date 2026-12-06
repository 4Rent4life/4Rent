// Changing one of my listings after it was published ("עריכת פריט"): its details and the
// dates I'm not available (availability_blocks; renters see them crossed out in the calendar,
// and create_booking refuses them). RLS lets only the owner write either.
import { isoDay } from './booking';
import { supabase } from './items';
import { sampleMe } from './sample';

const sb = () => {
  const c = supabase();
  if (!c) throw new Error('השמירה לא זמינה כרגע. נסו שוב מאוחר יותר.');
  return c;
};

/** The cached pages refresh right away, so renters see the change. */
async function refreshSite() {
  const { data: { session } } = await sb().auth.getSession();
  if (session) fetch('/api/refresh', { method: 'POST', headers: { authorization: `Bearer ${session.access_token}` } }).catch(() => {});
}

export type ItemEdit = { title: string; description: string; price: number; unit: string; week: number | null; deposit: number | null };

/** Bookings already sent or approved keep the price they were made at. */
export async function updateItem(id: number, p: ItemEdit) {
  const { error } = await sb().from('items').update({
    title: p.title.trim(), description: p.description.trim(),
    price_agorot: Math.round(p.price * 100), price_unit: p.unit,
    week_price_agorot: p.unit === 'day' && p.week ? Math.round(p.week * 100) : null,
    deposit_agorot: p.deposit ? Math.round(p.deposit * 100) : null,
  }).eq('id', id);
  if (error) throw new Error('לא הצלחנו לשמור את השינויים. נסו שוב.');
  await refreshSite();
}

/** A blocked stretch: first and last day included (the DB keeps [first, last + 1)). */
export type Block = { id: number; first: string; last: string };

const dayBefore = (d: string) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() - 1); return isoDay(x); };
const dayAfter = (d: string) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + 1); return isoDay(x); };

/** My blocked dates for one item that have not ended yet, soonest first. */
export async function loadBlocks(itemId: number): Promise<Block[]> {
  if (sampleMe()) return [];
  const { data, error } = await sb().from('availability_blocks').select('id, during').eq('item_id', itemId);
  if (error) throw new Error('לא הצלחנו לטעון את התאריכים החסומים.');
  const today = isoDay(new Date());
  return (data ?? []).map(r => {
    const [a, b] = String(r.during).slice(1, -1).split(',');
    return { id: r.id as number, first: a, last: dayBefore(b) };
  }).filter(b => b.last >= today).sort((x, y) => x.first.localeCompare(y.first));
}

export async function addBlock(itemId: number, first: string, last: string) {
  const { error } = await sb().from('availability_blocks').insert({ item_id: itemId, during: `[${first},${dayAfter(last)})` });
  if (error) throw new Error('לא הצלחנו לחסום את התאריכים. נסו שוב.');
  await refreshSite();
}

export async function removeBlock(id: number) {
  const { error } = await sb().from('availability_blocks').delete().eq('id', id);
  if (error) throw new Error('לא הצלחנו לשחרר את התאריכים. נסו שוב.');
  await refreshSite();
}
