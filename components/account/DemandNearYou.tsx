'use client';
// "מה מחפשים באזור שלך": searches within 15 km of the owner's items this week, merged by kind
// of thing, with how many found nothing, and a button to publish one if the owner has it.
// Hidden until there are searches to show (owner_demand keeps words searched at least twice).
import { offersConcept, type Demand } from '@/lib/demand';
import { Icon } from '@/components/ui/Icon';

const times = (n: number) => (n === 1 ? 'פעם אחת' : `${n} פעמים`);

export function DemandNearYou({ demand, area, titles, onPublish }: {
  demand: Demand[] | null; area: string | null; titles: string[]; onPublish: () => void;
}) {
  if (!demand?.length) return null;
  return (
    <section className="ins-demand" aria-labelledby="insDemand">
      <h2 id="insDemand" className="bk-sub">מה מחפשים {area ? `באזור ${area}` : 'באזור שלך'} השבוע</h2>
      <p className="hint-sm">יש לך בבית משהו מהרשימה? אפשר לפרסם אותו ולהרוויח ממנו.</p>
      <ul className="ins-demand-list">
        {demand.slice(0, 6).map(d => {
          const listed = offersConcept(titles, d);
          return (
            <li key={d.label}>
              <span className="ins-word"><b>{d.label}</b><small>חיפשו {times(d.searches)}</small></span>
              {d.unanswered > 0 && <span className="mi-stat hot">{d.unanswered === 1 ? 'חיפוש אחד לא מצא כלום' : `${d.unanswered} חיפושים לא מצאו כלום`}</span>}
              {listed
                ? <span className="mi-stat"><Icon name="check" />כבר פרסמת פריט כזה</span>
                : <button type="button" className="btn-ghost sm" onClick={onPublish}><Icon name="plus" />לפרסם {d.label}</button>}
            </li>
          );
        })}
      </ul>
      <p className="hint-sm">חיפושים מ-15 ק״מ סביב הפריטים שלך, בלי פרטים על מי חיפש.</p>
    </section>
  );
}
