'use client';
// The site footer: links to the guide and the legal texts.
import { useStore, type GuideTab, type LegalDoc } from '@/lib/store';
import { LEGAL_TITLES } from '@/components/info/LegalTexts';

export function Footer() {
  const s = useStore();
  const cat = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); s.setCat(id); s.toResults(); };
  const guide = (tab: GuideTab) => (e: React.MouseEvent) => { e.preventDefault(); s.open('guide', tab); };
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div>
          <a href="/" aria-label="4Rent – לעמוד הבית" onClick={e => { e.preventDefault(); s.resetHome(); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="brand-crop"><img src="/logo.jpeg" alt="4Rent" width={234} height={234} /></span>
          </a>
          <p>שוק ישראלי להשכרת פריטים בין אנשים. מה שעומד בבית יכול לשמש מישהו אחר.</p>
        </div>
        <nav aria-label="שוכרים"><h3>שוכרים</h3>
          <a href="#items" onClick={cat('camping')}>קמפינג וטיולים</a>
          <a href="#items" onClick={cat('electronics')}>אלקטרוניקה</a>
          <a href="#items" onClick={cat('tools')}>כלי עבודה</a>
          <a href="#" onClick={guide('steps')}>איך זה עובד</a>
        </nav>
        <nav aria-label="משכירים"><h3>משכירים</h3>
          <a href="#" onClick={guide('owners')}>להשכיר פריט</a>
          <a href="#" onClick={e => { e.preventDefault(); s.requireLogin(() => s.open('publish', true), 'צריך להתחבר לפני פרסום פריט.'); }}>פרסום פריט</a>
          <a href="#" onClick={guide('cost')}>כמה זה עולה</a>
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
