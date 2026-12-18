// שכבת הנתונים המשותפת לדף העובד ולדף המנהל.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const configured = !SUPABASE_URL.startsWith('PASTE');
export const sb = configured ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

export const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const pad = (n) => String(n).padStart(2, '0');
export const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => new Date(s + 'T12:00:00');
export const SHIFTS = { open: 'פתיחה', close: 'סגירה' };
// הצעה אוטומטית למשמרת לפי השעה: עד 16:00 פתיחה, אחר כך סגירה
export const shiftNow = () => (new Date().getHours() < 16 ? 'open' : 'close');
export const time = (iso) => new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });

function check({ data, error }) {
  if (error) throw error;
  return data;
}

// משימות של תאריך מסוים (ואופציונלית משמרת), כל אחת עם הסימון שלה (אם יש)
export async function day(date, shift) {
  const [tasks, done] = await Promise.all([
    sb.from('tasks').select('*').then(check),
    sb.from('completions').select('*').eq('date', date).then(check),
  ]);
  const wd = parse(date).getDay();
  const byTask = Object.fromEntries(done.map((c) => [c.task_id, c]));
  return tasks
    .filter((t) => byTask[t.id] || (t.active && (t.date ? t.date === date : (t.days || []).includes(wd))))
    .filter((t) => !shift || (t.shift || 'open') === shift)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((t) => ({ ...t, done: byTask[t.id] || null }));
}

export const photoUrl = (path) => sb.storage.from('photos').getPublicUrl(path).data.publicUrl;

export async function complete(date, task, by, photoBlob) {
  let photo_path = null;
  if (photoBlob) {
    photo_path = `${date}/${task.id}-${Math.random().toString(36).slice(2, 10)}.jpg`;
    check(await sb.storage.from('photos').upload(photo_path, photoBlob, { contentType: 'image/jpeg' }));
  }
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
export const isAdmin = async () => Boolean(check(await sb.rpc('is_admin')));

export const listTasks = async () =>
  check(await sb.from('tasks').select('*')).sort((a, b) => a.created_at.localeCompare(b.created_at));
export const addTask = async (t) => check(await sb.from('tasks').insert(t).select().single());
export const updateTask = async (id, patch) => check(await sb.from('tasks').update(patch).eq('id', id).select().single());
export const deleteTask = async (id) => check(await sb.from('tasks').delete().eq('id', id));
