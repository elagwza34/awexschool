\ir messaging-baseline.sql

alter table public.learning_groups
  add column capacity integer not null default 1,
  add column fee_minor bigint not null default 0;
alter table public.group_members add primary key (group_id, student_id);
create table public.group_join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.learning_groups,
  student_id uuid not null references public.profiles,
  fee_minor bigint not null,
  status text not null default 'reserved',
  expires_at timestamptz not null,
  reviewed_by uuid,
  reviewed_at timestamptz
);
create unique index group_join_requests_open_idx
  on public.group_join_requests(group_id, student_id) where status in ('reserved', 'paid');

\ir ../../supabase/migrations/20261208130000_learning_group_seats.sql

insert into public.profiles values
 ('10000000-0000-4000-8000-000000000001', 'Student A', 'active'),
 ('10000000-0000-4000-8000-000000000002', 'Student B', 'active'),
 ('10000000-0000-4000-8000-000000000003', 'Admin', 'active');
insert into public.account_roles values
 ('10000000-0000-4000-8000-000000000001', 'student'),
 ('10000000-0000-4000-8000-000000000002', 'student'),
 ('10000000-0000-4000-8000-000000000003', 'admin');
insert into public.courses(id, status) values ('20000000-0000-4000-8000-000000000001', 'published');
insert into public.learning_groups(id, course_id, active, capacity) values
 ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', true, 1),
 ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', true, 1);

do $test$
declare
  student_a constant uuid := '10000000-0000-4000-8000-000000000001';
  student_b constant uuid := '10000000-0000-4000-8000-000000000002';
  admin_id constant uuid := '10000000-0000-4000-8000-000000000003';
  group_a constant uuid := '30000000-0000-4000-8000-000000000001';
  group_b constant uuid := '30000000-0000-4000-8000-000000000002';
  request_a uuid;
  request_b uuid;
begin
  if has_function_privilege('anon', 'public.request_learning_group_seat(uuid)', 'execute')
     or has_function_privilege('anon', 'public.review_learning_group_request(uuid,boolean)', 'execute')
     or not has_function_privilege('anon', 'public.learning_group_seat_status(uuid[])', 'execute') then
    raise exception 'incorrect group seat RPC grants';
  end if;

  perform set_config('request.jwt.claim.sub', student_a::text, true);
  set local role authenticated;
  if public.request_learning_group_seat(group_a) <> 'reserved'
     or public.request_learning_group_seat(group_a) <> 'reserved' then
    raise exception 'reservation and retry should both return reserved';
  end if;
  if not exists (select 1 from public.learning_group_seat_status(array[group_a]) where seats_left = 0 and viewer_status = 'reserved') then
    raise exception 'reservation must hold a seat before review';
  end if;
  reset role;
  select id into strict request_a from public.group_join_requests where group_id = group_a;

  perform set_config('request.jwt.claim.sub', student_b::text, true);
  set local role authenticated;
  begin
    perform public.request_learning_group_seat(group_a);
    raise exception 'reservation exceeded capacity';
  exception when check_violation then null;
  end;
  begin
    perform public.review_learning_group_request(request_a, true);
    raise exception 'student reviewed another student request';
  exception when insufficient_privilege then null;
  end;
  if not exists (select 1 from public.learning_group_seat_status(array[group_a]) where seats_left = 0 and viewer_status is null) then
    raise exception 'another student can see private seat status';
  end if;
  perform public.request_learning_group_seat(group_b);
  reset role;
  select id into strict request_b from public.group_join_requests where group_id = group_b;

  begin
    insert into public.group_members values (group_a, student_b);
    raise exception 'manual addition displaced a reservation';
  exception when check_violation then null;
  end;

  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  set local role authenticated;
  if not public.review_learning_group_request(request_a, true) or public.review_learning_group_request(request_a, true)
    or not public.review_learning_group_request(request_b, false) then
    raise exception 'approval, repeated approval or rejection returned the wrong result';
  end if;
  reset role;
  if not exists (select 1 from public.group_members where group_id = group_a and student_id = student_a) then
    raise exception 'approval did not create group membership';
  end if;
  if not exists (select 1 from public.learning_group_seat_status(array[group_a]) where seats_left = 0)
     or not exists (select 1 from public.learning_group_seat_status(array[group_b]) where seats_left = 1) then
    raise exception 'approval must retain the seat and rejection must release it';
  end if;
end;
$test$;
