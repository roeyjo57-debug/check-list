-- כללים קבועים והגנה על השינויים של המנהלת.
-- מריצים פעם אחת, אחרי 005. בטוח להריץ שוב.

-- 1. כלל קבוע: משימה יומית (משימה שלא חוזרת כל יום) תמיד דורשת צילום.
--    נאכף במסד הנתונים עצמו, כך שאי אפשר לעקוף אותו מהאתר.
create or replace function public.tasks_rules() returns trigger
language plpgsql as $$
begin
  if new.date is not null or cardinality(new.days) < 7 then
    new.photo := true;
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_rules on public.tasks;
create trigger tasks_rules before insert or update on public.tasks
  for each row execute function public.tasks_rules();

update public.tasks set photo = true
where (date is not null or cardinality(days) < 7) and not photo;

-- 2. משימה שדורשת צילום אי אפשר לסמן בלי תמונה
create or replace function public.task_needs_photo(p_task uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select photo from public.tasks where id = p_task), false);
$$;
grant execute on function public.task_needs_photo(uuid) to anon, authenticated;

drop policy if exists "completions add today" on public.completions;
create policy "completions add today" on public.completions for insert to anon, authenticated
  with check (public.shift_date_ok(date) and (photo_path is not null or not public.task_needs_photo(task_id)));

-- 3. מחיקה שומרת היסטוריה: משימה שנמחקת מוסתרת (active = false) ולא נעלמת,
--    כך שבדוח "מה בוצע" של ימים קודמים היא עדיין מופיעה עם מי שביצע אותה.
create or replace function public.manager_delete_task(p_key text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.manager_name(p_key) is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.tasks set active = false where id = p_id;
end;
$$;

-- 3ב. המנהלת יכולה לבטל אישור של משימה שלא התקבלה (המשימה חוזרת להיות "לא בוצעה")
create or replace function public.manager_reject_completion(p_key text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.manager_name(p_key) is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.completions where id = p_id;
end;
$$;
revoke all on function public.manager_reject_completion(text, uuid) from public;
grant execute on function public.manager_reject_completion(text, uuid) to anon, authenticated;

-- 4. קבצי ההקמה (003, 004) לא ירוצו שוב ולא יחזירו משימות שהמנהלת מחקה או שינתה
create table if not exists public.seed_log (name text primary key, ran_at timestamptz not null default now());
alter table public.seed_log enable row level security;
revoke all on public.seed_log from anon, authenticated;
insert into public.seed_log (name) values ('003'), ('004') on conflict do nothing;
