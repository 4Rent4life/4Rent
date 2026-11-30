'use client';
import { CAT, UNIT_LABEL, type Item } from '@/lib/data';
import { ils, kViews } from '@/lib/money';
import { itemPhoto } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

// clone: a copy in an endless carousel, hidden from screen readers and skipped by Tab
export function Card({ it, meta, clone, copyMark }: { it: Item; meta?: 'views' | 'reviews'; clone?: boolean; copyMark?: number }) {
  const s = useStore();
  const c = CAT[it.categoryId];
  const fav = !!s.user && s.favs.has(it.id);
  const openIt = () => s.openItem(it.id);
  const photo = itemPhoto(it, 400);
  const photo2x = itemPhoto(it, 800);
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
            {it.ownerVerified && <span className="badge ok"><Icon name="shield" />מאומת</span>}
            {it.fast && <span className="badge fast"><Icon name="clock" />עונה תוך שעה</span>}
          </div>
        </div>
        <div className="card-body">
          <h3 className="card-title">{it.title}</h3>
          <div className="card-meta"><Icon name="pin" />{it.city} · {it.ownerFirstName}</div>
          <div className="card-foot">
            <span className="price">{ils(it.price)} <small>{UNIT_LABEL[it.unit]}</small></span>
            <span className="rating">
              {it.rating !== null && <><Icon name="star" />{it.rating.toFixed(1)}</>}
              {meta === 'views' && <small><Icon name="eye" />{kViews(it.views)} צפיות</small>}
              {meta === 'reviews' && <small>{it.reviews} דירוגים</small>}
            </span>
          </div>
        </div>
      </article>
    </li>
  );
}
