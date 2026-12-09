'use client';
// /account/items ("המודעות שלי"): what renting brought the owner and their badges
// (OwnerTotals), then the list of items
// (ItemsList) with pause / restore / remove and "עריכת פריט" (EditItemDialog). ?edit=<id>
// opens the edit dialog for that item (the link on my own item's page). Last comes what people
// nearby search for (DemandNearYou).
import { useEffect, useMemo, useState } from 'react';
import { isOpen } from '@/lib/booking';
import { setItemStatus, type MyItem } from '@/lib/bookings-client';
import { priceHint } from '@/lib/demand';
import { useStore } from '@/lib/store';
import { errorText } from '@/lib/errors';
import { ConfirmDialog, type Confirm } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { useMineCtx } from '@/components/booking/useMine';
import { DemandNearYou } from './DemandNearYou';
import { ItemsList } from './MyItems';
import { OwnerTotals } from './OwnerTotals';
import { EditItemDialog } from './EditItemDialog';
import { useOwnerInsights } from './useOwnerInsights';

export function MyItemsPage() {
  const s = useStore();
  const { items, err, load, mine } = useMineCtx();
  const { summary, stats, demand, area } = useOwnerInsights(!!s.user);
  const [acting, setActing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<Confirm | null>(null);
  const [editing, setEditing] = useState<MyItem | null>(null);
  // ?edit=<id>: open that item's edit dialog once the list is in
  useEffect(() => {
    const editId = Number(new URLSearchParams(location.search).get('edit'));
    const it = editId && items?.find(x => x.id === editId);
    if (it) { setEditing(it); history.replaceState(null, '', '/account/items'); }
  }, [items]);

  // what similar items near each of mine cost (only listed items have a place on the map)
  const hints = useMemo(() => {
    const m = new Map<number, { median: number; count: number }>();
    for (const it of items ?? []) {
      const listed = s.items.find(x => x.id === it.id);
      const h = listed && priceHint(listed, s.items);
      if (h) m.set(it.id, h);
    }
    return m;
  }, [items, s.items]);

  // pause / resume / remove one of my items
  const itemAction = async (it: MyItem, to: 'active' | 'paused' | 'removed', sure = false) => {
    const open = mine.owner.filter(r => r.item_id === it.id && isOpen(r.status)).length;
    if (to === 'removed' && !sure) {
      setConfirming({ title: `להסיר את ${it.title}?`, danger: true, ok: 'כן, להסיר', cancel: 'חזרה',
        text: open ? `יש ${open} הזמנות פתוחות על הפריט. הן לא יבוטלו אוטומטית, כדאי לתאם קודם עם השוכרים. הפריט ייעלם מהאתר.` : 'הפריט ייעלם מהאתר ומהחיפוש. אי אפשר לבטל את ההסרה.',
        run: () => itemAction(it, to, true) });
      return;
    }
    setActing(-it.id);
    try {
      await setItemStatus(it.id, to);
      s.toast(to === 'paused' ? 'הפריט הושהה ולא מופיע באתר' : to === 'active' ? 'הפריט חזר להופיע באתר' : 'הפריט הוסר');
      await load();
    } catch (e) { s.toast(errorText(e), 'err'); }
    finally { setActing(null); }
  };

  const publish = () => s.open('publish', true);
  return (
    <>
      <div className="bk-head"><h1>המודעות שלי</h1></div>
      {err && <p className="form-alert" role="alert"><Icon name="x" />{err} <button type="button" className="link-btn" onClick={load}>לנסות שוב</button></p>}
      {!err && !items && (
        <ul className="bk-list" aria-busy="true" aria-label="טוען">
          {[0, 1, 2].map(i => <li key={i} className="bk-row sk-row"><span className="sk bk-thumb" /><span className="sk sk-line" /></li>)}
        </ul>
      )}
      {items && (
        <>
          {items.length > 0 && <OwnerTotals summary={summary} stats={stats} />}
          <ItemsList items={items} bookings={mine.owner} stats={stats} hints={hints} acting={acting} onAction={itemAction} onPublish={publish} onEdit={setEditing} />
          <DemandNearYou demand={demand} area={area} titles={items.map(i => i.title)} onPublish={publish} />
        </>
      )}
      <EditItemDialog it={editing} hint={editing ? hints.get(editing.id) ?? null : null} onClose={() => setEditing(null)} onPhotosSaved={load}
        onSaved={async () => { setEditing(null); s.toast('השינויים נשמרו'); await load(); }} />
      <ConfirmDialog c={confirming} onClose={() => setConfirming(null)} />
    </>
  );
}
