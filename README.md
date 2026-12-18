# ברמנים סורין

אפליקציית צ'ק-ליסט יומי לבר, בנויה לטלפון. המנהל קובע לכל יום בשבוע אילו משימות יש בפתיחה ואילו בסגירה, ובאיזה בר (פנים, חוץ או שניהם), ושולח לברמנים קישור. הברמן מקליד שם פעם אחת, בוחר בר פנים או בר חוץ, והאפליקציה בוחרת משמרת לפי השעה (8:00 עד 20:00 פתיחה, 20:00 עד 8:00 סגירה; אחרי חצות זו עדיין הסגירה של היום הקודם). הוא רואה רק את המשימות שלו, עם תמונות דוגמה של איך זה צריך להיראות. משימה שדורשת צילום פותחת את המצלמה.

- **דף עובד:** `index.html` → https://roeyjo57-debug.github.io/check-list/
- **דף מנהל:** `admin.html` → כניסה עם Google. החשבון הראשון שנכנס נרשם אוטומטית כמנהל, ואחריו רק מי שהמנהל מוסיף. שלוש לשוניות: משימות לפי יום ומשמרת, מה בוצע (כולל תמונות), שליחת הקישור לעובדים וניהול מנהלים.

האתר יושב ב-GitHub Pages, והנתונים והתמונות ב-Supabase.

## הקמה
1. פרויקט חינמי ב-Supabase. ב-**SQL Editor** מריצים לפי הסדר את `sql/001_setup.sql`, `sql/002_shifts_google.sql` ו-`sql/003_bar_tasks.sql` (המשימות השבועיות של הבר).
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
