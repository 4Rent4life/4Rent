'use client';
// Map of the search results: OpenStreetMap tiles via Leaflet, price pins,
// the user's location as a blue dot with distance rings, and a list by distance.
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@maplibre/maplibre-gl-leaflet';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import { CAT, CITY, REGIONS, UNIT_LABEL, type Item } from '@/lib/data';
import { ils } from '@/lib/money';
import { km, kmText, type LatLon } from '@/lib/geo';
import { itemPhoto } from '@/lib/photos';
import { shownRating } from '@/lib/rating';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { itemsText } from '@/lib/hebrew';

const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

function fallbackUser(region: string): LatLon {
  const near = (c: LatLon): LatLon => [c[0] + 0.006, c[1] + 0.012];
  if (region.startsWith('c:') && CITY[region.slice(2)]) return near(CITY[region.slice(2)]);
  if (region.startsWith('r:')) return near(CITY[REGIONS.find(r => r.id === region.slice(2))!.cities[0]]);
  return [32.075, 34.8];
}

// Light vector basemap (OpenFreeMap "positron": free, commercial use allowed, no key),
// recoloured to read like a modern phone map: blue water, green parks, white roads.
const STYLE = 'https://tiles.openfreemap.org/styles/positron';
type GL = maplibregl.Map;
function recolour(gl: GL) {
  const set = (id: string, prop: string, v: string | number) => { try { gl.setPaintProperty(id, prop as Parameters<GL['setPaintProperty']>[1], v); } catch { /* layer missing in this style version */ } };
  for (const l of gl.getStyle().layers) {
    const id = l.id;
    if (l.type === 'background') set(id, 'background-color', '#F4F3EF');
    else if (/water/.test(id) && l.type === 'fill') set(id, 'fill-color', '#AAD7F2');
    else if (/waterway/.test(id) && l.type === 'line') set(id, 'line-color', '#AAD7F2');
    else if (/park|wood|grass|forest|landcover|cemetery|pitch/.test(id) && l.type === 'fill') { set(id, 'fill-color', '#CFE9C4'); set(id, 'fill-opacity', 0.9); }
    else if (/residential|landuse/.test(id) && l.type === 'fill') set(id, 'fill-color', '#EDEBE6');
    else if (/building/.test(id) && l.type === 'fill') set(id, 'fill-color', '#E4E1DB');
    else if (/motorway|trunk/.test(id) && l.type === 'line' && !/casing/.test(id)) set(id, 'line-color', '#FCE7A6');
    else if (/road|highway|street|minor|primary|secondary|tertiary/.test(id) && l.type === 'line' && !/casing/.test(id)) set(id, 'line-color', '#FFFFFF');
    else if (/casing/.test(id) && l.type === 'line') set(id, 'line-color', '#DEDBD4');
    else if (l.type === 'symbol') {
      // country names: only Israel's (the site is for Israel; the tiles also name neighbouring areas)
      if (/^label_country/.test(id)) { try { gl.setFilter(id, ['all', gl.getFilter(id), ['==', ['get', 'name_en'], 'Israel']] as unknown as maplibregl.FilterSpecification); } catch { /* keep the default */ } }
      set(id, 'text-color', '#5F6670'); set(id, 'text-halo-color', 'rgba(255,255,255,.9)');
      // Hebrew names only (the style shows Latin + local by default)
      if (gl.getLayoutProperty(id, 'text-field') !== undefined && !/shield|ref|housenumber/.test(id)) {
        try { gl.setLayoutProperty(id, 'text-field', ['coalesce', ['get', 'name:he'], ['get', 'name']]); } catch { /* keep the default */ }
      }
    }
  }
}

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

function VectorTiles() {
  const map = useMap();
  useEffect(() => {
    // No WebGL (old phones, some locked-down browsers): MapLibre would throw and take the whole page down.
    // Fall back to plain OpenStreetMap image tiles, so the pins and the list by distance still work.
    if (!webglOk()) {
      const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(map);
      return () => { map.removeLayer(osm); };
    }
    // MapLibre's worker and the right-to-left text plugin are served from /public/vendor (copied on npm install)
    if (maplibregl.getWorkerUrl() !== '/vendor/maplibre-gl-worker.mjs') maplibregl.setWorkerUrl('/vendor/maplibre-gl-worker.mjs');
    // Hebrew labels need the right-to-left text plugin (served from /public/vendor)
    if (maplibregl.getRTLTextPluginStatus() === 'unavailable') maplibregl.setRTLTextPlugin('/vendor/mapbox-gl-rtl-text.js', false).catch(() => {});
    const layer = (L as unknown as { maplibreGL: (o: object) => L.Layer & { getMaplibreMap: () => maplibregl.Map } }).maplibreGL({
      style: STYLE, interactive: false,
      attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(map);
    const gl = layer.getMaplibreMap();
    const apply = () => recolour(gl);
    if (gl.isStyleLoaded()) apply(); else gl.once('style.load', apply);
    return () => { map.removeLayer(layer); };
  }, [map]);
  return null;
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
  // a chosen locality wins over the device location: that's where they're looking
  const user = near ?? s.me ?? fallbackUser(region);
  const exact = !near && !!s.me, place = !!near;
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

  // the place on the map is a guess (or the device is wrong): offer to choose a locality instead
  const chooseLocality = () => {
    if (exact) s.forgetLocation();
    const box = document.getElementById('region');
    box?.scrollIntoView({ block: 'center' }); box?.focus();
  };
  const sel = withDist.find(x => x.it.id === selected);
  const from = place ? `מ${region.slice(2)}` : 'ממך';
  const selPhoto = sel ? itemPhoto(sel.it, 320) : null;
  const selFav = !!sel && !!s.user && s.favs.has(sel.it.id);

  return (
    <div className="map-wrap">
      <div className="map" role="region" aria-label="מפת התוצאות">
        <MapContainer center={user} zoom={12} zoomControl={false} style={{ direction: 'ltr' }} attributionControl>
          <VectorTiles />
          <FitBounds points={points} reset={reset} />
          <CloseOnMapClick onClose={() => setSelected(null)} />
          <ZoomControls onReset={() => { setSelected(null); setReset(n => n + 1); }} />

          {withDist.map(({ it }) => (
            <Marker key={it.id} position={[it.lat, it.lon]} keyboard
              title={`${it.title}, ${ils(it.price)} ${UNIT_LABEL[it.unit]}`}
              zIndexOffset={selected === it.id ? 1000 : hovered === it.id ? 500 : 0}
              eventHandlers={{ click: () => setSelected(it.id) }}
              icon={L.divIcon({
                className: 'pin-icon', iconSize: [0, 0],
                html: `<span class="pin${selected === it.id ? ' is-on' : ''}${hovered === it.id ? ' is-hover' : ''}"><b>${ils(it.price)}</b></span>`,
              })} />
          ))}

          <Marker position={user} interactive={false} keyboard={false} zIndexOffset={2000}
            icon={L.divIcon({ className: 'me-icon', iconSize: [0, 0],
              html: `<span class="me" style="transform:translate(-50%,-10px)"><span class="me-dot"></span><span class="me-label">${esc(place ? region.slice(2) : exact ? 'את/ה כאן' : 'מיקום משוער שלך')}</span></span>` })} />
        </MapContainer>

        {!place && (
          <button type="button" className="map-loc" onClick={chooseLocality}>
            <Icon name="pin" />{exact ? 'זה לא המיקום שלך? בחרו יישוב' : 'המיקום משוער: בחרו יישוב'}
          </button>
        )}

        {sel && (
          <div className="map-pop" role="group" aria-label={sel.it.title}>
            <button type="button" className={`pop-media ${CAT[sel.it.categoryId].media}`} aria-label={`לפרטים על ${sel.it.title}`} onClick={() => s.openItem(sel.it.id)}>
              {selPhoto
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={selPhoto} alt="" />
                : <Icon name={CAT[sel.it.categoryId].icon} />}
            </button>
            <button type="button" className="pop-close" aria-label="סגירה" onClick={() => setSelected(null)}><Icon name="x" /></button>
            <div className="pop-txt" onClick={() => s.openItem(sel.it.id)}>
              <b>{sel.it.title}</b>
              <span>{sel.it.city} · {sel.it.ownerFirstName}</span>
              <span>{kmText(sel.d)} {from}</span>
              <span className="pop-foot">
                <span className="pop-price">{ils(sel.it.price)} <small>{UNIT_LABEL[sel.it.unit]}</small></span>
                {(() => { const r = shownRating(sel.it); return r ? <span className="pop-rating"><Icon name="star" />{r.score} ({r.n})</span> : <span className="pop-rating">חדש</span>; })()}
              </span>
            </div>
            <button type="button" className="pop-fav" aria-label={`שמירת ${sel.it.title}`} aria-pressed={selFav} onClick={() => s.toggleFav(sel.it.id)}><Icon name="heart" /></button>
          </div>
        )}
      </div>

      <aside className="map-list" aria-label="התוצאות לפי מרחק">
        <p className="ml-head">{itemsText(withDist.length)}, מהקרוב לרחוק{place ? ` ל${region.slice(2)}` : ''}</p>
        <ul>
          {withDist.map(({ it, d }) => (
            <li key={it.id}>
              <div className="ml-item" tabIndex={0} role="button" aria-label={`${it.title}, ${kmText(d)} ${from}, ${ils(it.price)} ${UNIT_LABEL[it.unit]}`}
                onClick={() => s.openItem(it.id)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); s.openItem(it.id); } }}
                onMouseEnter={() => setHovered(it.id)} onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(it.id)} onBlur={() => setHovered(null)}>
                <span className={`ml-ic ${CAT[it.categoryId].media}`}>{itemPhoto(it, 120)
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={itemPhoto(it, 120)!} alt="" loading="lazy" />
                  : <Icon name={CAT[it.categoryId].icon} />}</span>
                <span className="ml-txt"><b>{it.title}</b><span>{it.city} · {(() => { const r = shownRating(it); return r ? <><Icon name="star" />{r.score} ({r.n})</> : 'חדש'; })()}</span></span>
                <span className="ml-side"><b>{ils(it.price)}</b><small>{UNIT_LABEL[it.unit]}</small><span className="ml-dist">{kmText(d)}</span></span>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
