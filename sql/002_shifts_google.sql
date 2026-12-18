-- שדרוג: משמרות, בר פנים/חוץ, תמונות דוגמה וכניסת מנהל עם Google.
-- מריצים פעם אחת ב-SQL Editor, אחרי 001_setup.sql.

-- 1. שדות חדשים למשימה
alter table public.tasks add column if not exists shift text not null default 'open'
  check (shift in ('open', 'close'));                         -- פתיחה / סגירה
alter table public.tasks add column if not exists station text not null default 'both'
  check (station in ('both', 'inside', 'outside'));           -- שני הברים / בר פנים / בר חוץ
alter table public.tasks add column if not exists refs text[] not null default '{}';  -- תמונות "איך זה צריך להיראות"
alter table public.tasks alter column created_at set default clock_timestamp();     -- סדר קבוע גם בהוספה מרובה

-- 2. רשימת מנהלים
create table if not exists public.admins (
  email text primary key,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where email = auth.jwt() ->> 'email');
$$;

-- המנהל הראשון שנכנס עם Google נרשם אוטומטית (רק כשהרשימה עדיין ריקה)
create or replace function public.claim_admin() returns boolean
language plpgsql security definer set search_path = public as $$
declare me text := auth.jwt() ->> 'email';
begin
  if me is null then return false; end if;
  lock table public.admins in exclusive mode;
  if not exists (select 1 from public.admins) then
    insert into public.admins (email) values (me);
  end if;
  return exists (select 1 from public.admins where email = me);
end;
$$;
revoke execute on function public.claim_admin() from public, anon;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.claim_admin() to authenticated;

-- מנהל רואה ומנהל את רשימת המנהלים
grant select, insert, delete on public.admins to authenticated;
drop policy if exists "admins read self" on public.admins;
drop policy if exists "admins manage" on public.admins;
create policy "admins manage" on public.admins for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 3. רק מנהלים משנים משימות
drop policy if exists "tasks write" on public.tasks;
create policy "tasks write" on public.tasks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "completions admin" on public.completions;
create policy "completions admin" on public.completions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 4. סימון ע"י עובדים: היום או אתמול (משמרת סגירה נמשכת אחרי חצות)
create or replace function public.shift_date_ok(d date) returns boolean
language sql stable as $$
  select d between (now() at time zone 'Asia/Jerusalem')::date - 1
               and (now() at time zone 'Asia/Jerusalem')::date;
$$;
grant execute on function public.shift_date_ok(date) to anon, authenticated;

drop policy if exists "completions add today" on public.completions;
drop policy if exists "completions undo today" on public.completions;
create policy "completions add today" on public.completions for insert to anon, authenticated
  with check (public.shift_date_ok(date));
create policy "completions undo today" on public.completions for delete to anon, authenticated
  using (public.shift_date_ok(date));
