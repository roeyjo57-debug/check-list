# ברמנים סורין

אפליקציית צ'ק-ליסט יומי לבר, בנויה לטלפון. המנהל קובע לכל יום בשבוע אילו משימות יש בפתיחה ואילו בסגירה, ושולח לברמנים קישור. הברמן מקליד שם פעם אחת, בוחר משמרת (האפליקציה מציעה לבד לפי השעה: עד 16:00 פתיחה) ורואה רק את משימות היום שלו. משימה שדורשת צילום פותחת את המצלמה.

- **דף עובד:** `index.html` → https://roeyjo57-debug.github.io/check-list/
- **דף מנהל:** `admin.html` → כניסה עם Google, רק לכתובות שבטבלת `admins`. שלוש לשוניות: משימות לפי יום ומשמרת, מה בוצע (כולל תמונות), שליחת הקישור לעובדים בוואטסאפ.

האתר יושב ב-GitHub Pages, והנתונים והתמונות ב-Supabase.

## הקמה
1. פרויקט חינמי ב-Supabase. ב-**SQL Editor** מריצים לפי הסדר את `sql/001_setup.sql` ו-`sql/002_shifts_google.sql`, ואז:
   `insert into public.admins (email) values ('your.name@gmail.com');`
2. מעתיקים Project URL ו-Publishable key ל-`config.js`.
3. כניסה עם Google:
   - ב-Google Cloud Console יוצרים OAuth client מסוג Web application, עם Authorized redirect URI:
     `https://<project-ref>.supabase.co/auth/v1/callback`
   - ב-Supabase: **Authentication → Sign In / Providers → Google**, מפעילים ומדביקים Client ID ו-Client Secret.
   - ב-Supabase: **Authentication → URL Configuration**, ב-Redirect URLs מוסיפים `https://roeyjo57-debug.github.io/check-list/**`.

## קבצים
| קובץ | מה יש בו |
|---|---|
| `index.html` | דף העובד |
| `admin.html` | דף המנהל |
| `db.js` | כל הקריאות ל-Supabase |
| `config.js` | כתובת ומפתח של פרויקט Supabase |
| `style.css` | העיצוב |
| `sql/` | הגדרת מסד הנתונים וההרשאות, לפי סדר |

## אבטחה
המפתח שב-`config.js` ציבורי מטבעו. ההרשאות נאכפות ב-Supabase: רק מי שבטבלת `admins` יכול לשנות משימות, וכל השאר יכולים רק לסמן ולבטל סימון בתאריך של היום.
