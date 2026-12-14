'use client';
// Terms of use, privacy policy, accessibility statement and contact in one dialog with tabs,
// opened from the footer and from the sign-up form. The texts are in LegalTexts.tsx.
import { useEffect, useRef } from 'react';
import { useStore, type LegalDoc } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { COMPANY, DOCS, LEGAL_TITLES } from './LegalTexts';

// short tab names so all four fit on a phone; the full name is the dialog's title
const TAB_LABEL: Record<LegalDoc, string> = { terms: 'תקנון', privacy: 'פרטיות', access: 'נגישות', contact: 'צור קשר' };

export function LegalDialog() {
  const s = useStore();
  const doc = s.dialogs.legal;
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [doc]);
  const Doc = doc ? DOCS[doc] : null;
  return (
    <Modal open={!!doc} onClose={() => s.open('legal', null)} className="modal legal" labelledBy="legalTitle" closeButton={false}>
      <div className="legal-top">
        <h2 id="legalTitle">{doc ? LEGAL_TITLES[doc] : ''}</h2>
        <button type="button" className="icon-btn" aria-label="סגירה" onClick={() => s.open('legal', null)}><Icon name="x" /></button>
        <nav className="legal-tabs" aria-label="מסמכים">
          {(Object.keys(LEGAL_TITLES) as LegalDoc[]).map(d => (
            <button key={d} type="button" className={doc === d ? 'is-on' : ''} aria-current={doc === d ? 'page' : undefined} onClick={() => s.open('legal', d)}>{TAB_LABEL[d]}</button>
          ))}
        </nav>
      </div>
      <div className="legal-body" ref={body}>
        {Doc && <Doc />}
        {doc !== 'contact' && <p className="legal-date">עודכן לאחרונה: {COMPANY.updated}</p>}
      </div>
    </Modal>
  );
}
