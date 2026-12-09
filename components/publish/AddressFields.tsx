'use client';
// "כתובת לאיסוף" in the publish form: one compact group of three boxes, in order (street and number stay locked until a locality is chosen): locality
// (type-ahead over all localities), street (type-ahead over that locality's streets) and house
// number. Private: shown only to the renter, only after they pay.
import { Icon } from '@/components/ui/Icon';
import { CityBox, type City } from './CityBox';
import { StreetBox } from './StreetBox';

export type AddressErrors = { city?: string; street?: string };

export function AddressFields({ city, setCity, street, setStreet, num, setNum, errs }: {
  city: City | null; setCity: (c: City | null) => void; street: string; setStreet: (v: string) => void;
  num: string; setNum: (v: string) => void; errs: AddressErrors;
}) {
  const err = errs.city || errs.street;
  return (
    <fieldset className="addr" aria-describedby="pAddrHint">
      <legend>כתובת לאיסוף <span aria-hidden="true">*</span></legend>
      <div className="addr-grid">
        <div className="f addr-city"><label htmlFor="pCity">יישוב</label>
          <CityBox inputId="pCity" value={city} onChange={c => { setCity(c); if (!c) { setStreet(''); setNum(''); } }} invalid={!!errs.city} describedBy="pAddrErr" placeholder="שם היישוב" /></div>
        <div className="f addr-street"><label htmlFor="pStreet">רחוב</label>
          <StreetBox inputId="pStreet" nextId="pNum" city={city?.name ?? null} value={street} onChange={setStreet} invalid={!!errs.street} describedBy="pAddrErr" /></div>
        <div className="f addr-num"><label htmlFor="pNum">מספר</label>
          <input id="pNum" type="text" inputMode="numeric" autoComplete="off" maxLength={10} disabled={!city} value={num} onChange={e => setNum(e.target.value)} /></div>
      </div>
      <p className="hint-sm addr-hint" id="pAddrHint"><Icon name="lock" />נחשפת רק לשוכר, ורק אחרי שהוא משלם. במפה מוצג מיקום משוער.</p>
      <p className="err" id="pAddrErr" role="alert">{err}</p>
    </fieldset>
  );
}
