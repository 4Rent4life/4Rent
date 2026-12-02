# הרשמה וכניסה עם Google: מה צריך להגדיר

הקוד מוכן. בחלון ההרשמה ובחלון הכניסה יש כפתור "הרשמה עם Google" / "כניסה עם Google".
עד שמסיימים את הצעדים כאן, לחיצה עליו מציגה: "ההרשמה עם Google עוד לא הופעלה".

הצעדים כוללים פתיחת פרויקט אצל Google ומפתח סודי, ולכן לא עשיתי אותם בשבילכם.
את המפתח הסודי (Client secret) מדביקים רק ב־Supabase. לא שולחים אותו בצ'אט.

## 1. Google Cloud: יצירת "לקוח" (כ־15 דקות)

נכנסים ל־console.cloud.google.com עם חשבון Google של העסק (למשל 4rentnoreply@gmail.com).

1. **פרויקט חדש**: בראש העמוד בוחרים פרויקט, ואז **New project**. קוראים לו `4Rent` ויוצרים.
2. **Google Auth Platform → Branding** (אם מבקשים, לוחצים **Get started**):
   - **App name**: `4Rent`
   - **User support email**: כתובת המייל של העסק
   - **Audience**: `External`
   - **Contact information**: אותה כתובת
   - מאשרים את המדיניות ולוחצים **Create**.
   - בהמשך אותו עמוד, תחת **Authorized domains**, מוסיפים `qrirewmbptvrbtpeymin.supabase.co` ושומרים. כשיהיה דומיין משלנו, מוסיפים גם אותו.
3. **Data Access → Add or remove scopes**: מסמנים רק את שלושת הבסיסיים: `openid`, `.../auth/userinfo.email` ו־`.../auth/userinfo.profile`. שומרים.
   - לשלושת אלה Google לא דורשת בדיקה מיוחדת.
4. **Clients → Create client**:
   - **Application type**: `Web application`
   - **Name**: `4Rent web`
   - **Authorized JavaScript origins**, שלוש שורות:
     - `https://4rent-4dn5.netlify.app`
     - `https://deploy-preview-1--4rent-4dn5.netlify.app`
     - `http://localhost:3000`
   - **Authorized redirect URIs**, שורה אחת:
     - `https://qrirewmbptvrbtpeymin.supabase.co/auth/v1/callback`
   - לוחצים **Create**. נפתח חלון עם **Client ID** ועם **Client secret**. משאירים אותו פתוח לצעד 2.
5. **Audience**: כל עוד כתוב **Testing**, רק "Test users" שהוספתם יכולים להיכנס. אפשר להוסיף שם את עצמכם כדי לבדוק.
   - לפני שפותחים לכולם לוחצים **Publish app**. עם שלושת ה־scopes הבסיסיים זה לא דורש אישור מ־Google.

## 2. Supabase: הפעלת Google (כ־3 דקות)

נכנסים ל־supabase.com, לפרויקט `4rent-dev`.

1. **Authentication → Sign In / Providers → Google**:
   - מפעילים (**Enable Sign in with Google**).
   - מדביקים את **Client ID** ואת **Client secret** מצעד 1.
   - שומרים.
2. **Authentication → URL Configuration → Redirect URLs**: מוסיפים שלוש כתובות:
   - `https://4rent-4dn5.netlify.app/auth/callback`
   - `https://deploy-preview-1--4rent-4dn5.netlify.app/auth/callback`
   - `http://localhost:3000/auth/callback`

   לא משנים את **Site URL**.

## 3. בדיקה

1. באתר הבדיקות פותחים "התחברות", ואז **הרשמה** ו**הרשמה עם Google**, ובוחרים חשבון Google.
2. חוזרים לאתר ונפתח החלון "עוד רגע וסיימנו": השם כבר ממולא, ונשאר להוסיף טלפון נייד ולאשר את התקנון.
3. אחרי "סיום ההרשמה" החשבון פעיל ונשלח מייל "ברוכים הבאים".
4. בפעם הבאה, **כניסה עם Google** מכניסה מיד, בלי החלון הזה.

## מה כדאי לדעת

- **מה רואים במסך של Google:** כתוב שם "המשך אל qrirewmbptvrbtpeymin.supabase.co". כדי שיופיע שם האתר צריך דומיין משלנו, וגם "Custom domain" של Supabase, שהיא תוספת בתשלום.
- **אותו מייל, אותו חשבון:** מי שנרשם קודם עם מייל וסיסמה ואחר כך נכנס עם Google של אותה כתובת, נכנס לאותו חשבון.
- **אין סיסמה:** חשבון שנפתח עם Google בלי סיסמה נכנס רק עם Google. Supabase נתנה לו שם משתמש אוטומטי, והוא לא מוצג לאף אחד.
- **החשבון נחשב מאומת:** Google כבר אימתה את המייל, אז אין קוד במייל.
- **הטלפון עדיין חובה:** הוא הפרט שנחשף לצד השני אחרי תשלום. בלי טלפון ובלי אישור התקנון אי אפשר להמשיך לשום מקום באתר. הדרך היחידה לצאת מהחלון היא "יציאה מהחשבון".
- **באפליקציה בעתיד:** אפל דורשת שכל אפליקציה שמציעה כניסה עם Google תציע גם "Sign in with Apple" (סעיף 4.8). את זה נוסיף כשנבנה את האפליקציה.
