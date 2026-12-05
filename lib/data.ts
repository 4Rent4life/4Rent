// Reference data and demo items. The reference data mirrors
// supabase/migrations/*_reference_data.sql; demo items mirror supabase/seed.sql
// and are used only when the site runs without Supabase settings.
import { listPrice } from './money';

export type PriceUnit = 'day' | 'weekend' | 'week' | 'event';

export type Item = {
  id: number;
  title: string;
  categoryId: string;
  price: number;            // shekels per unit that RENTERS see: the operating fee is inside, rounded up to a whole shekel (listPrice)
  ownerPrice: number;       // shekels per unit the owner set; the fees are computed from this
  unit: PriceUnit;
  city: string;
  regionId: string;
  lat: number;
  lon: number;
  ownerFirstName: string;
  ownerVerified: boolean;
  ownerTrusted: boolean;
  rating: number | null;
  reviews: number;
  views: number;
  featured: boolean;
  createdAt: string;
  fast?: boolean;           // "answers within an hour" (demo only for now)
  busy?: [number, number];  // demo only: days from today that are taken
  description?: string;
  photos?: string[];        // the owner's uploads (public URLs), main photo first
  videos?: string[];
  ownerId?: string;
  ownerAvatar?: string;     // public URL of the owner's profile photo
  // migration 19
  deposit?: number;         // shekels, optional: paid directly to the owner at pickup, returned at return
  ownerWeekPrice?: number;  // shekels the owner set for a full week (day items only)
  viewsWeek?: number;       // views in the last 7 days
  rentals30?: number;       // rentals in the last 30 days
  ownerJoined?: string;     // when the owner signed up
  ownerRentals?: number;    // rentals the owner completed or has paid
  ownerRating?: number | null;
  ownerRatingCount?: number;
  ownerResponseMin?: number | null;  // typical minutes to answer a request
  // migration 21
  newPrice?: number;        // shekels: what the owner says it costs new (their estimate)
};

export const UNIT_LABEL: Record<PriceUnit, string> = {
  day: 'ליום', weekend: 'לסופ״ש', week: 'לשבוע', event: 'לאירוע',
};

type Region = { id: string; label: string; cities: string[] };
export const REGIONS: Region[] = [
  { id: 'dan', label: 'גוש דן', cities: ['תל אביב', 'רמת גן', 'גבעתיים', 'בני ברק', 'חולון', 'פתח תקווה'] },
  { id: 'sharon', label: 'השרון', cities: ['הרצליה', 'רעננה', 'כפר סבא', 'הוד השרון', 'נתניה'] },
  { id: 'shfela', label: 'השפלה', cities: ['ראשון לציון', 'רחובות', 'מודיעין', 'אשדוד'] },
  { id: 'jlm', label: 'ירושלים והסביבה', cities: ['ירושלים', 'מבשרת ציון', 'בית שמש'] },
  { id: 'haifa', label: 'חיפה והקריות', cities: ['חיפה', 'קריית ביאליק', 'נשר'] },
  { id: 'north', label: 'הצפון והגליל', cities: ['עפולה', 'נצרת', 'כרמיאל', 'טבריה'] },
  { id: 'south', label: 'הדרום ובאר שבע', cities: ['באר שבע', 'עומר', 'אשקלון'] },
  { id: 'eilat', label: 'אילת והערבה', cities: ['אילת'] },
];

export const CITY: Record<string, [number, number]> = {
  'תל אביב': [32.08, 34.78], 'רמת גן': [32.07, 34.82], 'גבעתיים': [32.07, 34.81], 'בני ברק': [32.085, 34.835], 'חולון': [32.01, 34.78], 'פתח תקווה': [32.09, 34.88],
  'הרצליה': [32.165, 34.84], 'רעננה': [32.185, 34.87], 'כפר סבא': [32.175, 34.91], 'הוד השרון': [32.15, 34.89], 'נתניה': [32.32, 34.86],
  'ראשון לציון': [31.97, 34.80], 'רחובות': [31.89, 34.81], 'מודיעין': [31.90, 35.01], 'אשדוד': [31.80, 34.65],
  'ירושלים': [31.77, 35.21], 'מבשרת ציון': [31.80, 35.15], 'בית שמש': [31.75, 34.99],
  'חיפה': [32.79, 34.99], 'קריית ביאליק': [32.83, 35.08], 'נשר': [32.77, 35.04],
  'עפולה': [32.61, 35.29], 'נצרת': [32.70, 35.30], 'כרמיאל': [32.92, 35.30], 'טבריה': [32.79, 35.53],
  'באר שבע': [31.25, 34.79], 'עומר': [31.27, 34.85], 'אשקלון': [31.67, 34.57],
  'אילת': [29.56, 34.95],
};
export const regionOfCity = (city: string) => REGIONS.find(r => r.cities.includes(city));

export type Category = { id: string; label: string; icon: string; media: string; words: string; pilot?: boolean };
export const CATS: Category[] = [
  { id: 'all', label: 'הכול', icon: 'grid', media: 'm-brand', words: '' },
  { id: 'camping', label: 'קמפינג וטיולים', icon: 'tent', media: 'm-mint', words: 'קמפינג טיול אוהל שטח' },
  { id: 'electronics', label: 'אלקטרוניקה וגיימינג', icon: 'game', media: 'm-sky', words: 'אלקטרוניקה גיימינג קונסולה מקרן' },
  { id: 'photo', label: 'צילום ורחפנים', icon: 'camera', media: 'm-sun', words: 'צילום מצלמה רחפן וידאו' },
  { id: 'tools', label: 'כלי עבודה', icon: 'toolbox', media: 'm-peach', words: 'כלי עבודה מקדחה שיפוץ בית' },
  { id: 'sport', label: 'ספורט ואופניים', icon: 'cyclist', media: 'm-mint', words: 'ספורט אופניים ים סאפ צלילה' },
  { id: 'ski', label: 'סקי וחורף', icon: 'winter', media: 'm-ice', words: 'סקי שלג חורף מגפיים' },
  { id: 'party', label: 'אירועים ומסיבות', icon: 'party', media: 'm-rose', words: 'אירוע מסיבה רמקול יום הולדת הגברה' },
  { id: 'kids', label: 'תינוקות וילדים', icon: 'stroller', media: 'm-lilac', words: 'תינוק ילדים עגלה' },
  { id: 'travel', label: 'נסיעות ומזוודות', icon: 'suitcase', media: 'm-sand', words: 'נסיעה מזוודה טיסה רכב' },
  { id: 'music', label: 'כלי נגינה', icon: 'guitar', media: 'm-sun', words: 'מוזיקה נגינה גיטרה' },
  { id: 'clothing', label: 'ביגוד ואופנה', icon: 'hanger', media: 'm-rose', words: 'ביגוד בגד שמלה חליפה אופנה ערב' },
];
export const CAT: Record<string, Category> = Object.fromEntries(CATS.map(c => [c.id, c]));

// ---------------------------------------------------------------------------
// Demo items (same as supabase/seed.sql)
// ---------------------------------------------------------------------------
type Raw = [number, string, string, number, PriceUnit, string, string, number, number, number, boolean, boolean, boolean];
// id, category, title, price, unit, city, owner, rating, reviews, views, verified, fast, featured
const RAW: Raw[] = [
  [1, 'camping', 'אוהל משפחתי ל-6 אנשים', 90, 'day', 'פתח תקווה', 'אורי', 4.8, 31, 1240, true, true, true],
  [2, 'camping', 'חבילת קמפינג זוגית: אוהל, 2 שקי שינה ופויקה', 220, 'weekend', 'כפר סבא', 'דניאל', 4.7, 14, 860, false, true, false],
  [3, 'camping', 'שק שינה לחורף עד מינוס 5°', 40, 'day', 'רעננה', 'יואב', 4.6, 9, 310, false, false, false],
  [4, 'ski', 'ערכת סקי: מגפיים מידה 42, מקלות וקסדה', 250, 'week', 'חולון', 'רון', 4.8, 6, 540, true, false, false],
  [5, 'ski', 'חליפת סקי ומעיל, מידה M', 180, 'week', 'תל אביב', 'גל', 4.9, 11, 420, true, true, false],
  [6, 'electronics', 'פלייסטיישן 5 עם 2 שלטים', 70, 'day', 'רמת גן', 'עידו', 4.9, 27, 1580, true, true, true],
  [7, 'electronics', 'מקרן ביתי Full HD עם מסך נגלל', 60, 'day', 'גבעתיים', 'הדר', 4.7, 12, 690, false, false, false],
  [8, 'photo', 'מצלמת Sony A7 III עם עדשה', 180, 'day', 'תל אביב', 'נועם', 5.0, 19, 1320, true, false, true],
  [9, 'photo', 'רחפן DJI Mini 3 עם 3 סוללות', 150, 'day', 'הרצליה', 'אביב', 4.8, 8, 980, true, true, false],
  [10, 'photo', 'GoPro Hero 11 עם ערכת אביזרים', 60, 'day', 'נתניה', 'ליה', 4.9, 15, 730, false, true, false],
  [11, 'tools', 'מקדחה רוטטת וסט מקדחים', 45, 'day', 'פתח תקווה', 'אורי', 4.9, 40, 1100, true, true, true],
  [12, 'tools', 'מכונת שטיפה בלחץ', 80, 'day', 'חולון', 'משה', 4.6, 7, 450, false, false, false],
  [13, 'tools', 'סולם אלומיניום 3 מטר', 35, 'day', 'רעננה', 'שי', 4.8, 5, 260, false, true, false],
  [14, 'sport', 'אופני הרים 29 אינץ׳', 90, 'day', 'כפר סבא', 'תומר', 4.7, 13, 640, true, false, false],
  [15, 'sport', 'סאפ מתנפח עם משוט ומשאבה', 120, 'day', 'הרצליה', 'ים', 4.9, 22, 1450, true, true, true],
  [16, 'kids', 'עגלת טיולון קלה למטוס', 50, 'day', 'רמת גן', 'מיכל', 4.8, 16, 380, false, true, false],
  [17, 'kids', 'כיסא בטיחות לרכב, 0–4 שנים', 40, 'day', 'תל אביב', 'רותם', 5.0, 9, 290, true, false, false],
  [18, 'party', 'רמקול JBL PartyBox עם מיקרופון', 110, 'day', 'תל אביב', 'עומר', 4.9, 25, 1010, true, false, true],
  [19, 'party', 'מכונת פופקורן לאירועים', 90, 'event', 'פתח תקווה', 'קרן', 4.5, 4, 230, false, false, false],
  [20, 'travel', 'מזוודה קשיחה גדולה 28 אינץ׳', 35, 'day', 'גבעתיים', 'אלון', 4.7, 10, 340, false, false, false],
  [21, 'travel', 'ארגז גג לרכב 420 ליטר', 140, 'week', 'נתניה', 'אסף', 4.6, 6, 210, true, false, false],
  [22, 'music', 'גיטרה אקוסטית Yamaha עם נרתיק', 50, 'day', 'רמת גן', 'נגה', 4.9, 7, 270, false, true, false],
  [23, 'clothing', 'שמלת ערב סאטן, מידה 38', 450, 'event', 'רמת גן', 'שירה', 4.9, 23, 600, true, false, false],
  [24, 'clothing', 'חליפה כחולה לגבר, מידה 50', 250, 'event', 'הרצליה', 'איתי', 4.8, 5, 180, false, false, false],
  [25, 'camping', 'ערכת קמפינג משפחתית: אוהל, כיריים ופנס', 180, 'weekend', 'ירושלים', 'מאיר', 4.8, 18, 770, true, true, false],
  [26, 'photo', 'מצלמת Canon R6 לאירועים', 160, 'day', 'ירושלים', 'תמר', 4.9, 12, 640, true, false, false],
  [27, 'tools', 'מסור חשמלי עגול', 50, 'day', 'חיפה', 'סלים', 4.7, 9, 300, false, false, false],
  [28, 'sport', 'קיאק זוגי עם משוטים', 150, 'day', 'חיפה', 'ענבל', 4.9, 14, 920, true, true, true],
  [29, 'camping', 'שולחן וכיסאות קמפינג לקבוצה', 60, 'day', 'טבריה', 'אמיר', 4.6, 8, 410, false, false, false],
  [30, 'party', 'מערכת הגברה ומיקרופונים', 200, 'event', 'באר שבע', 'רוני', 4.8, 11, 520, true, false, false],
  [31, 'kids', 'לול מתקפל לתינוק', 30, 'day', 'באר שבע', 'ספיר', 4.9, 6, 190, false, true, false],
  [32, 'sport', 'ציוד שנורקל: מסכה, שנורקל וסנפירים', 40, 'day', 'אילת', 'דור', 4.9, 33, 1390, true, true, true],
  [33, 'electronics', 'נינטנדו סוויץ׳ עם 3 משחקים', 50, 'day', 'ראשון לציון', 'עדי', 4.8, 10, 610, false, true, false],
  [34, 'travel', 'מנשא אופניים לרכב', 70, 'week', 'מודיעין', 'יובל', 4.7, 5, 240, false, false, false],
  [35, 'music', 'קלידים חשמליים 61 קלידים', 60, 'day', 'כרמיאל', 'אלה', 4.8, 4, 170, false, true, false],
  [36, 'tools', 'גנרטור שקט 2.2 קילוואט', 120, 'day', 'רחובות', 'בועז', 4.7, 7, 350, true, false, false],
];

export const DEMO_ITEMS: Item[] = RAW.map(([id, categoryId, title, price, unit, city, owner, rating, reviews, views, verified, fast, featured]) => {
  const [la, lo] = CITY[city];
  return {
    id, title, categoryId, price: listPrice(price), ownerPrice: price, unit, city,
    regionId: regionOfCity(city)!.id,
    lat: la + (((id * 37) % 11) - 5) * 0.0035,
    lon: lo + (((id * 53) % 11) - 2) * 0.0035,
    ownerFirstName: owner, ownerVerified: verified, ownerTrusted: reviews >= 20,
    rating, reviews, views, featured, fast,
    createdAt: new Date(Date.UTC(2026, 10, 27) - (36 - id) * 864e5).toISOString(),
    busy: id % 4 === 0 ? [2, 9] : id % 6 === 1 ? [12, 18] : undefined,
  };
});
