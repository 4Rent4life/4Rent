// Shapes the admin API returns (server: lib/admin-server.ts, pages: components/admin/*).
import type { BookingStatus } from './booking';

export type Range = 7 | 30 | 90 | 0;   // days, 0 = all time

/** One "needs attention" group: what it is, why it matters, the first few cases. */
export type Attention = {
  key: 'waiting' | 'unpaid' | 'ownerCancels' | 'disputes' | 'failedMails' | 'suspended';
  label: string; explain: string; count: number; href: string;
  keys: string[];                       // every open case in the group (for 'סימון הכל כטופל'); empty = cannot be marked
  items: { key?: string; title: string; sub: string; href: string; tag?: string }[];
};

export type Overview = {
  range: Range;
  period: { from: string; to: string; prevFrom: string | null; prevTo: string | null };   // ISO days, Israel time
  kpi: {
    fees: { value: number; prev: number | null; test: number };      // agorot collected (real), previous period, test payments
    bookings: { value: number; prev: number | null };
    users: { value: number; prev: number | null; total: number };
    items: { value: number; prev: number | null; active: number };
  };
  funnel: { requested: number; approved: number; paid: number; pickedUp: number };
  series: { day: string; bookings: number; users: number; items: number }[];
  recent: { at: string; kind: 'user' | 'item' | 'booking'; title: string; sub: string; href: string; amount?: number }[];
  upcoming: { id: number; first_day: string; item: string; renter: string; owner: string; status: BookingStatus; amount: number }[];
  attention: Attention[];
  health: { jobAt: string | null; jobOk: boolean | null; mailsSent24h: number; mailsFailed24h: number };
  generatedAt: string;
};

export type UserRow = {
  id: string; first: string; last: string; email: string; phone: string; city: string | null;
  avatar: string | null; created_at: string; last_sign_in_at: string | null;
  is_admin: boolean; verified: boolean; trusted: boolean; strikes: number; suspended: boolean; test: boolean;
  items: number; bookings: number;
  /** Identity verification (Didit, migration 31) and the quiet staff exemption (migration 32). */
  id_status: IdStatus; id_exempt: boolean;
  /** The ID number Didit read (identity_documents, or identity_review_queue while a duplicate waits); staff only. */
  id_number: string | null; id_doc: string | null;
  /** While a duplicate waits: the user who already has this ID number. */
  id_dup_of: string | null;
  /** A past user (migration 35): when deleted, whether email and ID stay blocked, when the details were erased. */
  deleted_at: string | null; blocked: boolean; erased_at: string | null;
};
export type IdStatus = 'unverified' | 'pending' | 'in_review' | 'approved' | 'declined';

export type ItemRow = {
  id: number; title: string; status: string; category: string; city: string; price: number; unit: string;
  views: number; featured: boolean; created_at: string; owner_id: string; owner: string; cover: string | null; bookings: number; test: boolean;
};

export type BookingAdminRow = {
  id: number; status: BookingStatus; first_day: string; last_day: string; created_at: string; expires_at: string | null;
  item_id: number; item: string; owner_id: string; owner: string; renter_id: string; renter: string;
  price: number; deposit: number; pay_owner: number; paid_at: string | null; test: boolean;
  /** one side disagreed with the other side's return documentation (who disagreed, when) */
  dispute: { by: 'owner' | 'renter'; at: string } | null;
};

/** A report from a user about a listing, a person or a booking chat. */
export type ReportRow = {
  id: number; at: string; status: 'open' | 'in_review' | 'resolved' | 'dismissed'; reason: string; details: string;
  reporter: string; reporter_id: string; about: string; href: string;   // about: what was reported, in words
};
export const REPORT_ACTIONS = { review: 'בטיפול', resolve: 'טופל', dismiss: 'לא נמצאה בעיה' } as const;
export type ReportAction = keyof typeof REPORT_ACTIONS;

export type EmailRow = {
  id: number; at: string; status: 'queued' | 'sent' | 'failed' | 'fallback'; kind: string; to: string; user_id: string | null;
  error: string | null; why: string | null;   // why: the failure in plain Hebrew, with what to do
};

export type Note = { id: number; body: string; created_at: string; author: string };
export type LogRow = {
  id: number; at: string; admin: string; action: string; target_type: string; target_id: string | null; reason: string;
  target_label?: string;                                          // e.g. the user's name
};

export type UserDetail = {
  user: UserRow & { marketing: boolean; terms_at: string | null; email_verified: boolean; banned_until: string | null };
  items: ItemRow[]; bookings: BookingAdminRow[]; notes: Note[]; log: LogRow[];
};

export type BookingDetail = {
  booking: BookingAdminRow & {
    request_message: string; owner_fee: number; renter_fee: number; vat: number; units: number;
    responded_at: string | null; picked_up_at: string | null; completed_at: string | null; cancelled_at: string | null;
    terms_renter_at: string | null; terms_owner_at: string | null;
    owner_payment_sent_at: string | null; owner_payment_received_at: string | null;
    owner_phone: string; renter_phone: string; owner_email: string; renter_email: string; pickup_address: string;
  };
  payments: { id: number; kind: string; status: string; amount: number; provider: string; created_at: string }[];
  reports: HandoverReportRow[];
  notes: Note[]; log: LogRow[];
};

/** One side's handover or return documentation (migration 24), as staff see it. */
export type HandoverReportRow = {
  stage: 'pickup' | 'return'; side: 'owner' | 'renter'; submitted_at: string; no_media: boolean; note: string | null;
  outcome: 'ok' | 'issue' | null; answer: 'approved' | 'disputed' | 'no_answer' | null; answer_note: string | null; answered_at: string | null;
};

export type ChatView = {
  messages: { id: number; sender: string; body: string; created_at: string }[];
  media: { id: number; uploader: string; side: 'owner' | 'renter'; url: string; type: 'image' | 'video'; created_at: string;
    stage: 'pickup' | 'return'; taken_at: string | null; lat: number | null; lon: number | null; accuracy_m: number | null }[];   // when and where it was taken
};

export type SearchHit = { kind: 'user' | 'item' | 'booking'; id: string; title: string; sub: string; href: string };

export const USER_ACTIONS = {
  suspend: 'השעיה', unsuspend: 'ביטול השעיה', resetStrikes: 'איפוס נקודות אמינות',
  verify: 'סימון זהות מאומתת', unverify: 'ביטול זהות מאומתת', trust: 'סימון משכיר אמין', untrust: 'ביטול משכיר אמין',
  makeAdmin: 'מינוי למנהל', removeAdmin: 'ביטול הרשאת מנהל',
  idExempt: 'פטור מאימות ת״ז', idUnexempt: 'ביטול פטור מאימות ת״ז',
  idApprove: 'אישור ת״ז כפולה', idReject: 'דחיית ת״ז כפולה',
  restore: 'החזרת המשתמש', erase: 'מחיקת הפרטים',
} as const;
export type UserAction = keyof typeof USER_ACTIONS;

export const ITEM_ACTIONS = { pause: 'השהיה', activate: 'החזרה לאתר', remove: 'הסרה', feature: 'הוספה להמלצות שלנו', unfeature: 'הוצאה מההמלצות' } as const;
export type ItemAction = keyof typeof ITEM_ACTIONS;

/** Hebrew labels for the admin log. */
export const ACTION_LABEL: Record<string, string> = {
  ...Object.fromEntries(Object.entries(USER_ACTIONS).map(([k, v]) => [`user.${k}`, v])),
  ...Object.fromEntries(Object.entries(ITEM_ACTIONS).map(([k, v]) => [`item.${k}`, v])),
  'booking.cancel': 'ביטול הזמנה', 'booking.refund_done': 'סימון החזר כבוצע', 'booking.view_chat': 'צפייה בצ\'אט ובתמונות', 'user.message': 'שליחת מייל למשתמש',
  ...Object.fromEntries(Object.entries(REPORT_ACTIONS).map(([k, v]) => [`report.${k}`, `דיווח: ${v}`])),
  'user.view_private': 'צפייה בכרטיס משתמש', 'attention.handled': 'סימון כטופל', 'user.setCity': 'עדכון עיר', 'note.add': 'הוספת הערה', 'export.finance': 'ייצוא כספים לאקסל',
};

/** Admin links: details open on the list page (?id=), so moving between pages needs no server round trip. */
export const userHref = (id: string) => `/admin/users?id=${id}`;
export const bookingHref = (id: number | string) => `/admin/bookings?id=${id}`;
export const itemHref = (id: number | string) => `/admin/items?q=${id}`;
