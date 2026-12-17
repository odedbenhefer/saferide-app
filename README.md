# SafeRide

הגרסה האמיתית (MVP): אתר ב-GitHub Pages, שתי פונקציות ב-Vercel ומסד נתונים ב-Supabase. נתוני דמה בלבד.
מסמכי האפיון (MILESTONES, ARCHITECTURE) נמצאים מחוץ לריפו הזה.

## מצב: M1 (תשתית), פרוס

אתר: https://odedbenhefer.github.io/saferide-app/ · שרת: https://saferide-app-iota.vercel.app

1. Supabase: פרויקט חדש, הרצת `db/schema.sql` ואחריו `db/m1-test-row.sql` ב-SQL Editor.
2. Vercel: פרויקט שמחובר לריפו, עם משתני הסביבה `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ALLOWED_ORIGIN`.
   את המפתח הסודי מזינים רק בלוח הבקרה של Vercel.
3. `js/config.js`: כתובת הפרויקט, המפתח הציבורי וכתובת Vercel.
4. GitHub Pages: ענף main, תיקיית השורש.

## גופן

`assets/fonts/Heebo-Variable.ttf`: Heebo מתוך google/fonts, רישיון SIL OFL 1.1.
