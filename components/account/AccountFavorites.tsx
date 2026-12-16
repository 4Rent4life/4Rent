'use client';
// /account/favorites: "פריטים שאהבתי": the liked items first, then the liked categories and searches.
import Link from 'next/link';
import { useStore } from '@/lib/store';
import { Card } from '@/components/listings/Card';
import { Icon } from '@/components/ui/Icon';
import { FavoriteCategories } from './FavoriteCategories';

// ---------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------
export function AccountFavorites() {
  const s = useStore();
  const list = s.items.filter(i => s.favs.has(i.id));
  const gone = s.favs.size - list.length;
  return (
    <>
      <div className="bk-head"><h1>פריטים שאהבתי</h1></div>
      {/* the liked items always come first; the liked categories and searches go under them (Omri, 16.12) */}
      {list.length ? (
        <>
          <ul className="results-grid acc-favs">{list.map(it => <Card key={it.id} it={it} />)}</ul>
          {gone > 0 && <p className="hint-sm acc-gone">{gone === 1 ? 'פריט אחד ששמרת כבר לא זמין באתר.' : `${gone} פריטים ששמרת כבר לא זמינים באתר.`}</p>}
        </>
      ) : (
        <div className="bk-empty">
          <span className="bk-empty-ic"><Icon name="heart" /></span>
          <h2>{gone > 0 ? 'הפריטים ששמרת כבר לא זמינים' : 'עוד לא שמרת פריטים'}</h2>
          <p>לחיצה על הלב בכרטיס של פריט שומרת אותו כאן, בכל מכשיר שתתחברו ממנו.</p>
          <Link href="/#items" className="btn-primary"><Icon name="search" />לחיפוש פריטים</Link>
        </div>
      )}
      <FavoriteCategories />
    </>
  );
}
