-- 탐라 수사국 DB: Supabase 의 SQL Editor 에서 한 번 실행한다. (다시 실행해도 된다)
-- 가입자와 비밀번호 해시는 Supabase 가 auth.users 에 직접 관리한다.

create table if not exists public.case_records (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  case_id    text not null check (case_id ~ '^c[0-9]{1,2}$'),
  case_title text not null check (char_length(case_title) between 1 and 40),
  grade      text not null check (grade in ('S','A','B')),
  mistakes   int  not null check (mistakes between 0 and 999),
  hints      int  not null check (hints between 0 and 999),
  xp         int  not null check (xp between 0 and 1000),
  minutes    int  not null check (minutes between 0 and 9999),
  clues      jsonb not null default '[]' check (jsonb_typeof(clues) = 'array' and pg_column_size(clues) < 2000),
  links      jsonb not null default '[]' check (jsonb_typeof(links) = 'array' and pg_column_size(links) < 2000),
  solved_at  timestamptz not null default now()
);

create table if not exists public.course_records (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  case_id    text not null check (case_id ~ '^c[0-9]{1,2}$'),
  case_title text not null check (char_length(case_title) between 1 and 40),
  source     text not null check (source in ('AI','규칙')),
  conditions jsonb not null check (pg_column_size(conditions) < 2000),
  course     jsonb check (pg_column_size(course) < 20000),
  words      jsonb not null default '[]' check (jsonb_typeof(words) = 'array' and pg_column_size(words) < 4000),
  created_at timestamptz not null default now()
);

create table if not exists public.game_runs (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  run        jsonb not null check (pg_column_size(run) < 40000),
  updated_at timestamptz not null default now()
);

create index if not exists case_records_user on public.case_records (user_id, solved_at);
create index if not exists course_records_user on public.course_records (user_id, created_at);

-- 1인당 개수 제한: 넘치면 오래된 것부터 지운다 (사건 50, 코스 30)
create or replace function public.trim_case_records() returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.case_records where id in (
    select id from public.case_records where user_id = new.user_id order by solved_at desc offset 50);
  return null;
end $$;

create or replace function public.trim_course_records() returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.course_records where id in (
    select id from public.course_records where user_id = new.user_id order by created_at desc offset 30);
  return null;
end $$;

drop trigger if exists trim_case_records on public.case_records;
create trigger trim_case_records after insert on public.case_records
  for each row execute function public.trim_case_records();
drop trigger if exists trim_course_records on public.course_records;
create trigger trim_course_records after insert on public.course_records
  for each row execute function public.trim_course_records();

-- 접근 규칙: 로그인한 사람이 자기 것만. 로그인하지 않으면 아무것도 못 한다.
alter table public.case_records   enable row level security;
alter table public.course_records enable row level security;
alter table public.game_runs      enable row level security;

revoke all on public.case_records, public.course_records, public.game_runs from anon, authenticated;
grant select, insert, delete         on public.case_records, public.course_records to authenticated;
grant select, insert, update, delete on public.game_runs to authenticated;

drop policy if exists own_select on public.case_records;
drop policy if exists own_insert on public.case_records;
drop policy if exists own_delete on public.case_records;
create policy own_select on public.case_records for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.case_records for insert to authenticated with check (user_id = (select auth.uid()));
create policy own_delete on public.case_records for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists own_select on public.course_records;
drop policy if exists own_insert on public.course_records;
drop policy if exists own_delete on public.course_records;
create policy own_select on public.course_records for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.course_records for insert to authenticated with check (user_id = (select auth.uid()));
create policy own_delete on public.course_records for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists own_all on public.game_runs;
create policy own_all on public.game_runs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
