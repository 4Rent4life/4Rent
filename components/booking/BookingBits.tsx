'use client';
// Small pieces shared by the booking screens: the other side's photo, the item's
// cover photo, the status pill and which side I am (RoleTag).
import { statusInfo, type BookingRow } from '@/lib/booking';
import { avatarUrl, mediaUrl } from '@/lib/items';
import { itemPhoto } from '@/lib/photos';
import { sizedPhoto } from '@/lib/photo-sizes';
import { Icon } from '@/components/ui/Icon';

export function Avatar({ name, path, size = 40 }: { name: string | null; path: string | null; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {path
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={avatarUrl(path)} alt="" />
        : (name ?? '?').slice(0, 1)}
    </span>
  );
}

export const coverOf = (r: Pick<BookingRow, 'item_cover_path' | 'item_title'>, w = 160) =>
  r.item_cover_path ? mediaUrl(sizedPhoto(r.item_cover_path, w)) : itemPhoto({ title: r.item_title }, w);

export function StatusPill({ r }: { r: Pick<BookingRow, 'status' | 'role'> }) {
  const st = statusInfo(r.status, r.role);
  return <span className={`bk-pill ${st.tone}`}><Icon name={st.icon} />{st.label}</span>;
}

/** Which side I am in this booking, so nobody wonders who rents from whom. */
export function RoleTag({ role }: { role: BookingRow['role'] }) {
  return <span className={`bk-role ${role}`}>{role === 'owner' ? 'אני המשכיר/ה' : 'אני השוכר/ת'}</span>;
}
