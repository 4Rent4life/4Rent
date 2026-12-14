'use client';
// One listing card (photo with heart and badges; title, stars, place, price), used in the carousels and the results grid.
import { CAT, UNIT_LABEL, type Item } from '@/lib/data';
import { ils, kViews } from '@/lib/money';
import { itemPhoto } from '@/lib/photos';
import { shownRating } from '@/lib/rating';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { StarRating } from '@/components/ui/StarRating';

// clone: a copy in an endless carousel, hidden from screen readers and skipped by Tab
export function Card({ it, meta, clone, copyMark }: { it: Item; meta?: 'views' | 'reviews'; clone?: boolean; copyMark?: number }) {
  const s = useStore();
  const c = CAT[it.categoryId];
  const fav = !!s.user && s.favs.has(it.id);
  const openIt = () => s.openItem(it.id);
  const shown = shownRating(it);
  const photo = itemPhoto(it, 400);
  const photo2x = itemPhoto(it, 800);
  // one line of social proof, the strongest that's true
  const proof = it.rentals30 && it.rentals30 > 0 ? { ic: 'key', t: it.rentals30 === 1 ? 'הושכר החודש' : `הושכר ${it.rentals30} פעמים החודש` }
    : it.viewsWeek && it.viewsWeek >= 5 ? { ic: 'eye', t: `נצפה ${it.viewsWeek} פעמים השבוע` }
    : s.weekendFree?.has(it.id) ? { ic: 'check', t: 'פנוי בסופ״ש הקרוב' } : null;
  return (
    <li className="rail-item" data-copy={copyMark} aria-hidden={clone || undefined}>
      <article className="card" tabIndex={clone ? -1 : 0} role="button" aria-label={`${it.title}, ${ils(it.price)} ${UNIT_LABEL[it.unit]}, ${it.city}`}
        onClick={openIt} onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); openIt(); } }}>
        <div className={`card-media ${c.media}${photo ? ' has-photo' : ''}`}>
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} srcSet={photo2x !== photo ? `${photo} 1x, ${photo2x} 2x` : undefined} alt="" loading="lazy" decoding="async" />
            : <Icon name={c.icon} />}
          <button className="fav" type="button" tabIndex={clone ? -1 : undefined} aria-label={`שמירת ${it.title}`} aria-pressed={fav}
            onClick={e => { e.stopPropagation(); s.toggleFav(it.id); }}><Icon name="heart" /></button>
          <div className="badges">
            {it.fast && <span className="badge fast"><Icon name="clock" />בדרך כלל עונה תוך שעה</span>}
          </div>
        </div>
        <div className="card-body">
          <h3 className="card-title" title={it.title}>{it.title}</h3>
          <div className="card-stars">
            {shown
              ? <><StarRating score={Number(shown.score)} /><b>{shown.score}</b>{meta !== 'reviews' && <span className="rating-n">({shown.n})</span>}</>
              : <span className="rating-new">חדש</span>}
          </div>
          <div className="card-meta"><Icon name="pin" /><span>{it.city} · {it.ownerFirstName}</span></div>
          {proof && <div className={`card-proof p-${proof.ic}`}><Icon name={proof.ic} />{proof.t}</div>}
          <div className="card-foot">
            <span className="price">{ils(it.price)} <small>{UNIT_LABEL[it.unit]}</small></span>
            {meta && <span className="rating">
              {meta === 'views' && <small><Icon name="eye" />{it.views === 1 ? 'צפייה אחת' : `${kViews(it.views)} צפיות`}</small>}
              {meta === 'reviews' && <small>{it.reviews} דירוגים</small>}
            </span>}
          </div>
        </div>
      </article>
    </li>
  );
}
