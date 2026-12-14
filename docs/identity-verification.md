# אימות זהות עם Didit: מה מוכן ומה נשאר

כל משתמש מאמת זהות פעם אחת, לפני ההשכרה הראשונה שלו: השוכר לפני שהוא שולח בקשה, ובעל הפריט לפני שהוא מאשר בקשה. תעודת זהות או רישיון נהיגה, וסלפי, בדף של Didit בעברית. אחרי אישור לא שואלים שוב.

- מספר תעודה חדש + אישור של Didit = מאושר, בלי בדיקה נוספת.
- מספר תעודה שכבר רשום אצל משתמש אחר = נכנס ל-`identity_review_queue` ומחכה לאישור ידני. המשתמש רואה "האימות בבדיקה".
- משתמשי בדיקה (`verification_test_users`) יכולים להשתמש באותה תעודה שוב.
- מספר התעודה נשמר ב-`identity_documents`, שרק השרת קורא. התמונות נשארות אצל Didit.

## הכלל כבוי עד ההשקה

האתר החי ותצוגות הבדיקה משתמשים באותו מסד נתונים, לכן הכלל נאכף רק כשמדליקים אותו. עד אז אף אחד לא מתבקש לאמת.

- להדליק (SQL Editor ב-Supabase): `update public.identity_gate set enforce = true;`
- לכבות: `update public.identity_gate set enforce = false;`

כדי לבדוק לפני ההשקה בלי להפריע לאף אחד: מדליקים, בודקים בחשבון בדיקה, ומכבים מיד אחרי.

## מה כבר הוגדר (14 בדצמבר 2026, סביבת בדיקה)

- Didit: תהליך Basic KYC בסביבת Sandbox (חינם), כתובת התוצאות (webhook) מחוברת ונבדקה.
- Supabase (`4rent-dev`): הטבלאות, הפונקציות `didit-create-session` ו-`didit-webhook`, והסודות `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID`, `DIDIT_WEBHOOK_SECRET`, `SITE_URL`.

## מה נשאר

1. **מיגרציה 31** (`20261214000031_identity_verification.sql`): להריץ ב-Supabase. היא מוסיפה את מתג הכלל, את `my_identity()` ואת הבדיקה במסד הנתונים. הטבלאות כבר קיימות, והמיגרציה לא תיצור אותן פעמיים.
2. **לעדכן את `didit-create-session`** לגרסה שבתיקייה `supabase/functions/`: היא מאפשרת גם לתצוגות הבדיקה של Netlify (`<שם>--4rent-4dn5.netlify.app`) לפתוח אימות ולחזור אליהן.
   - `npx supabase functions deploy didit-create-session`
   - `npx supabase functions deploy didit-webhook --no-verify-jwt`
3. **לפני ההשקה:** לטעון קרדיט ב-Didit ולעבור למפתח Live, ולהוסיף למדיניות הפרטיות שורה שתמונות התעודה והסלפי מעובדות אצל Didit, ושמספר התעודה נשמר אצלנו כדי למנוע כפל חשבונות.

## אישור ידני של תעודה כפולה

ב-SQL Editor:
- `select * from identity_review_queue;` מי מחכה, ועם איזה משתמש קיים הוא מתנגש
- `select approve_duplicate_identity('<uuid>');` לאשר
- `select reject_duplicate_identity('<uuid>');` לדחות

אין עדיין התראה על בקשה כזו, צריך להציץ בטבלה.

## משתמש בדיקה

`insert into verification_test_users (user_id, note) values ('<uuid>', 'בדיקה');`
