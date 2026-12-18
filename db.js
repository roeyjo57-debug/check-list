// שכבת הנתונים המשותפת לדף העובד ולדף המנהל.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=5';

export const configured = !SUPABASE_URL.startsWith('PASTE');
export const sb = configured ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

export const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const pad = (n) => String(n).padStart(2, '0');
export const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => new Date(s + 'T12:00:00');
export const SHIFTS = { open: 'פתיחה', close: 'סגירה' };
export const STATIONS = { inside: 'בר פנים', outside: 'בר חוץ', both: 'שני הברים' };
// משמרת לפי השעה: 8:00 עד 20:00 פתיחה, 20:00 עד 8:00 סגירה
export const shiftNow = (d = new Date()) => (d.getHours() >= 8 && d.getHours() < 20 ? 'open' : 'close');
// יום העבודה: סגירה שנמשכת אחרי חצות שייכת ליום הקודם
export function workDate(d = new Date()) {
  const w = new Date(d);
  if (w.getHours() < 8) w.setDate(w.getDate() - 1);
  return w;
}
export const time = (iso) => new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });

export const rand = () => Math.random().toString(36).slice(2, 10);

function check({ data, error }) {
  if (error) throw error;
  return data;
}

// סדר תצוגה: משימות של כל יום קודם, אחר כך השבועיות, ובתוך כל קבוצה לפי סדר ההוספה
const isDaily = (t) => (t.days || []).length === 7;
export const byOrder = (a, b) => isDaily(b) - isDaily(a) || a.created_at.localeCompare(b.created_at);

// משימות של תאריך מסוים (ואופציונלית משמרת ובר), כל אחת עם הסימון שלה (אם יש)
export async function day(date, shift, station) {
  const [tasks, done] = await Promise.all([
    sb.from('tasks').select('*').then(check),
    sb.from('completions').select('*').eq('date', date).then(check),
  ]);
  const wd = parse(date).getDay();
  const byTask = Object.fromEntries(done.map((c) => [c.task_id, c]));
  return tasks
    .filter((t) => byTask[t.id] || (t.active && (t.date ? t.date === date : (t.days || []).includes(wd))))
    .filter((t) => !shift || (t.shift || 'open') === shift)
    .filter((t) => !station || !t.station || t.station === 'both' || t.station === station)
    .sort(byOrder)
    .map((t) => ({ ...t, done: byTask[t.id] || null }));
}

export const photoUrl = (path) => sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
// תמונת דוגמה: קובץ באתר (img/...) או תמונה שהמנהל העלה
export const refUrl = (p) => (/^(https?:|img\/)/.test(p) ? p : photoUrl(p));

export async function uploadPhoto(path, blob) {
  check(await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' }));
  return path;
}

// מקטינים תמונה לפני העלאה כדי שתעלה מהר גם ברשת חלשה
export function shrink(file, max = 1280) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? resolve(b) : reject()), 'image/jpeg', 0.75);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export async function complete(date, task, by, photoBlob) {
  let photo_path = null;
  if (photoBlob) photo_path = await uploadPhoto(`${date}/${task.id}-${rand()}.jpg`, photoBlob);
  return check(
    await sb.from('completions').insert({ date, task_id: task.id, by_name: by, photo_path }).select().single()
  );
}

export async function uncomplete(completion) {
  check(await sb.from('completions').delete().eq('id', completion.id));
}

// ---- מנהל ----
export async function signInGoogle() {
  const redirectTo = location.href.split('#')[0].split('?')[0];
  check(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } }));
}
export async function currentUser() {
  const { data } = await sb.auth.getSession();
  return data.session ? data.session.user : null;
}
// נכנס ראשון? נרשם כמנהל. אחרת בודק אם הוא ברשימה
export const claimAdmin = async () => Boolean(check(await sb.rpc('claim_admin')));
export const listAdmins = async () => check(await sb.from('admins').select('*'));
export const addAdmin = async (email) => check(await sb.from('admins').insert({ email: email.trim().toLowerCase() }));
export const removeAdmin = async (email) => check(await sb.from('admins').delete().eq('email', email));

export const listTasks = async () =>
  check(await sb.from('tasks').select('*')).sort(byOrder);
export const addTask = async (t) => check(await sb.from('tasks').insert(t).select().single());
export const updateTask = async (id, patch) => check(await sb.from('tasks').update(patch).eq('id', id).select().single());
export const deleteTask = async (id) => check(await sb.from('tasks').delete().eq('id', id));
