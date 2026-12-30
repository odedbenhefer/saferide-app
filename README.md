# SafeRide

הגרסה האמיתית (MVP): אתר ב-GitHub Pages, שתי פונקציות ב-Vercel ומסד נתונים ב-Supabase. נתוני דמה בלבד.
מסמכי האפיון בתיקייה `docs/`: ARCHITECTURE.md, MILESTONES.md, MVP.md (עותק; המקור המקומי בתיקייה שמעל הריפו, וצריך לעדכן את שניהם). הם מזכירים את תחילית המפתח הסודי של Supabase בלבד, בלי מפתח אמיתי, ולכן בדיקת הסודות לפני דחיפה (חיפוש תחיליות המפתחות בריפו) מוציאה את התיקייה docs.

## מצב: כל 7 ה-Milestones אושרו (20.12.2026). המוצר מוכן להצגה

המסכים: `index.html` (כניסה), `home.html` (בית: כרטיסי חוג), `my-ride.html` (ניהול הסעות), `notifs.html` (התראות ולוח הודעות), `profile.html` (פרופיל, כולל כתובות הילדים), `open-ride.html` (פתיחת הסעה, טופס ידני; נפתח מכפתור +), `new-ride.html` (רידי, סוכן ה-AI), `request.html` (בקשת הצטרפות), `trip.html` (מסך הנסיעה של המסיע, ביום ההסעה), `child.html` (השיבוץ של הילד), ומסכי המנהל `admin.html`, `admin-rides.html`, `admin-msgs.html`, `admin-parents.html`, `admin-profile.html`. העיצוב לפי design_system_v1020.

אתר: https://odedbenhefer.github.io/saferide-app/ · שרת: https://saferide-app-iota.vercel.app

1. Supabase: פרויקט חדש, הרצת `db/schema.sql` ואחריו `db/m1-test-row.sql` ב-SQL Editor.
2. Vercel: פרויקט שמחובר לריפו, עם משתני הסביבה `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ALLOWED_ORIGIN`.
   את המפתח הסודי מזינים רק בלוח הבקרה של Vercel.
3. `js/config.js`: כתובת הפרויקט, המפתח הציבורי וכתובת Vercel.
4. GitHub Pages: ענף main, תיקיית השורש.

## M2: הקמה

1. בדשבורד של Supabase, ב-Authentication, מכבים את "Allow new users to sign up".
2. יוצרים ידנית שבעה משתמשים עם "Auto Confirm User": `admin@example.com`, `dana@example.com`, `sharon@example.com`, `michal@example.com`, `avi@example.com`, `noam@example.com`, `gal@example.com`. הסיסמאות לא נשמרות בריפו.
3. מריצים את `db/policies.sql`, אחריו `db/child-role.sql`, `db/talk.sql` (טבלת לוח ההודעות), `db/profile.sql` (עריכת פרופיל), `db/storage.sql` (תמונות), `db/trip.sql` (כתובות הילדים, למסך הנסיעה) ואז `db/seed.sql`. נתוני ההצגה של דנה: `db/demo-dana.sql` (ניתן להרצה חוזרת, מאפס הסעות, בקשות, הודעות וכתובות).
4. בדיקת חשבון ילד (Node.js 24): `node scripts/test-child-access.mjs`, עם `CHILD_EMAIL` ו-`CHILD_PASSWORD` במשתני הסביבה.

## גופן

`assets/fonts/Heebo-Variable.ttf`: Heebo מתוך google/fonts, רישיון SIL OFL 1.1.

## M3: משתני סביבה של ה-AI (ב-Vercel, לא בריפו)

`GEMINI_API_KEY` (סודי, נוצר ב-Google AI Studio), `GEMINI_MODEL` (ברירת מחדל `gemini-3.8-flash`), `GEMINI_FALLBACK_MODEL` (ברירת מחדל `gemini-3.5-flash-lite`). אחרי שינוי משתנה צריך פריסה מחדש.
בדיקות ה-AI: `ai-tests.md` ו-`node scripts/run-ai-tests.mjs`.

## רידי (סוכן ה-AI)

`api/agent` ממיין משפט של הורה: פתיחת הסעה, חיפוש הסעה לילד, או שאלה על ההסעות והילדים. המודל רק ממיין. כל התשובות נבנות במסך `new-ride.html` (`js/agent-reply.js`) מהנתונים של ההורה עצמו, תחת כללי RLS. `api/ask` נשאר לבדיקות.


## תוספות אחרי M7 (20.12.2026)

- **מסך נסיעה למסיע:** בכרטיס הסעה של היום מופיע "התחל נסיעה" (`trip.html?ride=<id>`). המסך מציג את הילדים עם שם, אזור, כתובת, שם הורה וטלפון, ולחצן "הנסיעה הסתיימה" שמסמן את ההסעה כהושלמה ושולח "הגענו בבטחה". פעולות השרת `trip` ו-`finish` ב-`api/decide`. כתובות הילדים בטבלה `child_addresses` (`db/trip.sql`), בעריכת הפרופיל.
- **חלונית ה-+:** "ביטול הסעה" ו"הוצאת ילד מהסעה" (`leave`), בקוד `js/manage.js`.
- **עיגול צהוב** ב"ניהול הסעות" לדברים שממתינים לאישור השבוע (`js/alerts.js`).
- **צבעי מצב:** ירוק (מסודר), צהוב (ממתין או חסר), אדום (נדחה).
- ליטוש: חיצי קיפול לכרטיסים (`js/fold.js`), מסך טעינה בגודל טלפון, חץ "חזרה" שמצביע תמיד ימינה.
- **אחרי בדיקה שמשנה נתונים:** להריץ מחדש `db/demo-dana.sql`. הסעות בדיקה שנוצרו ידנית נמחקות בהרצה.

פירוט טכני: `docs/ARCHITECTURE.md`, סעיף 5.7.

## עיצוב (עדכון 29.12.2026)

עיצוב סגול (`#3A3368`) עם תכלת וכחול-סגול מהלוגו, צ'יפי סטטוס עם נקודה צבעונית ורצועות בחירה. שולב מהענף `design-experiment` (PR #1). שינויי התנהגות: מעבר בין לשוניות מתחיל מראש הרשימה; במסך רידי השאלה והתשובה הן בועות שיחה, ושיחות קודמות מופיעות מתחת לטופס (נשמרות בלשונית הדפדפן בלבד, `sessionStorage`); למסך פתיחת הסעה יש כפתור X; במחשב נשמר מקום קבוע לפס הגלילה. פירוט: `docs/ARCHITECTURE.md`, סעיף 5.8.

תיקונים נוספים (29.12.2026, PR #3 עד #9): בחלונות הביטול והוצאת הילד אין חץ, הדף לא נגלל מתחת לחלון פתוח ואין פס גלילה בתוכו; בכרטיס חוג, הסעה שהילד עוד לא משובץ בה מסומנת באדום "ללא הסעה"; מעבר בין לשוניות בדף שנגלל מגיע למצב כותרת מכווצת עם התוכן מתחתיה; בתשובות רידי אין כפתור "למסך הבית"; ובשיח עם רידי הכותרת נשארת קבועה בגלילה. פירוט: `docs/ARCHITECTURE.md`, סעיף 5.9.

עדכון 30.12.2026: בכרטיס המסיע נשאר כפתור סיום אחד, "הגענו בבטחה" ירוק. הוא מדווח הגעה וגם מסמן את ההסעה כהושלמה. אחרי יום ההסעה נשאר "סימון כהושלמה" בלבד. פירוט: `docs/ARCHITECTURE.md`, סעיף 5.9.
