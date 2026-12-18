-- כניסת מנהלת בקישור סודי, בלי סיסמה.
-- מריצים פעם אחת, אחרי 004. בסוף מופיע הקישור של המנהלת: מעתיקים אותו ושומרים בצד.

-- 1. קישורי מנהל: כל שורה היא קישור כניסה סודי (64 תווים אקראיים)
create table if not exists public.manager_links (
  token text primary key default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.manager_links enable row level security;  -- בלי הרשאות: אי אפשר לקרוא את הטבלה מבחוץ
revoke all on public.manager_links from anon, authenticated;

-- 2. בדיקת קישור: מחזיר את שם המנהלת, או null אם הקישור לא תקין
create or replace function public.manager_name(p_key text) returns text
language sql stable security definer set search_path = public as $$
  select name from public.manager_links where token = p_key;
$$;

-- 3. הוספה ועדכון של משימה (רק עם קישור תקין)
create or replace function public.manager_save_task(p_key text, p_id uuid, p_task jsonb)
returns public.tasks
language plpgsql security definer set search_path = public as $$
declare r public.tasks;
begin
  if public.manager_name(p_key) is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_id is null then
    insert into public.tasks (title, details, days, shift, station, photo, refs)
    values (
      p_task ->> 'title',
      coalesce(p_task ->> 'details', ''),
      array(select jsonb_array_elements_text(p_task -> 'days')::int),
      coalesce(p_task ->> 'shift', 'open'),
      coalesce(p_task ->> 'station', 'both'),
      coalesce((p_task ->> 'photo')::boolean, false),
      array(select jsonb_array_elements_text(p_task -> 'refs'))
    )
    returning * into r;
  else
    update public.tasks set
      title   = case when p_task ? 'title'   then p_task ->> 'title' else title end,
      details = case when p_task ? 'details' then p_task ->> 'details' else details end,
      days    = case when p_task ? 'days'    then array(select jsonb_array_elements_text(p_task -> 'days')::int) else days end,
      shift   = case when p_task ? 'shift'   then p_task ->> 'shift' else shift end,
      station = case when p_task ? 'station' then p_task ->> 'station' else station end,
      photo   = case when p_task ? 'photo'   then (p_task ->> 'photo')::boolean else photo end,
      refs    = case when p_task ? 'refs'    then array(select jsonb_array_elements_text(p_task -> 'refs')) else refs end
    where id = p_id
    returning * into r;
  end if;
  return r;
end;
$$;

-- 4. מחיקת משימה (רק עם קישור תקין)
create or replace function public.manager_delete_task(p_key text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.manager_name(p_key) is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.tasks where id = p_id;
end;
$$;

revoke execute on function public.manager_name(text) from public;
revoke execute on function public.manager_save_task(text, uuid, jsonb) from public;
revoke execute on function public.manager_delete_task(text, uuid) from public;
grant execute on function public.manager_name(text) to anon, authenticated;
grant execute on function public.manager_save_task(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.manager_delete_task(text, uuid) to anon, authenticated;

-- 5. הקישור של עופרי
insert into public.manager_links (name)
select 'עופרי פלאוט'
where not exists (select 1 from public.manager_links where name = 'עופרי פלאוט');

select 'https://roeyjo57-debug.github.io/check-list/admin.html#key=' || token as "הקישור של המנהלת"
from public.manager_links where name = 'עופרי פלאוט';

-- להחלפת הקישור (אם הוא דלף): מריצים
--   delete from public.manager_links where name = 'עופרי פלאוט';
-- ואז את סעיף 5 שוב. הקישור הישן יפסיק לעבוד מיד.
