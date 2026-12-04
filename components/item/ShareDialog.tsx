'use client';
// Share a listing: WhatsApp, SMS, email, copy link, or the phone's own share sheet.
import { useEffect, useState } from 'react';
import { UNIT_LABEL } from '@/lib/data';
import { ils } from '@/lib/money';
import { itemPhoto } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

export function ShareDialog() {
  const s = useStore();
  const it = s.items.find(x => x.id === s.dialogs.share) ?? null;
  const [copied, setCopied] = useState(false);
  const [native, setNative] = useState(false);
  useEffect(() => { setCopied(false); setNative(typeof navigator.share === 'function'); }, [it?.id]);
  const close = () => s.open('share', null);
  if (!it) return <Modal open={false} onClose={close}><div /></Modal>;

  const url = `${location.origin}/item/${it.id}`;
  const text = `${it.title} להשכרה ב-4Rent, ${ils(it.price)} ${UNIT_LABEL[it.unit]} ב${it.city}`;
  const msg = `${text}\n${url}`;
  const photo = itemPhoto(it, 160);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); }
    catch { const t = document.createElement('textarea'); t.value = url; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
    setCopied(true); s.toast('הקישור הועתק');
  };
  const opts = [
    { key: 'wa', icon: 'whatsapp', label: 'וואטסאפ', href: `https://wa.me/?text=${encodeURIComponent(msg)}`, cls: 'wa' },
    { key: 'sms', icon: 'sms', label: 'הודעת SMS', href: `sms:?&body=${encodeURIComponent(msg)}`, cls: 'sms' },
    { key: 'mail', icon: 'mail', label: 'מייל', href: `mailto:?subject=${encodeURIComponent(`${it.title} ב-4Rent`)}&body=${encodeURIComponent(msg)}`, cls: 'mail' },
  ];

  return (
    <Modal open onClose={close} className="modal modal-sm share" labelledBy="shTitle">
      <div className="share-body">
        <h2 id="shTitle">שיתוף הפריט</h2>
        <div className="share-item">
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} alt="" />
            : <span className="share-ph"><Icon name="key" /></span>}
          <div><b>{it.title}</b><span>{ils(it.price)} {UNIT_LABEL[it.unit]} · {it.city}</span></div>
        </div>
        <ul className="share-list">
          {opts.map(o => (
            <li key={o.key}>
              <a className="share-opt" href={o.href} target={o.key === 'wa' ? '_blank' : undefined} rel="noopener noreferrer" onClick={() => setTimeout(close, 300)}>
                <span className={`share-ic ${o.cls}`}><Icon name={o.icon} /></span>{o.label}
              </a>
            </li>
          ))}
          <li>
            <button type="button" className="share-opt" onClick={copy}>
              <span className={`share-ic link${copied ? ' done' : ''}`}><Icon name={copied ? 'check' : 'link'} /></span>
              {copied ? 'הקישור הועתק' : 'העתקת קישור'}
            </button>
          </li>
          {native && (
            <li>
              <button type="button" className="share-opt" onClick={() => navigator.share({ title: it.title, text, url }).then(close, () => {})}>
                <span className="share-ic"><Icon name="share" /></span>אפשרויות נוספות
              </button>
            </li>
          )}
        </ul>
        <div className="share-url" dir="ltr"><span>{url.replace(/^https?:\/\//, '')}</span></div>
      </div>
    </Modal>
  );
}
