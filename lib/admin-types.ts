// Shapes the admin API returns (server: lib/admin-server.ts, pages: components/admin/*).
import type { BookingStatus } from './booking';

export type Range = 7 | 30 | 90 | 0;   // days, 0 = all time

export type Overview = {
  range: Range;
  kpi: {
    fees: { value: number; prev: number; test: number };      // agorot collected (real), previous period, test payments
    bookings: { value: number; prev: number };               // requests created in the period
    users: { value: number; prev: number; total: number };   // new accounts
    items: { value: number; prev: number; active: number };  // new listings, active now
  };
  funnel: { requested: number; approved: number; paid: number; pickedUp: number };
  series: { day: string; bookings: number; users: number; items: number }[];   // per day in the period (max 90)
  recent: { at: string; kind: 'user' | 'item' | 'booking'; title: string; sub: string; href: string; amount?: number }[];
  upcoming: { id: number; first_day: string; item: string; renter: string; owner: string; status: BookingStatus; amount: number }[];
  attention: { expiring: number; failedMails: number; openReports: number; ownerCancels: number; suspended: number };
  health: { lastJobAt: string | null; mailsSent24h: number; mailsFailed24h: number };
};

export type UserRow = {
  id: string; first: string; last: string; username: string; email: string; phone: string; city: string | null;
  avatar: string | null; created_at: string; last_sign_in_at: string | null;
  is_admin: boolean; verified: boolean; trusted: boolean; strikes: number; suspended: boolean; test: boolean;
  items: number; bookings: number;
};

export type ItemRow = {
  id: number; title: string; status: string; category: string; city: string; price: number; unit: string;
  views: number; featured: boolean; created_at: string; owner_id: string; owner: string; cover: string | null; bookings: number; test: boolean;
};

export type BookingAdminRow = {
  id: number; status: BookingStatus; first_day: string; last_day: string; created_at: string;
  item_id: number; item: string; owner_id: string; owner: string; renter_id: string; renter: string;
  price: number; deposit: number; pay_owner: number; paid_at: string | null; test: boolean;
};

export type Note = { id: number; body: string; created_at: string; author: string };
export type LogRow = { id: number; at: string; admin: string; action: string; target_type: string; target_id: string | null; reason: string };

export type UserDetail = {
  user: UserRow & { marketing: boolean; terms_at: string | null; email_verified: boolean; banned_until: string | null };
  items: ItemRow[]; bookings: BookingAdminRow[]; notes: Note[]; log: LogRow[];
};

export type BookingDetail = {
  booking: BookingAdminRow & {
    request_message: string; owner_fee: number; renter_fee: number; vat: number; units: number;
    responded_at: string | null; picked_up_at: string | null; completed_at: string | null; cancelled_at: string | null;
    pickup_ok_owner_at: string | null; pickup_ok_renter_at: string | null;
    owner_payment_sent_at: string | null; owner_payment_received_at: string | null;
    owner_phone: string; renter_phone: string; owner_email: string; renter_email: string; pickup_address: string;
  };
  payments: { id: number; kind: string; status: string; amount: number; provider: string; created_at: string }[];
  notes: Note[]; log: LogRow[];
};

export type ChatView = {
  messages: { id: number; sender: string; body: string; created_at: string }[];
  media: { id: number; uploader: string; url: string; type: 'image' | 'video'; created_at: string }[];
};

export type SearchHit = { kind: 'user' | 'item' | 'booking'; id: string; title: string; sub: string; href: string };

export const USER_ACTIONS = {
  suspend: 'השעיה', unsuspend: 'ביטול השעיה', resetStrikes: 'איפוס נקודות אמינות',
  verify: 'סימון זהות מאומתת', unverify: 'ביטול זהות מאומתת', trust: 'סימון משכיר אמין', untrust: 'ביטול משכיר אמין',
  makeAdmin: 'מינוי למנהל', removeAdmin: 'ביטול הרשאת מנהל',
} as const;
export type UserAction = keyof typeof USER_ACTIONS;

export const ITEM_ACTIONS = { pause: 'השהיה', activate: 'החזרה לאתר', remove: 'הסרה', feature: 'הוספה להמלצות שלנו', unfeature: 'הוצאה מההמלצות' } as const;
export type ItemAction = keyof typeof ITEM_ACTIONS;

/** Hebrew labels for the admin log. */
export const ACTION_LABEL: Record<string, string> = {
  ...Object.fromEntries(Object.entries(USER_ACTIONS).map(([k, v]) => [`user.${k}`, v])),
  ...Object.fromEntries(Object.entries(ITEM_ACTIONS).map(([k, v]) => [`item.${k}`, v])),
  'booking.cancel': 'ביטול הזמנה', 'booking.view_chat': 'צפייה בצ\'אט ובתמונות', 'user.message': 'שליחת מייל למשתמש',
  'user.view_private': 'צפייה בפרטים פרטיים', 'note.add': 'הוספת הערה', 'export.finance': 'ייצוא כספים לאקסל',
};
