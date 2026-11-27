// 4Rent demo front-end. Business rules:
// 7.5% commission from each side (15% total), VAT included (4Rent absorbs it),
// renter pays the "service deposit" (both fees) on site,
// the rest goes straight to the owner at pickup.
const FEE = 0.075;

/* ---------- geography ---------- */
const REGIONS = [
  { id: 'dan', label: 'גוש דן', cities: ['תל אביב', 'רמת גן', 'גבעתיים', 'בני ברק', 'חולון', 'פתח תקווה'] },
  { id: 'sharon', label: 'השרון', cities: ['הרצליה', 'רעננה', 'כפר סבא', 'הוד השרון', 'נתניה'] },
  { id: 'shfela', label: 'השפלה', cities: ['ראשון לציון', 'רחובות', 'מודיעין', 'אשדוד'] },
  { id: 'jlm', label: 'ירושלים והסביבה', cities: ['ירושלים', 'מבשרת ציון', 'בית שמש'] },
  { id: 'haifa', label: 'חיפה והקריות', cities: ['חיפה', 'קריית ביאליק', 'נשר'] },
  { id: 'north', label: 'הצפון והגליל', cities: ['עפולה', 'נצרת', 'כרמיאל', 'טבריה'] },
  { id: 'south', label: 'הדרום ובאר שבע', cities: ['באר שבע', 'עומר', 'אשקלון'] },
  { id: 'eilat', label: 'אילת והערבה', cities: ['אילת'] },
];
const CITY = {
  'תל אביב': [32.08, 34.78], 'רמת גן': [32.07, 34.82], 'גבעתיים': [32.07, 34.81], 'בני ברק': [32.085, 34.835], 'חולון': [32.01, 34.78], 'פתח תקווה': [32.09, 34.88],
  'הרצליה': [32.165, 34.84], 'רעננה': [32.185, 34.87], 'כפר סבא': [32.175, 34.91], 'הוד השרון': [32.15, 34.89], 'נתניה': [32.32, 34.86],
  'ראשון לציון': [31.97, 34.80], 'רחובות': [31.89, 34.81], 'מודיעין': [31.90, 35.01], 'אשדוד': [31.80, 34.65],
  'ירושלים': [31.77, 35.21], 'מבשרת ציון': [31.80, 35.15], 'בית שמש': [31.75, 34.99],
  'חיפה': [32.79, 34.99], 'קריית ביאליק': [32.83, 35.08], 'נשר': [32.77, 35.04],
  'עפולה': [32.61, 35.29], 'נצרת': [32.70, 35.30], 'כרמיאל': [32.92, 35.30], 'טבריה': [32.79, 35.53],
  'באר שבע': [31.25, 34.79], 'עומר': [31.27, 34.85], 'אשקלון': [31.67, 34.57],
  'אילת': [29.56, 34.95],
};
const regionOf = city => REGIONS.find(r => r.cities.includes(city));

const CATS = [
  { id: 'all', label: 'הכול', icon: 'grid' },
  { id: 'camping', label: 'קמפינג וטיולים', icon: 'tent', media: 'm-mint', words: 'קמפינג טיול אוהל שטח' },
  { id: 'electronics', label: 'אלקטרוניקה וגיימינג', icon: 'game', media: 'm-sky', words: 'אלקטרוניקה גיימינג קונסולה מקרן' },
  { id: 'photo', label: 'צילום ורחפנים', icon: 'camera', media: 'm-sun', words: 'צילום מצלמה רחפן וידאו' },
  { id: 'tools', label: 'כלי עבודה', icon: 'drill', media: 'm-peach', words: 'כלי עבודה מקדחה שיפוץ בית' },
  { id: 'sport', label: 'ספורט ואופניים', icon: 'bike', media: 'm-mint', words: 'ספורט אופניים ים סאפ צלילה' },
  { id: 'ski', label: 'סקי וחורף', icon: 'ski', media: 'm-ice', words: 'סקי שלג חורף מגפיים', pilot: true },
  { id: 'party', label: 'אירועים ומסיבות', icon: 'party', media: 'm-rose', words: 'אירוע מסיבה רמקול יום הולדת הגברה' },
  { id: 'kids', label: 'תינוקות וילדים', icon: 'stroller', media: 'm-lilac', words: 'תינוק ילדים עגלה' },
  { id: 'travel', label: 'נסיעות ומזוודות', icon: 'suitcase', media: 'm-sand', words: 'נסיעה מזוודה טיסה רכב' },
  { id: 'music', label: 'כלי נגינה', icon: 'guitar', media: 'm-sun', words: 'מוזיקה נגינה גיטרה' },
  { id: 'clothing', label: 'ביגוד ואופנה', icon: 'hanger', media: 'm-rose', words: 'ביגוד בגד שמלה חליפה אופנה ערב' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));

const ITEMS = [
  { id: 1, cat: 'camping', icon: 'tent', title: 'אוהל משפחתי ל-6 אנשים', price: 90, unit: 'ליום', city: 'פתח תקווה', owner: 'אורי', rating: 4.8, reviews: 31, views: 1240, verified: true, fast: true, rec: true },
  { id: 2, cat: 'camping', icon: 'bag', title: 'חבילת קמפינג זוגית: אוהל, 2 שקי שינה ופויקה', price: 220, unit: 'לסופ״ש', city: 'כפר סבא', owner: 'דניאל', rating: 4.7, reviews: 14, views: 860, fast: true },
  { id: 3, cat: 'camping', icon: 'sleep', title: 'שק שינה לחורף עד מינוס 5°', price: 40, unit: 'ליום', city: 'רעננה', owner: 'יואב', rating: 4.6, reviews: 9, views: 310 },
  { id: 4, cat: 'ski', icon: 'ski', title: 'ערכת סקי: מגפיים מידה 42, מקלות וקסדה', price: 250, unit: 'לשבוע', city: 'חולון', owner: 'רון', rating: 4.8, reviews: 6, views: 540, verified: true },
  { id: 5, cat: 'ski', icon: 'hanger', title: 'חליפת סקי ומעיל, מידה M', price: 180, unit: 'לשבוע', city: 'תל אביב', owner: 'גל', rating: 4.9, reviews: 11, views: 420, verified: true, fast: true },
  { id: 6, cat: 'electronics', icon: 'game', title: 'פלייסטיישן 5 עם 2 שלטים', price: 70, unit: 'ליום', city: 'רמת גן', owner: 'עידו', rating: 4.9, reviews: 27, views: 1580, verified: true, fast: true, rec: true },
  { id: 7, cat: 'electronics', icon: 'laptop', title: 'מקרן ביתי Full HD עם מסך נגלל', price: 60, unit: 'ליום', city: 'גבעתיים', owner: 'הדר', rating: 4.7, reviews: 12, views: 690 },
  { id: 8, cat: 'photo', icon: 'camera', title: 'מצלמת Sony A7 III עם עדשה', price: 180, unit: 'ליום', city: 'תל אביב', owner: 'נועם', rating: 5.0, reviews: 19, views: 1320, verified: true, rec: true },
  { id: 9, cat: 'photo', icon: 'camera', title: 'רחפן DJI Mini 3 עם 3 סוללות', price: 150, unit: 'ליום', city: 'הרצליה', owner: 'אביב', rating: 4.8, reviews: 8, views: 980, verified: true, fast: true },
  { id: 10, cat: 'photo', icon: 'camera', title: 'GoPro Hero 11 עם ערכת אביזרים', price: 60, unit: 'ליום', city: 'נתניה', owner: 'ליה', rating: 4.9, reviews: 15, views: 730, fast: true },
  { id: 11, cat: 'tools', icon: 'drill', title: 'מקדחה רוטטת וסט מקדחים', price: 45, unit: 'ליום', city: 'פתח תקווה', owner: 'אורי', rating: 4.9, reviews: 40, views: 1100, verified: true, fast: true, rec: true },
  { id: 12, cat: 'tools', icon: 'drill', title: 'מכונת שטיפה בלחץ', price: 80, unit: 'ליום', city: 'חולון', owner: 'משה', rating: 4.6, reviews: 7, views: 450 },
  { id: 13, cat: 'tools', icon: 'drill', title: 'סולם אלומיניום 3 מטר', price: 35, unit: 'ליום', city: 'רעננה', owner: 'שי', rating: 4.8, reviews: 5, views: 260, fast: true },
  { id: 14, cat: 'sport', icon: 'bike', title: 'אופני הרים 29 אינץ׳', price: 90, unit: 'ליום', city: 'כפר סבא', owner: 'תומר', rating: 4.7, reviews: 13, views: 640, verified: true },
  { id: 15, cat: 'sport', icon: 'bike', title: 'סאפ מתנפח עם משוט ומשאבה', price: 120, unit: 'ליום', city: 'הרצליה', owner: 'ים', rating: 4.9, reviews: 22, views: 1450, verified: true, fast: true, rec: true },
  { id: 16, cat: 'kids', icon: 'stroller', title: 'עגלת טיולון קלה למטוס', price: 50, unit: 'ליום', city: 'רמת גן', owner: 'מיכל', rating: 4.8, reviews: 16, views: 380, fast: true },
  { id: 17, cat: 'kids', icon: 'stroller', title: 'כיסא בטיחות לרכב, 0–4 שנים', price: 40, unit: 'ליום', city: 'תל אביב', owner: 'רותם', rating: 5.0, reviews: 9, views: 290, verified: true },
  { id: 18, cat: 'party', icon: 'party', title: 'רמקול JBL PartyBox עם מיקרופון', price: 110, unit: 'ליום', city: 'תל אביב', owner: 'עומר', rating: 4.9, reviews: 25, views: 1010, verified: true, rec: true },
  { id: 19, cat: 'party', icon: 'party', title: 'מכונת פופקורן לאירועים', price: 90, unit: 'לאירוע', city: 'פתח תקווה', owner: 'קרן', rating: 4.5, reviews: 4, views: 230 },
  { id: 20, cat: 'travel', icon: 'suitcase', title: 'מזוודה קשיחה גדולה 28 אינץ׳', price: 35, unit: 'ליום', city: 'גבעתיים', owner: 'אלון', rating: 4.7, reviews: 10, views: 340 },
  { id: 21, cat: 'travel', icon: 'suitcase', title: 'ארגז גג לרכב 420 ליטר', price: 140, unit: 'לשבוע', city: 'נתניה', owner: 'אסף', rating: 4.6, reviews: 6, views: 210, verified: true },
  { id: 22, cat: 'music', icon: 'guitar', title: 'גיטרה אקוסטית Yamaha עם נרתיק', price: 50, unit: 'ליום', city: 'רמת גן', owner: 'נגה', rating: 4.9, reviews: 7, views: 270, fast: true },
  { id: 23, cat: 'clothing', icon: 'dress', title: 'שמלת ערב סאטן, מידה 38', price: 450, unit: 'לאירוע', city: 'רמת גן', owner: 'שירה', rating: 4.9, reviews: 23, views: 600, verified: true },
  { id: 24, cat: 'clothing', icon: 'hanger', title: 'חליפה כחולה לגבר, מידה 50', price: 250, unit: 'לאירוע', city: 'הרצליה', owner: 'איתי', rating: 4.8, reviews: 5, views: 180 },
  { id: 25, cat: 'camping', icon: 'tent', title: 'ערכת קמפינג משפחתית: אוהל, כיריים ופנס', price: 180, unit: 'לסופ״ש', city: 'ירושלים', owner: 'מאיר', rating: 4.8, reviews: 18, views: 770, verified: true, fast: true },
  { id: 26, cat: 'photo', icon: 'camera', title: 'מצלמת Canon R6 לאירועים', price: 160, unit: 'ליום', city: 'ירושלים', owner: 'תמר', rating: 4.9, reviews: 12, views: 640, verified: true },
  { id: 27, cat: 'tools', icon: 'drill', title: 'מסור חשמלי עגול', price: 50, unit: 'ליום', city: 'חיפה', owner: 'סלים', rating: 4.7, reviews: 9, views: 300 },
  { id: 28, cat: 'sport', icon: 'bike', title: 'קיאק זוגי עם משוטים', price: 150, unit: 'ליום', city: 'חיפה', owner: 'ענבל', rating: 4.9, reviews: 14, views: 920, verified: true, fast: true, rec: true },
  { id: 29, cat: 'camping', icon: 'bag', title: 'שולחן וכיסאות קמפינג לקבוצה', price: 60, unit: 'ליום', city: 'טבריה', owner: 'אמיר', rating: 4.6, reviews: 8, views: 410 },
  { id: 30, cat: 'party', icon: 'party', title: 'מערכת הגברה ומיקרופונים', price: 200, unit: 'לאירוע', city: 'באר שבע', owner: 'רוני', rating: 4.8, reviews: 11, views: 520, verified: true },
  { id: 31, cat: 'kids', icon: 'stroller', title: 'לול מתקפל לתינוק', price: 30, unit: 'ליום', city: 'באר שבע', owner: 'ספיר', rating: 4.9, reviews: 6, views: 190, fast: true },
  { id: 32, cat: 'sport', icon: 'bike', title: 'ציוד שנורקל: מסכה, שנורקל וסנפירים', price: 40, unit: 'ליום', city: 'אילת', owner: 'דור', rating: 4.9, reviews: 33, views: 1390, verified: true, fast: true, rec: true },
  { id: 33, cat: 'electronics', icon: 'game', title: 'נינטנדו סוויץ׳ עם 3 משחקים', price: 50, unit: 'ליום', city: 'ראשון לציון', owner: 'עדי', rating: 4.8, reviews: 10, views: 610, fast: true },
  { id: 34, cat: 'travel', icon: 'suitcase', title: 'מנשא אופניים לרכב', price: 70, unit: 'לשבוע', city: 'מודיעין', owner: 'יובל', rating: 4.7, reviews: 5, views: 240 },
  { id: 35, cat: 'music', icon: 'guitar', title: 'קלידים חשמליים 61 קלידים', price: 60, unit: 'ליום', city: 'כרמיאל', owner: 'אלה', rating: 4.8, reviews: 4, views: 170 },
  { id: 36, cat: 'tools', icon: 'drill', title: 'גנרטור שקט 2.2 קילוואט', price: 120, unit: 'ליום', city: 'רחובות', owner: 'בועז', rating: 4.7, reviews: 7, views: 350, verified: true },
];
const today0 = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); })();
ITEMS.forEach(it => {
  const [la, lo] = CITY[it.city];
  it.lat = la + (((it.id * 37) % 11) - 5) * 0.0035;
  it.lon = lo + (((it.id * 53) % 11) - 2) * 0.0035; // biased east so coastal cities stay on land
  // a few items are already booked on some dates, so the date search matters
  if (it.id % 4 === 0) it.busy = [2, 9];
  else if (it.id % 6 === 1) it.busy = [12, 18];
});

const RAILS = [
  { id: 'rec', title: () => 'ההמלצות שלנו', icon: 'award', pick: l => l.filter(i => i.rec) },
  { id: 'new', title: () => state.region ? `חדש להשכרה ב${regionLabel(state.region)}` : 'חדש להשכרה', icon: 'sparkle', pick: l => [32, 25, 28, 22, 36, 13, 30, 9, 17, 33, 26, 35, 31, 34, 27, 29].map(id => l.find(i => i.id === id)).filter(Boolean).slice(0, 10) },
  { id: 'views', title: () => 'הנצפים ביותר', icon: 'eye', meta: 'views', pick: l => [...l].sort((a, b) => b.views - a.views).slice(0, 10) },
  { id: 'rated', title: () => 'המדורגים הכי גבוה', icon: 'star', meta: 'reviews', pick: l => [...l].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews).slice(0, 10) },
];

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// whole shekels stay whole (₪90); otherwise show agorot (₪67.50)
const ils = n => {
  const v = Math.round(n * 100) / 100;
  const whole = Number.isInteger(v);
  return '₪' + v.toLocaleString('he-IL', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
};
const icon = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const kViews = n => n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'K' : n;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('4rent:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('4rent:' + k, JSON.stringify(v)); } catch { } },
};

function split(price) {
  // same rounding as the database: whole agorot
  const renterFee = Math.round(price * FEE * 100) / 100, ownerFee = renterFee;
  const deposit = renterFee + ownerFee;   // VAT included
  const rest = price - ownerFee;
  return { ownerFee, deposit, rest, total: deposit + rest, net: rest };
}
function km(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const kmText = d => d < 1 ? `${Math.round(d * 1000 / 50) * 50} מ׳` : `${d < 10 ? d.toFixed(1) : Math.round(d)} ק״מ`;

/* ---------- region select ---------- */
const regionSel = $('#region');
regionSel.innerHTML = '<option value="">כל הארץ</option>' + REGIONS.map(r =>
  `<optgroup label="${r.label}"><option value="r:${r.id}">כל ${r.label}</option>${r.cities.map(c => `<option value="c:${c}">${c}</option>`).join('')}</optgroup>`).join('');
$('#pCity').innerHTML = REGIONS.map(r => `<optgroup label="${r.label}">${r.cities.map(c => `<option>${c}</option>`).join('')}</optgroup>`).join('');
function regionLabel(v) {
  if (!v) return 'כל הארץ';
  return v.startsWith('r:') ? REGIONS.find(r => r.id === v.slice(2)).label : v.slice(2);
}

/* ---------- categories carousel ---------- */
const state = { cat: 'all', q: '', region: '', view: 'list' };
$('#catRow').innerHTML = CATS.map(c => `
  <li><button class="cat${c.id === 'all' ? ' is-active' : ''}" type="button" data-cat="${c.id}" aria-pressed="${c.id === 'all'}">
    <span class="cat-ic ${c.media || 'm-brand'}">${icon(c.icon)}</span>
    <span class="cat-name">${c.label}</span>${c.pilot ? '<span class="pill-mini">פיילוט</span>' : ''}
  </button></li>`).join('');

function setCat(id) {
  state.cat = id;
  $$('.cat').forEach(b => { const on = b.dataset.cat === id; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on); });
  render();
}
$('#catRow').addEventListener('click', e => { const b = e.target.closest('.cat'); if (b) setCat(b.dataset.cat); });

/* ---------- filtering ---------- */
function freeOn(it, p) {
  if (!p || !p.start || !it.busy) return true;
  const s = (p.start - today0) / 864e5, e = ((p.end || p.start) - today0) / 864e5;
  return e < it.busy[0] || s > it.busy[1];
}
function matches(it) {
  if (state.cat !== 'all' && it.cat !== state.cat) return false;
  if (state.region.startsWith('r:') && regionOf(it.city).id !== state.region.slice(2)) return false;
  if (state.region.startsWith('c:') && it.city !== state.region.slice(2)) return false;
  if (!freeOn(it, searchPicker)) return false;
  const q = state.q.trim();
  if (q) {
    const hay = it.title + ' ' + CAT[it.cat].label + ' ' + CAT[it.cat].words;
    if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
  }
  return true;
}
const filtersActive = () => state.cat !== 'all' || state.q.trim() || state.region || searchPicker.start;

/* ---------- cards & rails ---------- */
const favs = new Set(store.get('favs') || []);
function card(it, meta) {
  const c = CAT[it.cat];
  const metaLine = meta === 'views' ? `${icon('eye')}${kViews(it.views)} צפיות` : meta === 'reviews' ? `${it.reviews} דירוגים` : '';
  return `
  <li class="rail-item">
    <article class="card" tabindex="0" role="button" data-id="${it.id}" aria-label="${it.title}, ${it.price} שקלים ${it.unit}, ${it.city}">
      <div class="card-media ${c.media}">
        ${icon(it.icon)}
        <button class="fav" type="button" aria-label="שמירת ${it.title}" aria-pressed="${user && favs.has(it.id)}" data-fav="${it.id}">${icon('heart')}</button>
        <div class="badges">
          ${c.pilot ? '<span class="badge pilot">פיילוט חורף</span>' : ''}
          ${it.verified ? `<span class="badge ok">${icon('shield')}מאומת</span>` : ''}
          ${it.fast ? `<span class="badge fast">${icon('clock')}עונה תוך שעה</span>` : ''}
        </div>
      </div>
      <div class="card-body">
        <h3 class="card-title">${it.title}</h3>
        <div class="card-meta">${icon('pin')}${it.city} · ${it.owner}</div>
        <div class="card-foot">
          <span class="price">₪${it.price} <small>${it.unit}</small></span>
          <span class="rating">${icon('star')}${it.rating.toFixed(1)}${metaLine ? `<small>${metaLine}</small>` : ''}</span>
        </div>
      </div>
    </article>
  </li>`;
}

function render() {
  const pool = ITEMS.filter(matches);
  const active = filtersActive();
  if (!active && state.view === 'map') setView('list', true);

  let any = false;
  $('#rails').innerHTML = RAILS.map(r => {
    const list = r.pick(pool);
    if (!list.length) return '';
    any = true;
    const title = r.title();
    return `
    <section class="rail" aria-labelledby="rail-${r.id}">
      <div class="rail-head">
        <h2 id="rail-${r.id}">${icon(r.icon, 'rail-ic')}${title}</h2>
        <div class="rail-ctrl">
          <button class="scroll-btn" type="button" aria-label="הקודם ב${title}" data-scroll="track-${r.id}" data-dir="-1">${icon('chev-r')}</button>
          <button class="scroll-btn" type="button" aria-label="הבא ב${title}" data-scroll="track-${r.id}" data-dir="1">${icon('chev-l')}</button>
        </div>
      </div>
      <ul class="rail-track" id="track-${r.id}">${list.map(it => card(it, r.meta)).join('')}</ul>
    </section>`;
  }).join('');
  $('#empty').hidden = any;

  $('#resultsBar').hidden = !active;
  if (active) {
    const parts = [];
    if (state.cat !== 'all') parts.push(CAT[state.cat].label);
    if (state.q.trim()) parts.push(`״${state.q.trim()}״`);
    parts.push(regionLabel(state.region));
    if (searchPicker.start) parts.push(searchPicker.text());
    $('#filterState').innerHTML = `<b>${parts.join(' · ')}</b> <span class="fs-count">${pool.length} פריטים</span> <button type="button" class="link-btn" data-clear>ניקוי</button>`;
  }
  $('#rails').hidden = state.view === 'map' || !any;
  $('#mapView').hidden = state.view !== 'map' || !any;
  if (state.view === 'map' && any) renderMap(pool);
  updateScrollBtns();
}

/* horizontal scroll buttons (RTL: "next" moves left) */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-scroll]');
  if (!b) return;
  const track = document.getElementById(b.dataset.scroll);
  track.scrollBy({ left: -(+b.dataset.dir) * track.clientWidth * 0.85, behavior: reduced() ? 'auto' : 'smooth' });
});
function updateScrollBtns() {
  $$('[data-scroll]').forEach(b => {
    const t = document.getElementById(b.dataset.scroll);
    if (!t) return;
    const max = t.scrollWidth - t.clientWidth, pos = Math.abs(t.scrollLeft);
    b.disabled = max < 4 || (+b.dataset.dir === 1 ? pos >= max - 4 : pos <= 4);
  });
}
document.addEventListener('scroll', e => { if (e.target.classList && (e.target.classList.contains('rail-track') || e.target.id === 'catRow')) updateScrollBtns(); }, true);
window.addEventListener('resize', () => { updateScrollBtns(); if (state.view === 'map') render(); });

/* clear filters */
document.addEventListener('click', e => {
  if (!e.target.closest('[data-clear]')) return;
  $('#q').value = $('#tq').value = ''; regionSel.value = '';
  state.q = ''; state.region = '';
  searchPicker.set(null, null);
  setView('list', true);
  setCat('all');
});

/* open card / favorite (rails, map list, favorites panel) */
document.addEventListener('click', e => {
  const fav = e.target.closest('[data-fav]');
  if (fav) { e.stopPropagation(); toggleFav(+fav.dataset.fav); return; }
  const c = e.target.closest('.card, .ml-item, .fav-item-open');
  if (c && c.dataset.id) openItem(+c.dataset.id);
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card, .ml-item')) { e.preventDefault(); openItem(+e.target.dataset.id); }
});

/* ---------- search ---------- */
const goToItems = () => $('#items').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' });
$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  state.q = $('#q').value; state.region = regionSel.value;
  $('#tq').value = state.q;
  searchPicker.close();
  render(); goToItems();
});
$('#topSearch').addEventListener('submit', e => {
  e.preventDefault();
  state.q = $('#tq').value; $('#q').value = state.q;
  render(); goToItems();
});
$$('a[data-cat]').forEach(a => a.addEventListener('click', () => setCat(a.dataset.cat)));
const searchPicker = new DatePicker($('#searchDates'), { valueEl: $('#searchDatesVal'), placeholder: 'בחירת תאריכים' });

/* ---------- map view ---------- */
// Simplified outline of Israel and the coastline (lat, lon). Drawn as SVG, no map tiles needed.
const LAND = [[33.09, 35.10], [33.01, 35.09], [32.93, 35.07], [32.82, 34.96], [32.69, 34.94], [32.50, 34.89], [32.33, 34.85], [32.16, 34.79], [32.08, 34.77], [32.02, 34.74], [31.80, 34.64], [31.67, 34.55], [31.59, 34.49], [31.32, 34.27], [31.22, 34.27], [30.60, 34.53], [30.00, 34.73], [29.50, 34.90], [29.55, 34.98], [30.00, 35.10], [30.50, 35.17], [30.95, 35.37], [31.10, 35.40], [31.50, 35.48], [31.76, 35.55], [32.00, 35.55], [32.40, 35.55], [32.70, 35.57], [32.75, 35.75], [33.00, 35.85], [33.25, 35.80], [33.33, 35.62], [33.28, 35.58], [33.10, 35.50], [33.08, 35.30]];
const SEA = [[33.09, 35.10], ...LAND.slice(1, 15), [31.10, 33.80], [31.10, 32.80], [33.60, 32.80], [33.60, 35.10]];
const RED_SEA = [[29.50, 34.90], [29.55, 34.98], [29.20, 34.93], [28.90, 34.80], [28.90, 34.60]];
const KINNERET = [[32.88, 35.59], [32.85, 35.64], [32.79, 35.65], [32.71, 35.59], [32.76, 35.53], [32.84, 35.54]];
const DEAD_SEA = [[31.77, 35.55], [31.60, 35.56], [31.35, 35.50], [31.10, 35.43], [31.15, 35.39], [31.45, 35.45], [31.70, 35.47]];
const COS = Math.cos(31.5 * Math.PI / 180);
const U = 1000; // projected units per degree (large numbers keep SVG rendering precise)
const proj = ([la, lo]) => [lo * COS * U, -la * U];
const pts = arr => arr.map(p => proj(p).map(v => v.toFixed(1)).join(',')).join(' ');

const mapState = { zoom: 1, selected: null, user: null, userExact: false, asked: false };

function locateUser(cb) {
  if (mapState.asked) return cb();
  mapState.asked = true;
  if (!navigator.geolocation) return cb();
  let done = false;
  const finish = () => { if (!done) { done = true; cb(); } };
  setTimeout(finish, 3500);
  try {
    navigator.geolocation.getCurrentPosition(p => {
      const { latitude: la, longitude: lo } = p.coords;
      if (la > 29.4 && la < 33.4 && lo > 34.2 && lo < 35.9) { mapState.user = [la, lo]; mapState.userExact = true; }
      finish();
    }, finish, { timeout: 3000, maximumAge: 600000 });
  } catch { finish(); }
}
function fallbackUser() {
  if (state.region.startsWith('c:')) { const c = CITY[state.region.slice(2)]; return [c[0] + 0.006, c[1] + 0.012]; }
  if (state.region.startsWith('r:')) {
    const r = REGIONS.find(x => x.id === state.region.slice(2)), c = CITY[r.cities[0]];
    return [c[0] + 0.006, c[1] + 0.012];
  }
  return [32.075, 34.80];
}

function renderMap(pool) {
  const host = $('#mapView');
  const user = mapState.userExact ? mapState.user : fallbackUser();
  const withDist = pool.map(it => ({ it, d: km(user, [it.lat, it.lon]) })).sort((a, b) => a.d - b.d);

  // bounds: the region asked for, the results and the user
  let pointsForBounds = withDist.map(x => [x.it.lat, x.it.lon]);
  if (state.region.startsWith('r:')) pointsForBounds = pointsForBounds.concat(REGIONS.find(x => x.id === state.region.slice(2)).cities.map(c => CITY[c]));
  if (!state.region) pointsForBounds = withDist.slice(0, 8).map(x => [x.it.lat, x.it.lon]);
  pointsForBounds.push(user);
  const P = pointsForBounds.map(proj);
  let x0 = Math.min(...P.map(p => p[0])), x1 = Math.max(...P.map(p => p[0]));
  let y0 = Math.min(...P.map(p => p[1])), y1 = Math.max(...P.map(p => p[1]));
  const minSpan = 0.07 * U;
  let w = Math.max(x1 - x0, minSpan), h = Math.max(y1 - y0, minSpan);
  let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  w *= 1.35 / mapState.zoom; h *= 1.35 / mapState.zoom;

  host.innerHTML = `
    <div class="map-wrap">
      <div class="map" id="mapCanvas" role="region" aria-label="מפת התוצאות ב${regionLabel(state.region)}"></div>
      <aside class="map-list" aria-label="התוצאות לפי מרחק">
        <p class="ml-head">${withDist.length} פריטים, מהקרוב לרחוק</p>
        <ul>${withDist.map(({ it, d }) => `
          <li><div class="ml-item" tabindex="0" role="button" data-id="${it.id}" aria-label="${it.title}, ${kmText(d)} ממך, ${it.price} שקלים ${it.unit}">
            <span class="ml-ic ${CAT[it.cat].media}">${icon(it.icon)}</span>
            <span class="ml-txt"><b>${it.title}</b><span>${it.city} · ${icon('star')}${it.rating.toFixed(1)}</span></span>
            <span class="ml-side"><b>₪${it.price}</b><small>${it.unit}</small><span class="ml-dist">${kmText(d)}</span></span>
          </div></li>`).join('')}</ul>
      </aside>
    </div>`;

  const canvas = $('#mapCanvas');
  const A = canvas.clientWidth / canvas.clientHeight;
  if (w / h > A) h = w / A; else w = h * A;
  x0 = cx - w / 2; y0 = cy - h / 2;
  const pos = ll => { const [x, y] = proj(ll); return [((x - x0) / w) * 100, ((y - y0) / h) * 100]; };

  // distance rings around the user
  const spanKm = (h / U) * 111;
  const nice = [1, 2, 5, 10, 20, 25, 50, 100, 200];
  const step = nice.find(n => n >= spanKm / 5) || 200;
  const [ux, uy] = proj(user);
  let rings = '';
  for (let k = 1; k <= 3; k++) rings += `<circle cx="${ux}" cy="${uy}" r="${((step * k) / 111) * U}" class="ring"/>`;

  const cityLabels = Object.entries(CITY).filter(([, ll]) => { const [l, t] = pos(ll); return l > 2 && l < 98 && t > 3 && t < 97; });
  canvas.innerHTML = `
    <svg class="map-svg" viewBox="${x0} ${y0} ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <rect x="${x0}" y="${y0}" width="${w}" height="${h}" class="land-out"/>
      <polygon points="${pts(SEA)}" class="sea"/><polygon points="${pts(RED_SEA)}" class="sea"/>
      <polygon points="${pts(LAND)}" class="land"/>
      <polygon points="${pts(KINNERET)}" class="lake"/><polygon points="${pts(DEAD_SEA)}" class="lake"/>
      ${rings}
    </svg>
    ${[1, 2, 3].map(k => { const [l, t] = pos([user[0] + (step * k) / 111, user[1]]); return t > 2 ? `<span class="ring-label" style="left:${l}%;top:${t}%">${step * k} ק״מ</span>` : ''; }).join('')}
    ${cityLabels.map(([n, ll]) => { const [l, t] = pos(ll); return `<span class="city-label" style="left:${l}%;top:${t}%">${n}</span>`; }).join('')}
    ${withDist.map(({ it }) => { const [l, t] = pos([it.lat, it.lon]); return `<button type="button" class="pin ${CAT[it.cat].media}${mapState.selected === it.id ? ' is-on' : ''}" data-pin="${it.id}" style="left:${l}%;top:${t}%" aria-label="${it.title}, ₪${it.price} ${it.unit}">${icon(it.icon)}<b>₪${it.price}</b></button>`; }).join('')}
    <div class="me" style="left:${pos(user)[0]}%;top:${pos(user)[1]}%"><span class="me-dot"></span><span class="me-label">${mapState.userExact ? 'את/ה כאן' : 'מיקום משוער שלך'}</span></div>
    <div class="map-ctrl">
      <button type="button" class="map-btn" data-zoom="1.6" aria-label="התקרבות">${icon('plus')}</button>
      <button type="button" class="map-btn" data-zoom="0.625" aria-label="התרחקות"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
      <button type="button" class="map-btn" data-zoom="reset" aria-label="איפוס התצוגה">${icon('locate')}</button>
    </div>
    <div class="map-pop" id="mapPop" hidden></div>`;
  if (mapState.selected && withDist.find(x => x.it.id === mapState.selected)) showPop(mapState.selected, withDist);
  canvas.onclick = e => {
    const z = e.target.closest('[data-zoom]');
    if (z) { mapState.zoom = z.dataset.zoom === 'reset' ? 1 : Math.min(8, Math.max(0.4, mapState.zoom * +z.dataset.zoom)); render(); return; }
    const p = e.target.closest('[data-pin]');
    if (p) { mapState.selected = +p.dataset.pin; $$('.pin', canvas).forEach(x => x.classList.toggle('is-on', x === p)); showPop(mapState.selected, withDist); return; }
    if (!e.target.closest('.map-pop')) { mapState.selected = null; $('#mapPop').hidden = true; $$('.pin', canvas).forEach(x => x.classList.remove('is-on')); }
  };
  $$('.ml-item', host).forEach(li => {
    li.addEventListener('mouseenter', () => { const p = canvas.querySelector(`[data-pin="${li.dataset.id}"]`); p && p.classList.add('is-hover'); });
    li.addEventListener('mouseleave', () => $$('.pin.is-hover', canvas).forEach(p => p.classList.remove('is-hover')));
  });
}
function showPop(id, withDist) {
  const { it, d } = withDist.find(x => x.it.id === id);
  const pop = $('#mapPop');
  pop.innerHTML = `
    <div class="pop-media ${CAT[it.cat].media}">${icon(it.icon)}</div>
    <div class="pop-txt"><b>${it.title}</b><span>${it.city} · ${kmText(d)} ממך</span><span class="pop-price">₪${it.price} <small>${it.unit}</small></span></div>
    <button type="button" class="btn-primary pop-btn" data-id="${it.id}">לפרטים</button>`;
  pop.hidden = false;
  pop.querySelector('.pop-btn').onclick = () => openItem(it.id);
}
function setView(v, silent) {
  state.view = v;
  $$('.vt-btn').forEach(b => { const on = b.dataset.view === v; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
  if (!silent) {
    if (v === 'map') locateUser(() => render()); else render();
  }
}
$$('.vt-btn').forEach(b => b.addEventListener('click', () => { mapState.zoom = 1; setView(b.dataset.view); }));

/* ---------- account (demo) ----------
   Same rules as the database: username 3–20 of a-z 0-9 _ . (not case-sensitive),
   password 8+ with a letter and a digit, phone verified by a 6-digit SMS code.
   In the real site the server checks the password through Supabase; this demo
   keeps accounts in this browser only, with the password stored as a hash. */
const USER_RE = /^[a-z0-9_.]{3,20}$/;
const PASS_RE = /^(?=.*[A-Za-zא-ת])(?=.*\d).{8,}$/;
const RESERVED = ['admin', 'support', '4rent', 'root'];
let user = store.get('user');
if (user && !user.username) user = null;   // accounts from the older phone-only demo
let pending = null;
const gate = $('#gateModal'), loginModal = $('#loginModal'), panel = $('#panel');
const accounts = () => store.get('accounts') || [];
const normUser = s => s.trim().toLowerCase();
const phoneDigits = s => s.replace(/\D/g, '');
const fmtPhone = d => `${d.slice(0, 3)}-${d.slice(3)}`;
async function hashPass(username, pass) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('4rent:' + username + ':' + pass));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch { return 'plain:' + pass; }   // no WebCrypto (plain http on a LAN address)
}
function setErr(id, msg, inputId) {
  $('#' + id).textContent = msg || '';
  if (inputId) $('#' + inputId).setAttribute('aria-invalid', msg ? 'true' : 'false');
  return !msg;
}

function requireLogin(action, text) {
  if (user) return action();
  pending = action;
  $('#gateText').textContent = text || 'פריטים שאהבתם והתראות זמינים רק למשתמשים מחוברים.';
  gate.showModal();
}
$('#gateLogin').addEventListener('click', () => { gate.close(); openLogin('in'); });
$('#loginBtn').addEventListener('click', () => openLogin('in'));

function showAuth(view) {   // 'in' | 'up' | 'reset'
  $('#signInForm').hidden = view !== 'in';
  $('#signUpForm').hidden = view !== 'up';
  $('#resetForm').hidden = view !== 'reset';
  $('.auth-tabs').hidden = view === 'reset';
  [['tabIn', 'in'], ['tabUp', 'up']].forEach(([id, v]) => {
    $('#' + id).setAttribute('aria-selected', view === v);
    $('#' + id).tabIndex = view === v ? 0 : -1;
  });
  if (view === 'up') { $('#upStep1').hidden = false; $('#upStep2').hidden = true; }
  if (view === 'reset') { $('#rsStep1').hidden = false; $('#rsStep2').hidden = true; }
  $$('.auth .err').forEach(e => { e.textContent = ''; });
  const first = { in: '#inUser', up: '#upFirst', reset: '#rsUser' }[view];
  setTimeout(() => $(first).focus(), 30);
}
function openLogin(view = 'in') {
  const logged = !!user;
  $('#authView').hidden = logged; $('#accountView').hidden = !logged;
  if (logged) {
    $('#accName').textContent = `${user.first} ${user.last}`;
    $('#accUser').textContent = user.username;
    $('#accPhone').textContent = fmtPhone(user.phone);
  } else showAuth(view);
  loginModal.showModal();
}
$('#tabIn').addEventListener('click', () => showAuth('in'));
$('#tabUp').addEventListener('click', () => showAuth('up'));
$('.auth-tabs').addEventListener('keydown', e => {   // arrow keys between tabs (RTL)
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const up = $('#tabIn').getAttribute('aria-selected') === 'true'; showAuth(up ? 'up' : 'in'); $(up ? '#tabUp' : '#tabIn').focus(); }
});
$$('[data-go]').forEach(b => b.addEventListener('click', () => showAuth(b.dataset.go)));
$('#forgotBtn').addEventListener('click', () => { $('#rsUser').value = $('#inUser').value; showAuth('reset'); });
$$('.pw-toggle').forEach(b => b.addEventListener('click', () => {
  const inp = $('#' + b.dataset.pw), show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  b.textContent = show ? 'הסתרה' : 'הצגה';
  b.setAttribute('aria-pressed', show);
}));

function signedIn(acc, message) {
  user = { username: acc.username, first: acc.first, last: acc.last, phone: acc.phone };
  store.set('user', user);
  loginModal.close();
  $$('.auth input').forEach(i => { i.value = ''; });
  updateAccountUI(); render();
  toast(message);
  if (pending) { const a = pending; pending = null; setTimeout(a, 150); }
}

// Sign in
$('#signInForm').addEventListener('submit', async e => {
  e.preventDefault();
  const u = normUser($('#inUser').value), p = $('#inPass').value;
  if (!u || !p) { setErr('inErr', 'כתבו שם משתמש וסיסמה'); (u ? $('#inPass') : $('#inUser')).focus(); return; }
  const acc = accounts().find(a => a.username === u);
  if (!acc || acc.hash !== await hashPass(u, p)) {
    setErr('inErr', 'שם המשתמש או הסיסמה לא נכונים');   // never say which one
    $('#inPass').value = ''; $('#inPass').focus();
    return;
  }
  signedIn(acc, `שלום ${acc.first}, התחברת בהצלחה`);
});

// Sign up: live username check
let userCheck;
$('#upUser').addEventListener('input', () => {
  clearTimeout(userCheck);
  const hint = $('#upUserHint');
  hint.className = 'hint-sm user-hint';
  userCheck = setTimeout(() => {
    const u = normUser($('#upUser').value);
    if (!u) { hint.textContent = '3–20 תווים: אותיות באנגלית, ספרות, נקודה או קו תחתון.'; return; }
    if (!USER_RE.test(u)) { hint.textContent = 'רק אותיות באנגלית, ספרות, נקודה או קו תחתון, 3–20 תווים.'; hint.classList.add('bad'); return; }
    const taken = RESERVED.includes(u) || accounts().some(a => a.username === u);
    hint.textContent = taken ? `השם ${u} תפוס. נסו שם אחר.` : `השם ${u} פנוי.`;
    hint.classList.add(taken ? 'bad' : 'good');
  }, 300);
});

let pendingSignup = null, resendTimer;
function startResendCountdown(btn) {
  let s = 30;
  btn.disabled = true; btn.textContent = `שליחה מחדש (${s})`;
  clearInterval(resendTimer);
  resendTimer = setInterval(() => {
    s -= 1;
    if (s <= 0) { clearInterval(resendTimer); btn.disabled = false; btn.textContent = 'שליחה מחדש'; }
    else btn.textContent = `שליחה מחדש (${s})`;
  }, 1000);
}
$('#signUpForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!$('#upStep1').hidden) {
    const first = $('#upFirst').value.trim(), last = $('#upLast').value.trim();
    const u = normUser($('#upUser').value), p = $('#upPass').value, ph = phoneDigits($('#upPhone').value);
    const list = accounts();
    const ok = [
      setErr('upFirstErr', first ? '' : 'כתבו שם פרטי', 'upFirst'),
      setErr('upLastErr', last ? '' : 'כתבו שם משפחה', 'upLast'),
      (() => {
        const msg = !USER_RE.test(u) ? 'שם משתמש: 3–20 תווים, אותיות באנגלית, ספרות, נקודה או קו תחתון'
          : (RESERVED.includes(u) || list.some(a => a.username === u)) ? 'שם המשתמש תפוס. נסו שם אחר.' : '';
        $('#upUser').setAttribute('aria-invalid', msg ? 'true' : 'false');
        if (msg) { const h = $('#upUserHint'); h.textContent = msg; h.className = 'hint-sm user-hint bad'; }
        return !msg;
      })(),
      setErr('upPassErr', PASS_RE.test(p) ? '' : 'הסיסמה צריכה לפחות 8 תווים, עם אות אחת וספרה אחת', 'upPass'),
      setErr('upPhoneErr', !/^05\d{8}$/.test(ph) ? 'כתבו מספר נייד ישראלי בן 10 ספרות, למשל 050-1234567'
        : list.some(a => a.phone === ph) ? 'המספר כבר רשום. אפשר להיכנס, או לאפס סיסמה.' : '', 'upPhone'),
    ];
    if (ok.includes(false)) { $('#signUpForm [aria-invalid="true"]').focus(); return; }
    pendingSignup = { first, last, username: u, phone: ph, hash: await hashPass(u, p) };
    $('#upStep1').hidden = true; $('#upStep2').hidden = false;
    $('#upCodeIntro').textContent = `שלחנו קוד ב-SMS למספר ${fmtPhone(ph)}.`;
    $('#upCode').value = ''; $('#upCode').focus();
    startResendCountdown($('#upResend'));
    return;
  }
  const code = $('#upCode').value.trim();
  if (!setErr('upCodeErr', /^\d{6}$/.test(code) ? '' : 'הקוד צריך להיות 6 ספרות', 'upCode')) { $('#upCode').focus(); return; }
  const list = accounts();
  list.push(pendingSignup);
  store.set('accounts', list);
  const acc = pendingSignup; pendingSignup = null;
  signedIn(acc, `החשבון נוצר. ברוכים הבאים, ${acc.first}!`);
});
$('#upBack').addEventListener('click', () => { $('#upStep2').hidden = true; $('#upStep1').hidden = false; $('#upPhone').focus(); });
$('#upResend').addEventListener('click', () => { startResendCountdown($('#upResend')); toast('שלחנו קוד חדש'); });

// Forgot password
let resetUser = null;
$('#resetForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!$('#rsStep1').hidden) {
    const u = normUser($('#rsUser').value);
    if (!setErr('rsUserErr', u ? '' : 'כתבו את שם המשתמש', 'rsUser')) { $('#rsUser').focus(); return; }
    resetUser = accounts().find(a => a.username === u) || null;
    $('#rsStep1').hidden = true; $('#rsStep2').hidden = false;
    // identical message whether or not the username exists, so it can't be used to probe usernames
    $('#rsIntro').textContent = 'אם שם המשתמש קיים, שלחנו קוד ב-SMS למספר הטלפון שמחובר אליו.';
    $('#rsCode').focus();
    return;
  }
  const code = $('#rsCode').value.trim(), p = $('#rsPass').value;
  const ok = [
    setErr('rsCodeErr', /^\d{6}$/.test(code) && resetUser ? '' : 'הקוד לא נכון', 'rsCode'),
    setErr('rsPassErr', PASS_RE.test(p) ? '' : 'הסיסמה צריכה לפחות 8 תווים, עם אות אחת וספרה אחת', 'rsPass'),
  ];
  if (ok.includes(false)) { $('#resetForm [aria-invalid="true"]').focus(); return; }
  const list = accounts();
  const acc = list.find(a => a.username === resetUser.username);
  acc.hash = await hashPass(acc.username, p);
  store.set('accounts', list);
  signedIn(acc, 'הסיסמה עודכנה והתחברת');
});

$('#logoutBtn').addEventListener('click', () => {
  user = null; store.set('user', null);
  loginModal.close(); updateAccountUI(); render();
  toast('התנתקת מהחשבון');
});
function updateAccountUI() {
  const on = !!user;
  $('#loginLabel').textContent = on ? 'החשבון שלי' : 'התחברות';
  $('#loginIcon').toggleAttribute('hidden', on); $('#loginAvatar').hidden = !on; // SVG elements have no .hidden property
  $('#loginAvatar').textContent = on ? user.first.slice(0, 1) : '';
  $('#favCount').hidden = !on || !favs.size; $('#favCount').textContent = favs.size;
  $('#bellDot').hidden = !on || store.get('seenNotes');
  $('#favBtn').setAttribute('aria-label', on && favs.size ? `פריטים שאהבתי, ${favs.size}` : 'פריטים שאהבתי');
}

function toggleFav(id) {
  requireLogin(() => {
    favs.has(id) ? favs.delete(id) : favs.add(id);
    store.set('favs', [...favs]);
    $$(`[data-fav="${id}"]`).forEach(f => f.setAttribute('aria-pressed', favs.has(id)));
    updateAccountUI();
    toast(favs.has(id) ? 'נשמר בפריטים שאהבתי' : 'הוסר מהפריטים שאהבתי');
    if (panel.open && panel.dataset.kind === 'favs') openFavs();
  }, 'כדי לשמור פריטים שאהבתם צריך להתחבר קודם.');
}
function openFavs() {
  panel.dataset.kind = 'favs';
  $('#panelTitle').textContent = 'פריטים שאהבתי';
  const list = ITEMS.filter(i => favs.has(i.id));
  $('#panelBody').innerHTML = list.length ? `<ul class="fav-list">${list.map(it => `
    <li class="fav-item">
      <button type="button" class="fav-item-open" data-id="${it.id}">
        <span class="ml-ic ${CAT[it.cat].media}">${icon(it.icon)}</span>
        <span class="ml-txt"><b>${it.title}</b><span>${it.city} · ₪${it.price} ${it.unit}</span></span>
      </button>
      <button type="button" class="icon-btn" data-fav="${it.id}" aria-label="הסרת ${it.title} מהפריטים שאהבתי">${icon('x')}</button>
    </li>`).join('')}</ul>`
    : `<div class="panel-empty">${icon('heart')}<p><b>עוד לא שמרתם פריטים.</b><br>לחצו על הלב בכרטיס של פריט כדי לשמור אותו כאן.</p></div>`;
  if (!panel.open) panel.showModal();
}
function openNotes() {
  panel.dataset.kind = 'notes';
  $('#panelTitle').textContent = 'התראות';
  const notes = [
    { ic: 'check', t: 'אורי אישר את הבקשה שלך', s: 'אוהל משפחתי ל-6 אנשים · 12.12–14.12. נשאר לשלם את מקדמת השירות.', when: 'לפני 20 דקות', tone: 'ok' },
    { ic: 'clock', t: 'תזכורת: איסוף מחר ב-10:00', s: 'מקדחה רוטטת וסט מקדחים · פתח תקווה', when: 'לפני 3 שעות' },
    { ic: 'star', t: 'איך היה עם נועם?', s: 'דרגו את ההשכרה של מצלמת Sony A7 III', when: 'אתמול' },
  ];
  $('#panelBody').innerHTML = `<ul class="note-list">${notes.map(n => `
    <li class="note ${n.tone || ''}"><span class="note-ic">${icon(n.ic)}</span><div><b>${n.t}</b><p>${n.s}</p><small>${n.when}</small></div></li>`).join('')}</ul>`;
  store.set('seenNotes', true); updateAccountUI();
  if (!panel.open) panel.showModal();
}
$('#favBtn').addEventListener('click', () => requireLogin(openFavs, 'כדי לראות פריטים שאהבתם צריך להתחבר קודם.'));
$('#bellBtn').addEventListener('click', () => requireLogin(openNotes, 'כדי לראות התראות צריך להתחבר קודם.'));
panel.addEventListener('click', e => { if (e.target === panel) panel.close(); });

/* ---------- item dialog ---------- */
function rentalPrice(it, days) {
  if (it.unit === 'ליום') return it.price * Math.max(days, 1);
  if (it.unit === 'לשבוע') return it.price * Math.max(Math.ceil(days / 7), 1);
  return it.price;
}
function openItem(id) {
  const it = ITEMS.find(x => x.id === id), c = CAT[it.cat];
  if (panel.open) panel.close();
  $('#modalBody').innerHTML = `
    <div class="m-media ${c.media}">${icon(it.icon)}</div>
    <div class="m-inner">
      <h2 id="mTitle">${it.title}</h2>
      <div class="owner-line"><span class="avatar" aria-hidden="true">${it.owner[0]}</span>${it.owner} · ${it.city} · ${icon('star')} ${it.rating.toFixed(1)} (${it.reviews} דירוגים)</div>
      <div class="f">
        <span class="field-label" id="mDatesLbl">תאריכי השכרה</span>
        <button type="button" class="date-trigger boxed" id="mDates" aria-labelledby="mDatesLbl mDatesVal" aria-haspopup="dialog" aria-describedby="mDatesErr">
          ${icon('cal')}<span id="mDatesVal" class="dt-val">בחירת תאריכים</span>
        </button>
        <p class="err" id="mDatesErr" role="alert"></p>
      </div>
      <div class="breakdown" id="mBreak"></div>
      <p class="m-note">${icon('shield')}לא תחויבו עד שבעל הפריט יאשר שהוא פנוי. אם אין תשובה תוך 24 שעות, הבקשה פגה. שם, טלפון וכתובת איסוף נחשפים אחרי התשלום.</p>
      <button class="btn-primary wide" type="button" id="sendRequest">שליחת בקשת הזמנה</button>
    </div>`;
  const drawBreak = p => {
    const days = p.days(), price = rentalPrice(it, days), s = split(price);
    const basis = it.unit === 'ליום' && days > 1 ? `₪${it.price} × ${days} ימים` : `מחיר ההשכרה (${it.unit})`;
    const busy = !freeOn(it, p);
    $('#mDatesErr').textContent = busy ? 'הפריט תפוס בחלק מהתאריכים האלה. בחרו תאריכים אחרים.' : '';
    $('#mBreak').innerHTML = `
      <div><span>${basis}</span><span>${ils(price)}</span></div>
      <div class="now"><span>משלמים עכשיו באתר, רק אחרי אישור</span><span>${ils(s.deposit)}</span></div>
      <div><span>משלמים ל${it.owner} באיסוף</span><span>${ils(s.rest)}</span></div>`;
  };
  const picker = new DatePicker($('#mDates'), { valueEl: $('#mDatesVal'), onChange: drawBreak });
  if (searchPicker.start) picker.set(searchPicker.start, searchPicker.end); else drawBreak(picker);
  $('#sendRequest').addEventListener('click', () => {
    if (!picker.start) { $('#mDatesErr').textContent = 'בחרו תאריכי השכרה כדי לשלוח בקשה'; $('#mDates').focus(); return; }
    if (!freeOn(it, picker)) { $('#mDates').focus(); return; }
    picker.close();
    $('#itemModal').close();
    toast(`הבקשה נשלחה ל${it.owner}. נעדכן אתכם ב-SMS כשתאושר`);
  });
  $('#itemModal').addEventListener('close', () => picker.close(), { once: true });
  $('#itemModal').showModal();
}

/* ---------- how it works guide ---------- */
const guide = $('#howModal'), gScroll = $('#guideScroll');
function openGuide(tab = 'steps') {
  if (!guide.open) guide.showModal();
  const sec = document.getElementById('g-' + tab);
  gScroll.scrollTo({ top: tab === 'steps' ? 0 : sec.offsetTop - 8, behavior: 'auto' });
  markTab(tab);
}
function markTab(tab) { $$('.guide-tabs a').forEach(a => { const on = a.dataset.tab === tab; a.classList.toggle('is-on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); }); }
$('#openHow').addEventListener('click', () => openGuide('steps'));
$$('[data-how]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openGuide(a.dataset.how); }));
$$('.guide-tabs a').forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  const sec = document.getElementById('g-' + a.dataset.tab);
  gScroll.scrollTo({ top: a.dataset.tab === 'steps' ? 0 : sec.offsetTop - 8, behavior: reduced() ? 'auto' : 'smooth' });
  markTab(a.dataset.tab);
}));
gScroll.addEventListener('scroll', () => {
  let cur = 'steps';
  $$('.g-sec', gScroll).forEach(s => { if (s.offsetTop - 80 <= gScroll.scrollTop) cur = s.id.slice(2); });
  if (gScroll.scrollTop + gScroll.clientHeight >= gScroll.scrollHeight - 4) cur = 'owners';
  markTab(cur);
});

/* ---------- calculator ---------- */
const range = $('#price');
function calc() {
  const p = +range.value, s = split(p);
  $('#priceOut').textContent = ils(p);
  $('#rDeposit').textContent = ils(s.deposit);
  $('#rRest').textContent = ils(s.rest);
  $('#rTotal').textContent = ils(s.total);
  $('#oPrice').textContent = ils(p);
  $('#oFee').textContent = '−' + ils(s.ownerFee);
  $('#oNet').textContent = ils(s.net);
}
range.addEventListener('input', calc);

/* ---------- publish dialog ---------- */
const pm = $('#publishModal');
$('#pCat').innerHTML = CATS.filter(c => c.id !== 'all').map(c => `<option>${c.label}</option>`).join('');
$$('[data-publish]').forEach(b => b.addEventListener('click', () => { if (guide.open) guide.close(); pm.showModal(); }));
$('#pPrice').addEventListener('input', e => {
  const v = +e.target.value || 0;
  $('#pNet').textContent = `אחרי עמלה של 7.5% תקבלו ${ils(v - v * FEE)} באיסוף.`;
});
$('#publishForm').addEventListener('submit', e => {
  e.preventDefault();
  let ok = true;
  const name = $('#pName'), price = $('#pPrice');
  const setErr = (el, msg) => { el.setAttribute('aria-invalid', msg ? 'true' : 'false'); $('#' + el.id + 'Err').textContent = msg; if (msg) ok = false; };
  setErr(name, name.value.trim().length < 3 ? 'כתבו שם לפריט, לפחות 3 תווים' : '');
  setErr(price, !(+price.value >= 20) ? 'מחיר מינימלי הוא ₪20' : '');
  if (!ok) { $('[aria-invalid="true"]', e.target).focus(); return; }
  pm.close();
  e.target.reset();
  $('#pNet').textContent = 'אחרי עמלה של 7.5% תקבלו ₪0 באיסוף.';
  toast('הפריט פורסם. נודיע לכם על כל בקשה חדשה');
});

/* ---------- toast ---------- */
let tt;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 3800);
}

/* light-dismiss for centered dialogs */
$$('dialog.modal').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

updateAccountUI();
render();
calc();
