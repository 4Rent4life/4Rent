// Three tips for a listing that gets rented, shown in the publish form before the button.
import { Icon } from '@/components/ui/Icon';

export function PublishTips() {
  return (
    <section className="pt-tips" aria-labelledby="ptTitle">
      <h3 id="ptTitle">שלושה דברים שמביאים יותר השכרות</h3>
      <ul>
        <li><Icon name="camera" /><span><b>תמונות באור יום</b> מכמה זוויות, כולל מה שכלול בערכה.</span></li>
        <li><Icon name="clock" /><span><b>לענות מהר.</b> משכירים שעונים תוך שעה מקבלים תג ״בדרך כלל עונה תוך שעה״.</span></li>
        <li><Icon name="cal" /><span><b>מחיר לשבוע</b> מושך השכרות ארוכות. אפשר להוסיף אותו גם בטופס הזה.</span></li>
      </ul>
    </section>
  );
}
