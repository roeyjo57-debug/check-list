-- הקמה ראשונה. מדביקים ב-Supabase: SQL Editor → New query → Run.
-- אחריו מריצים את 002_shifts_google.sql.

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 200),
  days int[] not null default '{}',      -- 0 = ראשון ... 6 = שבת
  date date,                             -- למשימה חד-פעמית
  photo boolean not null default false,  -- האם נדרש צילום
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.completions (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  task_id uuid not null references public.tasks(id) on delete cascade,
  by_name text not null check (length(by_name) between 1 and 60),
  photo_path text,
  done_at timestamptz not null default now(),
  unique (date, task_id)
);

-- הרשאות בסיס (בפרויקטים חדשים של Supabase הן לא ניתנות אוטומטית)
grant usage on schema public to anon, authenticated;
grant select on public.tasks to anon;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, delete on public.completions to anon;
grant select, insert, update, delete on public.completions to authenticated;

alter table public.tasks enable row level security;
alter table public.completions enable row level security;

-- כולם רואים משימות; רק מנהל מחובר משנה אותן
create policy "tasks read" on public.tasks for select to anon, authenticated using (true);
create policy "tasks write" on public.tasks for all to authenticated using (true) with check (true);

-- עובדים מסמנים ומבטלים רק בתאריך של היום (שעון ישראל); מנהל יכול הכול
create policy "completions read" on public.completions for select to anon, authenticated using (true);
create policy "completions add today" on public.completions for insert to anon
  with check (date = (now() at time zone 'Asia/Jerusalem')::date);
create policy "completions undo today" on public.completions for delete to anon
  using (date = (now() at time zone 'Asia/Jerusalem')::date);
create policy "completions admin" on public.completions for all to authenticated using (true) with check (true);

-- תיקיית תמונות: כל אחד יכול להעלות ולצפות, אי אפשר למחוק או לדרוס
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
create policy "photos upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos');

-- משימות לדוגמה (אפשר למחוק אחר כך מדף המנהל)
insert into public.tasks (title, days, photo) values
  ('ניקוי וחיטוי משטח הבר', '{0,1,2,3,4,5,6}', true),
  ('מילוי קרח במקררים', '{0,1,2,3,4,5,6}', false),
  ('ספירת מלאי אלכוהול', '{0}', true),
  ('ניקוי ברזי בירה', '{2,5}', true);
