// What the identity check is and why we ask for it, in plain words. Shared by the step in the
// request / approve dialogs (IdentityStep) and the site-wide popup (IdentityDialog).
import { Icon } from '@/components/ui/Icon';

export function IdentityWhy() {
  return (
    <ul className="id-why">
      <li><Icon name="id" /><span><b>מה זה?</b> מצלמים תעודת זהות או רישיון נהיגה, ועוד סלפי קצר. לוקח כ-2 דקות, ורק פעם אחת.</span></li>
      <li><Icon name="shield" /><span><b>למה זה חשוב?</b> כך כל מי שמשכיר ושוכר באתר הוא אדם אמיתי ומזוהה, וזה שומר על הפריטים ועל כולם.</span></li>
      <li><Icon name="lock" /><span><b>מי רואה את זה?</b> אף משתמש אחר. הפרטים נשמרים אצלנו בצורה מאובטחת.</span></li>
    </ul>
  );
}
