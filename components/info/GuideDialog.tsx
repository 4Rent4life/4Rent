'use client';
// "איך זה עובד": the guide dialog with its tabs (steps, cost, trust, owners).
import { useEffect, useRef, useState } from 'react';
import { ils, split } from '@/lib/money';
import { useStore, type GuideTab } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

const TABS: [GuideTab, string][] = [['steps', 'שלבי ההזמנה'], ['cost', 'כמה זה עולה'], ['trust', 'אמון ובטיחות'], ['owners', 'להשכיר פריט']];

export function GuideDialog() {
  const s = useStore();
  const tab = s.dialogs.guide;
  const [current, setCurrent] = useState<GuideTab>('steps');
  const [price, setPrice] = useState(600);
  const scroller = useRef<HTMLDivElement>(null);

  const go = (t: GuideTab, smooth: boolean) => {
    const box = scroller.current, sec = document.getElementById('g-' + t);
    if (!box || !sec) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top: t === 'steps' ? 0 : sec.offsetTop - 8, behavior: smooth && !reduced ? 'smooth' : 'auto' });
    setCurrent(t);
  };
  useEffect(() => { if (tab) requestAnimationFrame(() => go(tab, false)); }, [tab]);

  const onScroll = () => {
    const box = scroller.current;
    if (!box) return;
    let cur: GuideTab = 'steps';
    box.querySelectorAll<HTMLElement>('.g-sec').forEach(sec => { if (sec.offsetTop - 80 <= box.scrollTop) cur = sec.id.slice(2) as GuideTab; });
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4) cur = 'owners';
    setCurrent(cur);
  };

  const f = split(price);
  return (
    <Modal open={!!tab} onClose={() => s.open('guide', null)} className="modal guide" labelledBy="howTitle" closeButton={false}>
      <div className="guide-top">
        <h2 id="howTitle" tabIndex={-1} data-autofocus>איך זה עובד</h2>
        <nav className="guide-tabs" aria-label="חלקי המדריך">
          {TABS.map(([t, label]) => (
            <a key={t} href={`#g-${t}`} className={current === t ? 'is-on' : ''} aria-current={current === t ? 'true' : undefined}
              onClick={e => { e.preventDefault(); go(t, true); }}>{label}</a>
          ))}
        </nav>
        <div className="guide-close"><button type="button" className="icon-btn" aria-label="סגירת המדריך" onClick={() => s.open('guide', null)}><Icon name="x" /></button></div>
      </div>
      <div className="guide-scroll" ref={scroller} onScroll={onScroll}>
        <section className="g-sec" id="g-steps" aria-labelledby="g-steps-h">
          <h3 id="g-steps-h" className="g-h">מבקשה ועד החזרה, בשישה צעדים</h3>
          <p className="g-sub">אף אחד לא משלם על פריט שלא פנוי, ופרטי הקשר נחשפים רק כשההזמנה סגורה.</p>
          <ol className="steps">
            {[
              ['בעל הפריט מפרסם', 'תמונות, מחיר ליום או לאירוע, עיר ויומן זמינות.'],
              ['אתם מחפשים', 'לפי קטגוריה, אזור ותאריכים, ברשימה או על המפה.'],
              ['שולחים בקשה', 'בעל הפריט מאשר שהוא פנוי בתאריכים, לפני שמשהו משולם.'],
              ['משלמים דמי תפעול', 'באתר, בכרטיס אשראי, Bit, Apple Pay או Google Pay.'],
              ['הפרטים נחשפים', 'שם, טלפון וכתובת איסוף, יחד עם הסכם השכרה דיגיטלי.'],
              ['איסוף והחזרה', 'את יתרת המחיר משלמים ישירות לבעל הפריט, ואחר כך מדרגים זה את זה.'],
            ].map(([h, p], i) => (
              <li key={h}><span className="n">{i + 1}</span><div><h4>{h}</h4><p>{p}</p></div></li>
            ))}
          </ol>
        </section>

        <section className="g-sec" id="g-cost" aria-labelledby="g-cost-h">
          <div className="calc-grid">
            <div className="calc-copy">
              <h3 id="g-cost-h" className="g-h">כמה זה עולה, בלי אותיות קטנות</h3>
              <p>דמי התפעול הם 7.5% מכל צד, כולל מע״מ. המחיר שמוצג לשוכרים כבר כולל את החלק שלהם, מעוגל כלפי מעלה לשקל שלם, ובתשלום משלמים את הסכום המדויק. כך אין הפתעות, רק לטובתכם. באתר משלמים רק את דמי התפעול, ואת השאר מעבירים ישירות לבעל הפריט באיסוף. אנחנו לא מחזיקים את הכסף שלכם.</p>
              <label className="range-label" htmlFor="price">המחיר שבעל הפריט קובע: <output htmlFor="price">{ils(price)}</output></label>
              <input id="price" type="range" min={40} max={1800} step={10} value={price} onChange={e => setPrice(+e.target.value)} />
              <div className="range-ends"><span>₪40</span><span>₪1,800</span></div>
            </div>
            <div className="receipt" aria-live="polite">
              <div className="receipt-col">
                <h4>השוכר משלם</h4>
                <dl>
                  <div><dt>דמי תפעול באתר</dt><dd>{ils(f.deposit)}</dd></div>
                  <div className="sm"><dt>7.5% מהשוכר ו-7.5% מבעל הפריט, כולל מע״מ</dt><dd /></div>
                  <div><dt>יתרה לבעל הפריט באיסוף</dt><dd>{ils(f.rest)}</dd></div>
                  <div className="total"><dt>סה״כ לתשלום</dt><dd>{ils(f.total)}</dd></div>
                </dl>
              </div>
              <div className="receipt-col owner">
                <h4>בעל הפריט מקבל</h4>
                <dl>
                  <div><dt>המחיר שקבעתם</dt><dd>{ils(price)}</dd></div>
                  <div><dt>דמי תפעול (7.5%)</dt><dd>−{ils(f.ownerFee)}</dd></div>
                  <div className="total"><dt>נטו לכיס</dt><dd>{ils(f.net)}</dd></div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        <section className="g-sec g-trust" id="g-trust" aria-labelledby="g-trust-h">
          <h3 id="g-trust-h" className="g-h">משכירים לזרים?</h3>
          <p className="g-sub">כך זה קורה בצורה בטוחה ואמינה, מהבקשה הראשונה ועד שהפריט חוזר הביתה.</p>
          <div className="trust-grid">
            <ul className="layers">
              {[
                ['mail', 'אימות מייל', 'קוד חד-פעמי למייל בהרשמה. בלי חשבונות מזויפים.'],
                ['id', 'אימות זהות', 'חובה למשכירים של פריטים יקרים, ומזכה בתג ״מאומת״.'],
                ['doc', 'הסכם השכרה דיגיטלי', 'תיאור הפריט, המחיר והתאריכים, חתומים לפני האיסוף.'],
                ['camera', 'צ׳ק-ליסט מצב עם תמונות', 'מצלמים במסירה ובהחזרה, כדי שלא יהיו ויכוחים אחר כך.'],
                ['star', 'דירוגים הדדיים', 'אחרי כל השכרה. משכירים אמינים מקבלים תג ״משכיר אמין״.'],
              ].map(([ic, h, p]) => <li key={h}><Icon name={ic} /><div><h4>{h}</h4><p>{p}</p></div></li>)}
            </ul>
            <div className="promises">
              <h4>ואם משהו משתבש</h4>
              <ul>
                <li><Icon name="clock" /><p><b>בעל הפריט לא ענה?</b> הבקשה פגה אחרי 24 שעות, לא חויבתם, ותקבלו שלוש חלופות דומות באזור.</p></li>
                <li><Icon name="shield" /><p><b>בעל הפריט ביטל?</b> החזר מלא של דמי התפעול, ועוד קרדיט להזמנה הבאה.</p></li>
                <li><Icon name="chat" /><p><b>לא מצליחים ליצור קשר?</b> לוחצים ״יצרתי קשר״ או מדווחים, ואנחנו פונים לבעל הפריט בעצמנו.</p></li>
              </ul>
            </div>
          </div>
        </section>

        <section className="g-sec" id="g-owners" aria-labelledby="g-owners-h">
          <div className="owners-grid">
            <div>
              <h3 id="g-owners-h" className="g-h">מה שעומד אצלכם במחסן יכול להכניס כסף</h3>
              <p className="g-sub">מפרסמים בחינם, בוחרים מחיר ותאריכים פנויים, ומאשרים כל בקשה בעצמכם. דמי התפעול של 7.5% נגבים מראש באתר, כך שבאיסוף אתם מקבלים את הנטו ישירות.</p>
              <ul className="ticks">
                <li><Icon name="check" />יומן זמינות, כדי שלא יבקשו תאריכים תפוסים</li>
                <li><Icon name="check" />התראה ב-SMS ובוואטסאפ על כל בקשה חדשה</li>
                <li><Icon name="check" />הפריט נשאר אצלכם עד האיסוף</li>
              </ul>
              <button className="btn-primary" type="button" onClick={() => { s.open('guide', null); s.requireLogin(() => s.open('publish', true), 'צריך להתחבר לפני פרסום פריט.'); }}><Icon name="plus" />פרסום פריט</button>
            </div>
            <div className="owner-card" aria-hidden="true">
              <div className="oc-head"><span className="avatar">א</span><div><b>אורי מפתח תקווה</b><span>משכיר אמין · 31 השכרות</span></div></div>
              <div className="oc-row"><span>אוהל משפחתי ל-6 אנשים</span><b>₪90 ליום</b></div>
              <div className="oc-row"><span>מקדחה רוטטת וסט מקדחים</span><b>₪45 ליום</b></div>
              <div className="oc-req"><Icon name="bell" /><div><b>בקשה חדשה ל-12.12–14.12</b><span>דנה מבקשת את האוהל לטיול בגליל</span></div><span className="oc-btn">אישור</span></div>
            </div>
          </div>
        </section>
      </div>
    </Modal>
  );
}
