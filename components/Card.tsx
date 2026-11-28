'use client';
import { CAT, UNIT_LABEL, type Item } from '@/lib/data';
import { kViews } from '@/lib/money';
import { demoPhoto } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

export function Card({ it, meta }: { it: Item; meta?: 'views' | 'reviews' }) {
  const s = useStore();
  const c = CAT[it.categoryId];
  const fav = !!s.user && s.favs.has(it.id);
  const openIt = () => s.open('item', it.id);
  const photo = demoPhoto(it.title, 400);
  return (
    <li className="rail-item">
      <article className="card" tabIndex={0} role="button" aria-label={`${it.title}, ${it.price} שקלים ${UNIT_LABEL[it.unit]}, ${it.city}`}
        onClick={openIt} onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); openIt(); } }}>
        <div className={`card-media ${c.media}${photo ? ' has-photo' : ''}`}>
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} srcSet={`${photo} 1x, ${demoPhoto(it.title, 800)} 2x`} alt="" loading="lazy" decoding="async" />
            : <Icon name={c.icon} />}
          <button className="fav" type="button" aria-label={`שמירת ${it.title}`} aria-pressed={fav}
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
            <span className="price">₪{it.price} <small>{UNIT_LABEL[it.unit]}</small></span>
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
