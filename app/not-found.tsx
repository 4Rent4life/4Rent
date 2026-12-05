// The 404 page.
import Link from 'next/link';

// Any address that leads nowhere (also /owner/<unknown>): a plain Hebrew "not found", status 404.
export default function NotFound() {
  return (
    <main id="main" className="wrap item-page">
      <div className="empty">
        <p><b>הדף לא נמצא.</b> ייתכן שהקישור שגוי או שהדף הוסר.</p>
        <Link className="btn-ghost" href="/">לעמוד הבית</Link>
      </div>
    </main>
  );
}
