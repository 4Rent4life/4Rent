'use client';
// Bottom banner that asks for the device location (the browser only asks after
// a tap, and only once we explain why). Hidden once allowed, refused or dismissed.
import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

export function LocationPrompt() {
  const s = useStore();
  const [ready, setReady] = useState(false);
  const [wasAsking, setWasAsking] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 1800); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (s.locStatus === 'asking') setWasAsking(true);
    if (wasAsking && s.locStatus === 'denied') { s.toast('המיקום חסום. מאשרים בהגדרות הטלפון ← שירותי מיקום'); setWasAsking(false); }
    if (wasAsking && s.locStatus === 'failed') { s.toast('לא הצלחנו לאתר מיקום. נסו שוב בעוד רגע'); setWasAsking(false); }
    if (wasAsking && s.locStatus === 'granted') { s.toast('מעולה, המרחקים מחושבים עכשיו מהמיקום שלך'); setWasAsking(false); }
  }, [s.locStatus, wasAsking, s]);

  if (!ready || (s.locStatus !== 'unknown' && s.locStatus !== 'asking' && s.locStatus !== 'failed')) return null;
  return (
    <div className="loc-prompt" role="region" aria-label="שיתוף מיקום">
      <span className="lp-ic"><Icon name="locate" /></span>
      <p><b>לראות מה הכי קרוב אליכם?</b><span>שתפו מיקום ונציג מרחק מדויק לכל פריט. המיקום נשאר בדפדפן ולא נשמר אצלנו.</span></p>
      <div className="lp-btns">
        <button type="button" className="btn-primary sm" disabled={s.locStatus === 'asking'} onClick={() => s.locate()}>
          {s.locStatus === 'asking' ? 'מאתרים…' : 'שיתוף מיקום'}
        </button>
        <button type="button" className="lp-later" onClick={s.dismissLocation}>לא עכשיו</button>
      </div>
    </div>
  );
}
