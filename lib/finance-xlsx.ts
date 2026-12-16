// The finance report for the accountant, as a real Excel file. Built to the
// Microsoft accessibility guidance for spreadsheets: data in real Excel tables
// with a header row and unique column names, clear sheet names, no merged cells,
// only the header row frozen, high-contrast built-in table style, right-to-left,
// and a sheet that explains every term. Pure (no database): lib/admin-server.ts
// loads the data, tools can call this directly.
import ExcelJS from 'exceljs';

// exceljs writes totalsRowResult as the cached value of a totals cell (shown before Excel recalculates,
// e.g. in Protected View); its type definitions just do not list it.
type Col = ExcelJS.TableColumnProperties & { totalsRowResult?: number };
const cols = (c: Col[]) => c as ExcelJS.TableColumnProperties[];

export type FinPayment = { id: number; booking_id: number; kind: string; status: string; amount_agorot: number; provider: string; created_at: string };
export type FinBooking = {
  id: number; status: string; during: string; price_agorot: number; renter_fee_agorot: number; owner_fee_agorot: number;
  vat_included_agorot: number; deposit_agorot: number; pay_owner_agorot: number; owner: string; renter: string; title: string;
};

const NAVY = 'FF1E3354', INK = 'FF1F2A44', MUTED = 'FF5B6B85';
const ILS = '"₪"#,##0.00;-"₪"#,##0.00';
const STATUS_HE: Record<string, string> = { requested: 'ממתינה', approved: 'אושרה', paid: 'שולמה', picked_up: 'נמסרה', completed: 'הסתיימה', declined: 'נדחתה', expired: 'פגה', cancelled_by_renter: 'השוכר ביטל', cancelled_by_owner: 'בעל הפריט ביטל' };
const PAY_HE: Record<string, string> = { succeeded: 'הצליח', failed: 'נכשל', pending: 'ממתין' };
const day = (d: string) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const heDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('he-IL');
const sh = (ag: number) => Math.round(ag) / 100;

export async function buildFinanceXlsx(input: { from: string; to: string; adminName: string; payments: FinPayment[]; bookings: FinBooking[] }) {
  const { from, to, adminName, payments, bookings } = input;
  const rows = payments.map(p => {
    const b = bookings.find(x => x.id === p.booking_id);
    const sign = p.kind === 'refund' ? -1 : 1;
    const [lo, hi] = b ? b.during.slice(1, -1).split(',') : ['', ''];
    const vat = b?.vat_included_agorot ?? 0;
    return {
      test: p.provider === 'test', ok: p.status === 'succeeded', charge: p.kind !== 'refund', month: day(p.created_at).slice(0, 7), b, amount: sh(sign * p.amount_agorot),
      cells: [
        new Date(p.created_at), p.id, p.booking_id, b?.title ?? '', b?.renter ?? '', b?.owner ?? '', p.kind === 'refund' ? 'החזר' : 'חיוב', PAY_HE[p.status] ?? p.status,
        sh(sign * p.amount_agorot), sh(sign * vat), sh(sign * (p.amount_agorot - vat)),
        sh(b?.renter_fee_agorot ?? 0), sh(b?.owner_fee_agorot ?? 0), sh(b?.price_agorot ?? 0), sh(b?.pay_owner_agorot ?? 0),
        b ? `${heDate(lo)} עד ${heDate(addDays(hi, -1))}` : '', b ? STATUS_HE[b.status] ?? b.status : '',
      ] as (string | number | Date)[],
    };
  });
  const real = rows.filter(r => !r.test && r.ok), testRows = rows.filter(r => r.test);
  const gross = real.filter(r => r.charge).reduce((x, r) => x + r.amount, 0);
  const refunds = real.filter(r => !r.charge).reduce((x, r) => x + r.amount, 0);
  // bookings whose fees stayed paid (a fully refunded booking does not count)
  const perBooking = new Map<number, { b: FinBooking; sum: number }>();
  for (const r of real) if (r.b) perBooking.set(r.b.id, { b: r.b, sum: (perBooking.get(r.b.id)?.sum ?? 0) + r.amount });
  const paidBookings = [...perBooking.values()].filter(x => x.sum > 0.005).map(x => x.b);
  const gmv = paidBookings.reduce((x, b) => x + sh(b.deposit_agorot + b.pay_owner_agorot), 0);
  const direct = paidBookings.reduce((x, b) => x + sh(b.pay_owner_agorot), 0);
  const net = Math.round((gross + refunds) * 100) / 100;

  const wb = new ExcelJS.Workbook();
  wb.creator = '4Rent'; wb.created = new Date();
  wb.title = `4Rent – דוח כספים ${heDate(from)} עד ${heDate(to)}`; wb.subject = 'דמי שריון, החזרים ומע״מ';
  const sheet = (n: string) => wb.addWorksheet(n, { views: [{ rightToLeft: true, showGridLines: false }] });
  const font = (o: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: 'Arial', size: 11, color: { argb: INK }, ...o });
  const table = { theme: 'TableStyleMedium2' as const, showRowStripes: true };

  // 1. summary -------------------------------------------------------------
  const s = sheet('סיכום');
  s.columns = [{ width: 40 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 16 }, { width: 18 }];
  s.getCell('A1').value = '4Rent · דוח כספים'; s.getCell('A1').font = font({ size: 18, bold: true, color: { argb: NAVY } });
  s.getCell('A2').value = `תקופה: ${heDate(from)} עד ${heDate(to)}`; s.getCell('A2').font = font({ size: 12, bold: true });
  s.getCell('A3').value = `הופק ב-${new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })} על ידי ${adminName || 'מנהל'}`; s.getCell('A3').font = font({ color: { argb: MUTED } });
  s.getCell('A4').value = 'כל הסכומים בשקלים וכוללים מע״מ, אלא אם כתוב אחרת. תשלומי בדיקה לא נכללים כאן: הם בגיליון נפרד.'; s.getCell('A4').font = font({ color: { argb: MUTED } });
  const KPI_START = 6;
  const kpi: [string, number | ExcelJS.CellFormulaValue, string, string][] = [
    ['דמי שריון שנגבו (ברוטו)', gross, ILS, 'סך כל החיובים באתר: 7.5% מהשוכר ועוד 7.5% מבעל הפריט, כולל מע״מ.'],
    ['החזרים', refunds, ILS, 'דמי שריון שהוחזרו לשוכרים, למשל כשבעל הפריט ביטל. מופיע במינוס.'],
    ['דמי שריון נטו (כולל מע״מ)', { formula: `B${KPI_START + 1}+B${KPI_START + 2}`, result: net }, ILS, 'מה שנשאר ל-4Rent: ברוטו פחות החזרים.'],
    ['מתוכם מע״מ (18%)', { formula: `ROUND(B${KPI_START + 3}-B${KPI_START + 3}/1.18,2)`, result: Math.round((net - net / 1.18) * 100) / 100 }, ILS, 'החלק של המע״מ בתוך דמי השריון (4Rent סופגת את המע״מ מתוך ה-15%).'],
    ['הכנסה ללא מע״מ (נטו)', { formula: `B${KPI_START + 3}-B${KPI_START + 4}`, result: Math.round(net / 1.18 * 100) / 100 }, ILS, 'ההכנסה של 4Rent אחרי שמורידים ממנה את המע״מ: מה שנשאר לה בפועל.'],
    ['הזמנות ששולמו', paidBookings.length, '0', 'מספר ההזמנות שדמי השריון שלהן שולמו בתקופה.'],
    ['שווי ההשכרות', gmv, ILS, 'כמה שילמו השוכרים בסך הכול על ההזמנות האלה: דמי השריון ועוד התשלום לבעל הפריט.'],
    ['שולם ישירות לבעלי הפריטים', direct, ILS, 'עבר ישירות מהשוכר לבעל הפריט באיסוף. לא עובר דרך 4Rent ואינו הכנסה שלה.'],
    ['שיעור דמי השריון מתוך שווי ההשכרות', { formula: `IF(B${KPI_START + 7}=0,0,B${KPI_START + 3}/B${KPI_START + 7})`, result: gmv ? net / gmv : 0 }, '0.0%', 'כמה מכל שקל של השכרה נשאר ל-4Rent.'],
  ];
  s.addTable({ name: 'טבלת_מדדים', ref: `A${KPI_START}`, headerRow: true, style: table,
    columns: [{ name: 'מדד', filterButton: false }, { name: 'ערך', filterButton: false }, { name: 'מה זה אומר', filterButton: false }],
    rows: kpi.map(([a, b, , c]) => [a, b, c]) });
  kpi.forEach(([, , fmt], i) => { s.getCell(`B${KPI_START + 1 + i}`).numFmt = fmt; });
  // the explanations sit in column C; let them wrap across C:G visually without merging
  s.getColumn(3).width = 70;
  for (let r = KPI_START + 1; r <= KPI_START + kpi.length; r++) { s.getCell(`C${r}`).alignment = { wrapText: true, vertical: 'middle' }; s.getRow(r).height = 30; }

  const MONTH_TITLE = KPI_START + kpi.length + 3;
  s.getCell(`A${MONTH_TITLE}`).value = 'לפי חודש'; s.getCell(`A${MONTH_TITLE}`).font = font({ size: 13, bold: true, color: { argb: NAVY } });
  const months = [...new Set(real.map(r => r.month))].sort();
  const monthRows = (months.length ? months : [from.slice(0, 7)]).map(m => {
    const list = real.filter(r => r.month === m);
    const g = list.filter(r => r.charge).reduce((x, r) => x + r.amount, 0), rf = list.filter(r => !r.charge).reduce((x, r) => x + r.amount, 0), n = Math.round((g + rf) * 100) / 100;
    return [new Date(`${m}-01T12:00:00`).toLocaleDateString('he-IL', { month: 'numeric', year: 'numeric' }), list.filter(r => r.charge).length,
      g, rf, n, Math.round((n - n / 1.18) * 100) / 100, Math.round(n / 1.18 * 100) / 100];
  });
  const msum = (i: number) => Math.round(monthRows.reduce((x, r) => x + (r[i] as number), 0) * 100) / 100;
  const MONTH_HEAD = MONTH_TITLE + 1;
  s.addTable({ name: 'טבלת_חודשים', ref: `A${MONTH_HEAD}`, headerRow: true, totalsRow: true, style: table,
    columns: cols([
      { name: 'חודש', totalsRowLabel: 'סה״כ' }, { name: 'מספר חיובים', totalsRowFunction: 'sum', totalsRowResult: msum(1) }, { name: 'דמי שריון ברוטו', totalsRowFunction: 'sum', totalsRowResult: msum(2) },
      { name: 'החזרים', totalsRowFunction: 'sum', totalsRowResult: msum(3) }, { name: 'נטו כולל מע״מ', totalsRowFunction: 'sum', totalsRowResult: msum(4) }, { name: 'מע״מ', totalsRowFunction: 'sum', totalsRowResult: msum(5) }, { name: 'ללא מע״מ', totalsRowFunction: 'sum', totalsRowResult: msum(6) },
    ]),
    rows: monthRows });
  for (let r = MONTH_HEAD + 1; r <= MONTH_HEAD + monthRows.length + 1; r++) for (const c of ['C', 'D', 'E', 'F', 'G']) s.getCell(`${c}${r}`).numFmt = ILS;

  // 2 + 3. one row per payment: real, then test ------------------------------
  const HEAD = ['תאריך ושעה', 'מספר תשלום', 'מספר הזמנה', 'פריט', 'שוכר', 'בעל הפריט', 'סוג', 'מצב התשלום', 'סכום', 'מתוכו מע״מ', 'ללא מע״מ',
    'דמי שריון מהשוכר', 'דמי שריון מבעל הפריט', 'המחיר שקבע בעל הפריט', 'שולם ישירות לבעל הפריט', 'תאריכי השכרה', 'סטטוס הזמנה'];
  const WIDTH = [18, 12, 12, 30, 18, 18, 9, 12, 13, 13, 13, 17, 19, 20, 22, 26, 15];
  const ledger = (title: string, tname: string, list: typeof rows, note: string) => {
    const w = sheet(title);
    w.getCell('A1').value = note; w.getCell('A1').font = font({ color: { argb: MUTED } });
    const data = list.length ? list.map(r => r.cells) : [HEAD.map((_, i) => (i === 3 ? 'אין תשלומים בתקופה' : i >= 8 && i <= 14 ? 0 : ''))];
    w.addTable({ name: tname, ref: 'A3', headerRow: true, totalsRow: true, style: table,
      columns: cols(HEAD.map((h, i): Col => ({ name: h, filterButton: true, ...(i === 0 ? { totalsRowLabel: 'סה״כ' } : i >= 8 && i <= 14 ? { totalsRowFunction: 'sum' as const, totalsRowResult: Math.round(data.reduce((x, r) => x + (Number(r[i]) || 0), 0) * 100) / 100 } : {}) }))),
      rows: data });
    WIDTH.forEach((wd, i) => { w.getColumn(i + 1).width = wd; });
    for (let r = 4; r <= 4 + data.length; r++) {
      if (list.length && r < 4 + data.length) w.getCell(r, 1).numFmt = 'dd/mm/yyyy hh:mm';
      for (let c = 9; c <= 15; c++) w.getCell(r, c).numFmt = ILS;
    }
    w.views = [{ rightToLeft: true, showGridLines: false, state: 'frozen', ySplit: 3, xSplit: 0 }];   // header row stays visible
  };
  ledger('תשלומים', 'טבלת_תשלומים', rows.filter(r => !r.test), 'כל התשלומים האמיתיים בתקופה, חיובים והחזרים. אפשר לסנן כל עמודה; שורת הסה״כ בתחתית.');
  ledger('תשלומי בדיקה', 'טבלת_בדיקות', testRows, 'תשלומים מאתר הבדיקות: לא עבר בהם כסף אמיתי. לא לכלול בדיווח.');

  // 4. glossary ----------------------------------------------------------------
  const g = sheet('הסבר');
  g.columns = [{ width: 30 }, { width: 110 }];
  g.getCell('A1').value = 'מה כל עמודה ומונח אומרים'; g.getCell('A1').font = font({ size: 14, bold: true, color: { argb: NAVY } });
  const terms: [string, string][] = [
    ['דמי שריון', 'הסכום ש-4Rent גובה: 7.5% מהשוכר ועוד 7.5% מבעל הפריט, 15% בסך הכול. כוללת מע״מ (4Rent סופגת אותו). נגבית באתר אחרי שבעל הפריט מאשר.'],
    ['סכום', 'מה שנגבה או הוחזר בתשלום הזה. החזר מופיע במינוס.'],
    ['מתוכו מע״מ', 'החלק של המע״מ (18%) בתוך הסכום.'],
    ['ללא מע״מ', 'הסכום אחרי שמורידים ממנו את המע״מ: ההכנסה נטו של 4Rent מהתשלום הזה.'],
    ['המחיר שקבע בעל הפריט', 'המחיר שבעל הפריט ביקש על כל תקופת ההשכרה, לפני דמי השריון.'],
    ['שולם ישירות לבעל הפריט', 'המחיר פחות דמי השריון של בעל הפריט. השוכר משלם אותו ישירות באיסוף, והכסף לא עובר דרך 4Rent.'],
    ['שווי ההשכרות', 'כל מה שהשוכרים שילמו על ההזמנות: דמי השריון באתר ועוד התשלום הישיר לבעלי הפריטים.'],
    ['תשלומי בדיקה', 'תשלומים שבוצעו באתר הבדיקות בלי כסף אמיתי. מופיעים בגיליון נפרד ולא נכללים בסיכום.'],
    ['סטטוס הזמנה', 'מה קרה להזמנה אחר כך: נמסרה, הסתיימה, בוטלה וכו׳.'],
  ];
  g.addTable({ name: 'טבלת_מונחים', ref: 'A3', headerRow: true, style: table, columns: [{ name: 'מונח', filterButton: false }, { name: 'הסבר', filterButton: false }], rows: terms });
  for (let r = 4; r <= 3 + terms.length; r++) { g.getCell(`B${r}`).alignment = { wrapText: true, vertical: 'top' }; g.getRow(r).height = 32; }

  const buf = await wb.xlsx.writeBuffer();
  return { buffer: Buffer.from(buf as ArrayBuffer), rows: rows.length, real: real.length, test: testRows.length };
}
