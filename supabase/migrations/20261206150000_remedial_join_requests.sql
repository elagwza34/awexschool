-- Remedial class join requests: track pending student requests separately from
-- active memberships. Owner executes manually via Supabase SQL Editor.
BEGIN;

create table if not exists public.remedial_join_requests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.remedial_classes(id) on delete cascade,
  student_id uuid not null references public.profiles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(user_id),
  reviewed_at timestamptz
);

create unique index if not exists remedial_join_requests_open_idx
  on public.remedial_join_requests (class_id, student_id)
  where status = 'pending';

create index if not exists remedial_join_requests_status_idx
  on public.remedial_join_requests (status, created_at);

alter table public.remedial_join_requests enable row level security;

revoke all on public.remedial_join_requests from public, anon;
grant select, insert, update on public.remedial_join_requests to authenticated, service_role;

drop policy if exists "Students create own remedial join requests" on public.remedial_join_requests;
create policy "Students create own remedial join requests"
  on public.remedial_join_requests
  for insert
  to authenticated
  with check (student_id = auth.uid() and status = 'pending');

drop policy if exists "Staff read remedial join requests" on public.remedial_join_requests;
create policy "Staff read remedial join requests"
  on public.remedial_join_requests
  for select
  to authenticated
  using (
    student_id = auth.uid()
    or exists (
      select 1
      from public.account_roles ar
      join public.profiles p on p.user_id = ar.user_id
      where ar.user_id = auth.uid()
        and ar.role_code in ('admin', 'manager', 'support')
        and p.status = 'active'
    )
  );

drop policy if exists "Staff review remedial join requests" on public.remedial_join_requests;
create policy "Staff review remedial join requests"
  on public.remedial_join_requests
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.account_roles ar
      join public.profiles p on p.user_id = ar.user_id
      where ar.user_id = auth.uid()
        and ar.role_code in ('admin', 'manager')
        and p.status = 'active'
    )
  )
  with check (
    exists (
      select 1
      from public.account_roles ar
      join public.profiles p on p.user_id = ar.user_id
      where ar.user_id = auth.uid()
        and ar.role_code in ('admin', 'manager')
        and p.status = 'active'
    )
  );

-- Preview data: only when demo mode is enabled and the queue is empty.
-- Keeps production free of sample rows unless the site is explicitly in demo mode.
do $$
declare
  v_demo boolean;
  v_count integer;
begin
  if to_regclass('public.site_settings') is not null then
    select demo_enabled into v_demo from public.site_settings where id = true;
  end if;
  if coalesce(v_demo, false) then
    select count(*) into v_count from public.remedial_join_requests;
    if v_count = 0 then
      insert into public.remedial_join_requests (class_id, student_id, status)
      select c.id, p.user_id, 'pending'
      from public.remedial_classes c
      join public.profiles p on p.status = 'active'
      where not exists (
        select 1 from public.account_roles ar
        where ar.user_id = p.user_id and ar.role_code = 'admin'
      )
      limit 5;
    end if;
  end if;
end $$;

COMMIT;