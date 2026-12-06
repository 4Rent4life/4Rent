'use client';
// Under a search field: up to three names of items on the site that fit what was typed, in one
// row like a phone keyboard's suggestions. Tapping one searches for it.
import { useMemo } from 'react';
import { suggestTitles } from '@/lib/suggest';
import { useStore } from '@/lib/store';

export function TitleSuggest({ text, onPick }: { text: string; onPick: (title: string) => void }) {
  const s = useStore();
  const list = useMemo(() => suggestTitles(text, s.items), [text, s.items]);
  if (!list.length) return null;
  return (
    <div className="suggest" role="group" aria-label="הצעות לחיפוש">
      {list.map(t => (
        <button key={t} type="button" onPointerDown={e => e.preventDefault()} onClick={() => onPick(t)}>{t}</button>
      ))}
    </div>
  );
}
