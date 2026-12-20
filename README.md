# SafeRide

הגרסה האמיתית (MVP): אתר ב-GitHub Pages, שתי פונקציות ב-Vercel ומסד נתונים ב-Supabase. נתוני דמה בלבד.
מסמכי האפיון (MILESTONES, ARCHITECTURE) נמצאים מחוץ לריפו הזה.

## מצב: כל 7 ה-Milestones אושרו (20.12.2026). המוצר מוכן להצגה

המסכים: `index.html` (כניסה), `home.html` (בית: כרטיסי חוג), `my-ride.html` (ניהול הסעות), `notifs.html` (התראות), `profile.html` (פרופיל), `open-ride.html` (פתיחת הסעה, טופס ידני; נפתח מכפתור +), `new-ride.html` (רידי, סוכן ה-AI; נפתח מכפתור רידי), `request.html` (בקשת הצטרפות), `child.html` (השיבוץ של הילד), `admin.html` (אימות הורים), `child.html`. העיצוב לפי design_system_v1020.

אתר: https://odedbenhefer.github.io/saferide-app/ · שרת: https://saferide-app-iota.vercel.app

1. Supabase: פרויקט חדש, הרצת `db/schema.sql` ואחריו `db/m1-test-row.sql` ב-SQL Editor.
2. Vercel: פרויקט שמחובר לריפו, עם משתני הסביבה `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ALLOWED_ORIGIN`.
   את המפתח הסודי מזינים רק בלוח הבקרה של Vercel.
3. `js/config.js`: כתובת הפרויקט, המפתח הציבורי וכתובת Vercel.
4. GitHub Pages: ענף main, תיקיית השורש.

## M2: הקמה

1. בדשבורד של Supabase, ב-Authentication, מכבים את "Allow new users to sign up".
2. יוצרים ידנית שבעה משתמשים עם "Auto Confirm User": `admin@example.com`, `dana@example.com`, `sharon@example.com`, `michal@example.com`, `avi@example.com`, `noam@example.com`, `gal@example.com`. הסיסמאות לא נשמרות בריפו.
3. מריצים את `db/policies.sql`, אחריו `db/child-role.sql`, `db/talk.sql` (טבלת לוח ההודעות) ואז `db/seed.sql`.
4. בדיקת חשבון ילד (Node.js 24): `node scripts/test-child-access.mjs`, עם `CHILD_EMAIL` ו-`CHILD_PASSWORD` במשתני הסביבה.

## גופן

`assets/fonts/Heebo-Variable.ttf`: Heebo מתוך google/fonts, רישיון SIL OFL 1.1.

## M3: משתני סביבה של ה-AI (ב-Vercel, לא בריפו)

`GEMINI_API_KEY` (סודי, נוצר ב-Google AI Studio), `GEMINI_MODEL` (ברירת מחדל `gemini-3.8-flash`), `GEMINI_FALLBACK_MODEL` (ברירת מחדל `gemini-3.5-flash-lite`). אחרי שינוי משתנה צריך פריסה מחדש.
בדיקות ה-AI: `ai-tests.md` ו-`node scripts/run-ai-tests.mjs`.

## רידי (סוכן ה-AI)

`api/agent` ממיין משפט של הורה: פתיחת הסעה, חיפוש הסעה לילד, או שאלה על ההסעות והילדים. המודל רק ממיין. כל התשובות נבנות במסך `new-ride.html` (`js/agent-reply.js`) מהנתונים של ההורה עצמו, תחת כללי RLS. `api/ask` נשאר לבדיקות.
