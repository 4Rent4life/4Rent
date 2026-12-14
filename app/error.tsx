'use client';
// Shown when something on a page fails in the browser (instead of the framework's English error page).
import Link from 'next/link';
import { useEffect } from 'react';

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main id="main" className="wrap item-page">
      <div className="empty">
        <p><b>משהו השתבש בטעינת הדף.</b> אפשר לנסות שוב, ואם זה חוזר, לחזור לעמוד הבית.</p>
        <button type="button" className="btn-ghost" onClick={() => reset()}>לנסות שוב</button>
        <Link className="btn-ghost" href="/">לעמוד הבית</Link>
      </div>
    </main>
  );
}
