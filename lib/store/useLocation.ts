'use client';
// The device location ("קרוב אליי"): asks the browser once, remembers the approval on this
// device, and never makes Safari on iPhone show its own prompt on every visit.
import { useCallback, useEffect, useState } from 'react';
import type { LatLon } from '../geo';
import { read, write } from './storage';

/** Phones and tablets (touch) have GPS; a desktop browser only guesses from Wi-Fi or IP. */
const hasGps = () => window.matchMedia('(pointer: coarse)').matches;
/** A position less accurate than this (metres) is ignored; the visitor picks a locality instead (last resort). */
const roughLimit = () => (hasGps() ? 5000 : 1000);

export type LocStatus = 'unknown' | 'asking' | 'granted' | 'denied' | 'dismissed' | 'failed';

export function useLocation() {
  const [me, setMe] = useState<LatLon | null>(null);       // the device location, once allowed
  const [locStatus, setLocStatus] = useState<LocStatus>('unknown');

  // quiet: refresh in the background (no "asking" state, failures keep the saved place)
  const locate = useCallback((quiet = false) => {
    if (!navigator.geolocation) { setLocStatus('denied'); return; }
    if (!quiet) setLocStatus('asking');
    const ok = (p: GeolocationPosition) => {
      // a computer is placed by its Wi-Fi or IP, sometimes a city off: only a tight fix is used
      if (p.coords.accuracy > roughLimit()) { setMe(null); write('lastLoc', null); if (!quiet) setLocStatus('failed'); return; }
      const at: [number, number] = [p.coords.latitude, p.coords.longitude];
      setMe(at); setLocStatus('granted');
      write('locGranted', true); write('lastLoc', at);     // approved on this device: never ask again here
    };
    const fail = (e: GeolocationPositionError) => {
      if (e.code === e.PERMISSION_DENIED) {
        write('locGranted', false);                       // blocked in the browser or phone settings
        setLocStatus(quiet ? 'unknown' : 'denied');
      } else if (quiet) setLocStatus(read('lastLoc', null) ? 'granted' : 'unknown');
      else setLocStatus('failed');                        // allowed, but no position came back
    };
    // a quick rough fix first (phones indoors often time out on GPS), then the precise one quietly
    navigator.geolocation.getCurrentPosition(p => {
      ok(p);
      navigator.geolocation.getCurrentPosition(ok, () => {}, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    }, fail, { enableHighAccuracy: !hasGps(), timeout: 15000, maximumAge: 600000 });
  }, []);

  // "not my location": drop the saved place so the visitor picks a locality instead
  const forgetLocation = useCallback(() => { setMe(null); write('lastLoc', null); write('locGranted', false); setLocStatus('unknown'); }, []);

  // "not now" lasts for this visit only: the banner asks again next time until location is approved
  const dismissLocation = useCallback(() => {
    setLocStatus('dismissed');
    try { sessionStorage.setItem('4rent:locDismissed', '1'); } catch { /* private mode */ }
  }, []);

  // reuse a location the browser already allows
  useEffect(() => {
    try { localStorage.removeItem('4rent:user'); localStorage.removeItem('4rent:accounts'); } catch { /* old demo accounts */ }
    try { localStorage.removeItem('4rent:locDismissed'); } catch { /* old "never ask" flag */ }
    // approved before on this device: use the last place at once. Refresh it only when the
    // browser says it is still allowed, because asking for the position again makes some
    // browsers (Safari on iPhone) show their own "allow location?" box on every visit.
    if (read('locGranted', false)) {
      const last = read<[number, number] | null>('lastLoc', null);
      if (last) setMe(last);
      setLocStatus('granted');
      navigator.permissions?.query({ name: 'geolocation' }).then(p => {
        if (p.state === 'granted') locate(true);
        else if (p.state === 'denied') { write('locGranted', false); setLocStatus('unknown'); }
      }).catch(() => { /* keep the saved place */ });
      if (!last) locate(true);
      return;
    }
    try { if (sessionStorage.getItem('4rent:locDismissed')) setLocStatus('dismissed'); } catch { /* private mode */ }
    navigator.permissions?.query({ name: 'geolocation' }).then(p => {
      if (p.state === 'granted') locate(true);
      else if (p.state === 'denied') setLocStatus('denied');
    }).catch(() => { /* older browsers: the banner asks */ });
  }, [locate]);

  return { me, locStatus, locate, dismissLocation, forgetLocation };
}
