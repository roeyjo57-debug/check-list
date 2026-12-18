-- שדרוג: משמרות פתיחה/סגירה וכניסת מנהל עם Google.
-- מריצים פעם אחת ב-SQL Editor, אחרי 001_setup.sql.

-- 1. משמרת לכל משימה
alter table public.tasks add column if not exists shift text not null default 'open'
  check (shift in ('open', 'close'));

-- 2. רשימת מנהלים: רק כתובות כאן יכולות לשנות משימות
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;
grant select on public.admins to authenticated;
drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select to authenticated
  using (email = auth.jwt() ->> 'email');

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where email = auth.jwt() ->> 'email');
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- 3. מחליפים את ההרשאה "כל מחובר הוא מנהל" בבדיקת רשימת המנהלים
drop policy if exists "tasks write" on public.tasks;
create policy "tasks write" on public.tasks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "completions admin" on public.completions;
create policy "completions admin" on public.completions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- משתמש מחובר שאינו מנהל מתנהג כמו עובד: מסמן ומבטל רק היום
drop policy if exists "completions add today auth" on public.completions;
create policy "completions add today auth" on public.completions for insert to authenticated
  with check (date = (now() at time zone 'Asia/Jerusalem')::date);
drop policy if exists "completions undo today auth" on public.completions;
create policy "completions undo today auth" on public.completions for delete to authenticated
  using (date = (now() at time zone 'Asia/Jerusalem')::date);

-- 4. הכתובת של המנהל. מחליפים בכתובת ה-Gmail שלך ומריצים:
-- insert into public.admins (email) values ('your.name@gmail.com');
