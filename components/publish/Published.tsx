'use client';
// The publish dialog's last screen: "הפריט באוויר!", a WhatsApp share and three tips.
import type { Item } from '@/lib/data';
import { UNIT_LABEL } from '@/lib/data';
import { ils } from '@/lib/money';
import { Icon } from '@/components/ui/Icon';

export function Published({ it, held, onClose, onOpen }: { it: Item; held: boolean; onClose: () => void; onOpen: () => void }) {
  if (held) return (
    <div className="published">
      <span className="published-ic" aria-hidden="true"><Icon name="clock" /></span>
      <h2 id="pTitle">הפריט ממתין לבדיקה</h2>
      <p>{it.title} נשמר, ואנחנו בודקים אותו לפני שהוא עולה לאתר. נעדכן אתכם כשזה קורה.</p>
      <div className="published-btns"><button type="button" className="btn-primary" onClick={onClose}>סגירה</button></div>
    </div>
  );
  const url = typeof window !== 'undefined' ? `${location.origin}/item/${it.id}` : '';
  const text = `השכרתי את "${it.title}" ב-4Rent, ${ils(it.price)} ${UNIT_LABEL[it.unit]}. מי שצריך: ${url}`;
  return (
    <div className="published">
      <span className="published-ic" aria-hidden="true"><Icon name="check" /></span>
      <h2 id="pTitle">הפריט באוויר!</h2>
      <p>{it.title} מופיע עכשיו באתר וב״חדש להשכרה״. כשמישהו יבקש לשכור, נשלח לך מייל והתראה.</p>
      <a className="btn-primary wide" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" />שיתוף בוואטסאפ</a>
      <h3>שלושה דברים שמביאים יותר השכרות</h3>
      <ul className="published-tips">
        <li><Icon name="camera" /><span><b>תמונות באור יום</b> מכמה זוויות, כולל מה שכלול בערכה.</span></li>
        <li><Icon name="clock" /><span><b>לענות מהר.</b> משכירים שעונים תוך שעה מקבלים תג ״בדרך כלל עונה תוך שעה״.</span></li>
        <li><Icon name="cal" /><span><b>מחיר לשבוע</b> מושך השכרות ארוכות. אפשר להוסיף אותו ב״המודעות שלי״.</span></li>
      </ul>
      <div className="published-btns">
        <button type="button" className="btn-ghost" onClick={onOpen}>לצפייה במודעה</button>
        <button type="button" className="link-btn" onClick={onClose}>סגירה</button>
      </div>
    </div>
  );
}
