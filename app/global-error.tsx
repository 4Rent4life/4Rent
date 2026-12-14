'use client';
// Last-resort error page, used only if the root layout itself fails. It must render its own <html>.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="he" dir="rtl">
      <body style={{ fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '80px 20px', color: '#1E2F4F' }}>
        <h1 style={{ fontSize: 22 }}>משהו השתבש בטעינת האתר</h1>
        <p>אפשר לנסות שוב, ואם זה חוזר, לחזור לעמוד הבית.</p>
        <p>
          <button type="button" onClick={() => reset()} style={{ padding: '10px 18px', borderRadius: 999, border: '1px solid #ccc', background: '#fff', cursor: 'pointer' }}>לנסות שוב</button>{' '}
          <a href="/" style={{ color: '#C4521D' }}>לעמוד הבית</a>
        </p>
      </body>
    </html>
  );
}
