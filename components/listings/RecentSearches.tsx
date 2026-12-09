'use client';
// Under an empty search box while it has focus: "חיפושים אחרונים", the person's last searches
// (lib/store/useRecentSearches.ts). Tapping one searches again; ✕ removes one, "ניקוי" all.
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

export function RecentSearches({ show, onPick }: { show: boolean; onPick: (q: string) => void }) {
  const s = useStore();
  if (!show || !s.recent.length) return null;
  // pointer down must not take the focus from the search box (that would close the list first)
  const keep = (e: React.PointerEvent) => e.preventDefault();
  return (
    <div className="rs-box" role="group" aria-label="חיפושים אחרונים">
      <div className="rs-head">
        <b>חיפושים אחרונים</b>
        <button type="button" className="rs-clear" onPointerDown={keep} onClick={s.clearRecent}>ניקוי</button>
      </div>
      <ul className="rs-list">
        {s.recent.map(q => (
          <li key={q}>
            <button type="button" className="rs-pick" onPointerDown={keep} onClick={() => onPick(q)}>
              <Icon name="clock" /><span>{q}</span>
            </button>
            <button type="button" className="rs-del" aria-label={`הסרת ${q} מהחיפושים האחרונים`} onPointerDown={keep} onClick={() => s.removeRecent(q)}>
              <Icon name="x" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
