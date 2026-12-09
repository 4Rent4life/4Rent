'use client';
// The site footer: one line about 4Rent, links for owners (with "איך זה עובד") and the legal texts.
import { useStore, type GuideTab, type LegalDoc } from '@/lib/store';
import { LEGAL_TITLES } from '@/components/info/LegalTexts';

export function Footer() {
  const s = useStore();
  const guide = (tab: GuideTab) => (e: React.MouseEvent) => { e.preventDefault(); s.open('guide', tab); };
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div>
          <p>שוכרים מאנשים באזור שלכם, לתאריכים שלכם במחיר שמתאים לכם.</p>
        </div>
        <nav aria-label="משכירים"><h3>משכירים</h3>
          <a href="#" onClick={guide('steps')}>איך זה עובד</a>
          <a href="#" onClick={guide('owners')}>להשכיר פריט</a>
          <a href="#" onClick={e => { e.preventDefault(); s.requireLogin(() => s.open('publish', true), 'צריך להתחבר לפני פרסום פריט.'); }}>פרסום פריט</a>
          <a href="#" onClick={guide('trust')}>אמון ובטיחות</a>
        </nav>
        <nav aria-label="מידע"><h3>4Rent</h3>
          {(Object.keys(LEGAL_TITLES) as LegalDoc[]).map(d => (
            <a key={d} href="#" onClick={e => { e.preventDefault(); s.open('legal', d); }}>{d === 'terms' ? 'תקנון' : LEGAL_TITLES[d]}</a>
          ))}
        </nav>
      </div>
      <div className="wrap footer-bottom">© 2026 4Rent. כל הזכויות שמורות.</div>
    </footer>
  );
}
