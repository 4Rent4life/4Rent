'use client';
// "קטגוריות וחיפושים שאהבתי" at the top of /account/favorites: the categories and searched words
// the user asked to be alerted about ("קבלו התראה כשיתפרסם פריט מתאים"). Every new listing that
// fits one sends a bell + an email until it is removed here.
import { useCallback, useEffect, useState } from 'react';
import { CAT, REGIONS } from '@/lib/data';
import { supabase } from '@/lib/items';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

type Row = { id: number; q: string; category_id: string | null; region_id: string | null };
const labelOf = (r: Row) => (r.q ? `״${r.q}״` : CAT[r.category_id ?? '']?.label ?? '');

export function FavoriteCategories() {
  const s = useStore();
  const [rows, setRows] = useState<Row[]>([]);
  const load = useCallback(() => {
    supabase()?.from('search_alerts').select('id, q, category_id, region_id').order('created_at')
      .then(({ data }) => setRows((data ?? []) as Row[]), () => {});
  }, []);
  useEffect(() => { if (s.user) load(); }, [s.user, load]);

  const remove = async (r: Row) => {
    setRows(x => x.filter(y => y.id !== r.id));
    const { error } = await supabase()!.from('search_alerts').delete().eq('id', r.id);
    if (error) { s.toast('ההסרה לא הצליחה. נסו שוב', 'err'); load(); return; }
    s.toast('הקטגוריה הוסרה. לא תקבלו עליה התראות');
  };

  if (!rows.length) return null;
  return (
    <section className="fcat" aria-labelledby="fcatTitle">
      <h2 id="fcatTitle">קטגוריות וחיפושים שאהבתי</h2>
      <p className="hint-sm">על כל פריט חדש שמתאים לאחד מהם תקבלו התראה באתר ובמייל. להפסקה, מסירים אותו מכאן.</p>
      <ul className="fcat-list">
        {rows.map(r => {
          const place = REGIONS.find(g => g.id === r.region_id)?.label;
          return (
            <li key={r.id} className="fcat-item">
              <span className="fcat-name"><Icon name="bell" />{labelOf(r)}{place ? ` · ${place}` : ''}</span>
              <button type="button" className="fcat-del" onClick={() => remove(r)} aria-label={`הסרת ${labelOf(r)} מהמועדפים`}>הסרה</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
