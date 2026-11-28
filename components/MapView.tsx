'use client';
// Map of the search results: OpenStreetMap tiles via Leaflet, price pins,
// the user's location as a blue dot with distance rings, and a list by distance.
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { CAT, CITY, REGIONS, UNIT_LABEL, type Item } from '@/lib/data';
import { inIsrael, km, kmText, type LatLon } from '@/lib/geo';
import { demoPhoto } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { Icon } from './Icon';

const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

function fallbackUser(region: string, place: LatLon | null): LatLon {
  const near = (c: LatLon): LatLon => [c[0] + 0.006, c[1] + 0.012];
  if (place) return place;
  if (region.startsWith('c:') && CITY[region.slice(2)]) return near(CITY[region.slice(2)]);
  if (region.startsWith('r:')) return near(CITY[REGIONS.find(r => r.id === region.slice(2))!.cities[0]]);
  return [32.075, 34.8];
}

// Ask the browser once per visit; fall back to an estimate when refused.
let askedLocation = false;
let knownLocation: LatLon | null = null;
function useUserLocation(region: string, place: LatLon | null) {
  const [exact, setExact] = useState<LatLon | null>(knownLocation);
  useEffect(() => {
    if (askedLocation || !navigator.geolocation) return;
    askedLocation = true;
    navigator.geolocation.getCurrentPosition(p => {
      const ll: LatLon = [p.coords.latitude, p.coords.longitude];
      if (inIsrael(ll)) { knownLocation = ll; setExact(ll); }
    }, () => { /* refused or unavailable: keep the estimate */ }, { timeout: 5000, maximumAge: 600000 });
  }, []);
  // a chosen locality wins over the device location: that's where they're looking
  return { user: place ?? exact ?? fallbackUser(region, null), exact: !place && !!exact, place: !!place };
}

function FitBounds({ points, reset }: { points: LatLon[]; reset: number }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    map.fitBounds(L.latLngBounds(points).pad(0.15), { maxZoom: 14, animate: false });
  }, [map, points, reset]);
  return null;
}

function ZoomControls({ onReset }: { onReset: () => void }) {
  const map = useMap();
  return (
    <div className="map-ctrl">
      <button type="button" className="map-btn" aria-label="התקרבות" onClick={() => map.zoomIn()}><Icon name="plus" /></button>
      <button type="button" className="map-btn" aria-label="התרחקות" onClick={() => map.zoomOut()}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14" /></svg>
      </button>
      <button type="button" className="map-btn" aria-label="חזרה לכל התוצאות" onClick={onReset}><Icon name="locate" /></button>
    </div>
  );
}

function CloseOnMapClick({ onClose }: { onClose: () => void }) {
  useMapEvents({ click: onClose });
  return null;
}

export default function MapView({ pool, region, near }: { pool: Item[]; region: string; near: LatLon | null }) {
  const s = useStore();
  const { user, exact, place } = useUserLocation(region, near);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [reset, setReset] = useState(0);

  const withDist = useMemo(() => pool.map(it => ({ it, d: km(user, [it.lat, it.lon]) })).sort((a, b) => a.d - b.d), [pool, user]);

  // what to show: the region asked for (or the nearest results), the results, and the user
  const points = useMemo<LatLon[]>(() => {
    let p: LatLon[] = withDist.map(x => [x.it.lat, x.it.lon]);
    if (region.startsWith('r:')) p = p.concat(REGIONS.find(r => r.id === region.slice(2))!.cities.map(c => CITY[c]));
    if (!region) p = p.slice(0, 8);
    return [...p, user];
  }, [withDist, region, user]);

  const sel = withDist.find(x => x.it.id === selected);
  const from = place ? `מ${region.slice(2)}` : 'ממך';
  const selPhoto = sel ? demoPhoto(sel.it.title, 320) : null;
  const selFav = !!sel && !!s.user && s.favs.has(sel.it.id);

  return (
    <div className="map-wrap">
      <div className="map" role="region" aria-label="מפת התוצאות">
        <MapContainer center={user} zoom={12} zoomControl={false} style={{ direction: 'ltr' }} attributionControl>
          <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} className="tiles-soft"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
          <FitBounds points={points} reset={reset} />
          <CloseOnMapClick onClose={() => setSelected(null)} />
          <ZoomControls onReset={() => { setSelected(null); setReset(n => n + 1); }} />

          {withDist.map(({ it }) => (
            <Marker key={it.id} position={[it.lat, it.lon]} keyboard
              title={`${it.title}, ₪${it.price} ${UNIT_LABEL[it.unit]}`}
              zIndexOffset={selected === it.id ? 1000 : hovered === it.id ? 500 : 0}
              eventHandlers={{ click: () => setSelected(it.id) }}
              icon={L.divIcon({
                className: 'pin-icon', iconSize: [0, 0],
                html: `<span class="pin${selected === it.id ? ' is-on' : ''}${hovered === it.id ? ' is-hover' : ''}"><b>₪${it.price}</b></span>`,
              })} />
          ))}

          <Marker position={user} interactive={false} keyboard={false} zIndexOffset={2000}
            icon={L.divIcon({ className: 'me-icon', iconSize: [0, 0],
              html: `<span class="me" style="transform:translate(-50%,-10px)"><span class="me-dot"></span><span class="me-label">${esc(place ? region.slice(2) : exact ? 'את/ה כאן' : 'מיקום משוער שלך')}</span></span>` })} />
        </MapContainer>

        {sel && (
          <div className="map-pop" role="group" aria-label={sel.it.title}>
            <button type="button" className={`pop-media ${CAT[sel.it.categoryId].media}`} aria-label={`לפרטים על ${sel.it.title}`} onClick={() => s.open('item', sel.it.id)}>
              {selPhoto
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={selPhoto} alt="" />
                : <Icon name={CAT[sel.it.categoryId].icon} />}
            </button>
            <button type="button" className="pop-close" aria-label="סגירה" onClick={() => setSelected(null)}><Icon name="x" /></button>
            <div className="pop-txt" onClick={() => s.open('item', sel.it.id)}>
              <b>{sel.it.title}</b>
              <span>{sel.it.city} · {sel.it.ownerFirstName}</span>
              <span>{kmText(sel.d)} {from}</span>
              <span className="pop-foot">
                <span className="pop-price">₪{sel.it.price} <small>{UNIT_LABEL[sel.it.unit]}</small></span>
                {sel.it.rating !== null && <span className="pop-rating"><Icon name="star" />{sel.it.rating.toFixed(1)} ({sel.it.reviews})</span>}
              </span>
            </div>
            <button type="button" className="pop-fav" aria-label={`שמירת ${sel.it.title}`} aria-pressed={selFav} onClick={() => s.toggleFav(sel.it.id)}><Icon name="heart" /></button>
          </div>
        )}
      </div>

      <aside className="map-list" aria-label="התוצאות לפי מרחק">
        <p className="ml-head">{withDist.length} פריטים, מהקרוב לרחוק{place ? ` ל${region.slice(2)}` : ''}</p>
        <ul>
          {withDist.map(({ it, d }) => (
            <li key={it.id}>
              <div className="ml-item" tabIndex={0} role="button" aria-label={`${it.title}, ${kmText(d)} ${from}, ${it.price} שקלים ${UNIT_LABEL[it.unit]}`}
                onClick={() => s.open('item', it.id)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); s.open('item', it.id); } }}
                onMouseEnter={() => setHovered(it.id)} onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(it.id)} onBlur={() => setHovered(null)}>
                <span className={`ml-ic ${CAT[it.categoryId].media}`}>{demoPhoto(it.title)
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={demoPhoto(it.title, 120)!} alt="" loading="lazy" />
                  : <Icon name={CAT[it.categoryId].icon} />}</span>
                <span className="ml-txt"><b>{it.title}</b><span>{it.city}{it.rating !== null && <> · <Icon name="star" />{it.rating.toFixed(1)}</>}</span></span>
                <span className="ml-side"><b>₪{it.price}</b><small>{UNIT_LABEL[it.unit]}</small><span className="ml-dist">{kmText(d)}</span></span>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
