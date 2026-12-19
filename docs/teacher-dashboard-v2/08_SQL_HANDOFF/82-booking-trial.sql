begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('set_group_capacity')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
create table liveschool_internal.portal_files(
 name text primary key, owner_id uuid not null references public.profiles(user_id),
 message_id uuid unique references public.chat_messages, created_at timestamptz not null default clock_timestamp(),
 reviewed_by uuid,approved boolean, reason text, reviewed_at timestamptz);
alter table liveschool_internal.portal_files enable row level security;
revoke all on liveschool_internal.portal_files from public,anon,authenticated;
create table liveschool_internal.specializations(
 id uuid primary key default gen_random_uuid(), teacher uuid not null references public.teacher_profiles(user_id),
 grade text not null references public.grades(id), stage text not null, subject text not null references public.subjects(id),
 evidence text not null references liveschool_internal.portal_files(name), submitted timestamptz not null default clock_timestamp(),
 reviewer uuid, accepted boolean, reason text, reviewed timestamptz,check(reviewer<>teacher));
create unique index one_specialization on liveschool_internal.specializations(teacher,grade,subject) where accepted is not false;
alter table liveschool_internal.specializations enable row level security;
revoke all on liveschool_internal.specializations from public,anon,authenticated;
create function liveschool_internal.qualified(t uuid,g text,s text) returns boolean language sql stable security definer set search_path='' as $$
 select liveschool_internal.messaging_active(t,array['teacher']) and
 (exists(select from public.teacher_profiles p where p.user_id=t and p.subject_id=s and p.onboarding_details->'grades' @> jsonb_build_array(g))
 or exists(select from liveschool_internal.specializations r join public.grades c on c.id=r.grade and c.stage_id=r.stage
 where r.teacher=t and r.grade=g and r.subject=s and r.accepted));
$$;
revoke all on function liveschool_internal.qualified(uuid,text,text) from public,anon,authenticated,service_role;
set local lock_timeout='4s';
create table finance.group_allocations(
 order_id uuid primary key references finance.orders(id), group_id uuid not null references public.learning_groups(id),
 approved_by uuid not null references public.profiles(user_id), allocated_at timestamptz not null default clock_timestamp(),
 accepted_minor bigint not null check(accepted_minor>=0)
);
create trigger immutable_allocation before update or delete on finance.group_allocations for each row execute function finance.immutable();
create table finance.group_defaults(singleton boolean primary key default true check(singleton), capacity int not null default 10 check(capacity between 1 and 500));
insert into finance.group_defaults default values;
alter table finance.group_defaults enable row level security;
alter table finance.group_allocations enable row level security;
revoke all on finance.group_defaults,finance.group_allocations from public,anon,authenticated;

create function finance.group_snapshot(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('teacher',g.teacher_id,'grade',c.grade_id,'subject',c.subject_id,'track',c.track,
   'day',g.weekday,'time',g.starts_at_local,'zone',g.timezone,'course',c.id)
 from public.learning_groups g join public.courses c on c.id=g.course_id where g.id=p_id;
$$;
revoke all on function finance.group_snapshot(uuid) from public,anon,authenticated;
create or replace function finance.activate(p_order uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.orders; start_at timestamptz; finish_at timestamptz; paid_at timestamptz; class_key uuid;
begin
  select * into item from finance.orders where id=p_order for update;
  if not found then return false; end if;
  if item.terms ? 'allocation' then
    select group_id into item.group_id from finance.group_allocations where order_id=p_order;
    if not found then return false; end if;
  end if;
  select remedial_id into class_key from finance.offers where id=item.offer;
  if not found or item.cancelled_at is not null or not liveschool_internal.messaging_active(item.student,array['student'])
    or exists(select 1 from finance.entitlements where order_id=item.id)
    or not exists(select 1 from public.courses where id=item.course and status='published')
    or (class_key is null and item.group_id is null and not exists(select 1 from public.course_enrollments where student_id=item.student and course_id=item.course and status='active'))
    or (class_key is not null and not exists(select from public.remedial_memberships m join public.remedial_classes c on c.id=m.class_id
      where c.id=class_key and c.status in ('scheduled','active') and m.student_id=item.student and m.removed_at is null))
    or (item.group_id is not null and not exists(select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
      where g.id=item.group_id and g.course_id=item.course and g.active and m.student_id=item.student)) then return false; end if;

  if item.payable_minor>0 then
    select c.confirmed_at into paid_at from finance.claims c where c.order_id=item.id and c.state='confirmed';
    if paid_at is null or coalesce((select sum(-amount_minor) from finance.postings where order_id=item.id and kind='refund'),0)>=item.payable_minor
      then return false; end if;
  end if;

  start_at:=greatest(clock_timestamp(),(item.terms->>'access_not_before')::timestamptz,
    (select ends_at from finance.entitlements where order_id=item.renewal_of and revoked_at is null and suspended_at is null));
  finish_at:=start_at+make_interval(days=>(item.terms->>'duration_days')::integer);
  insert into finance.entitlements(order_id,student,course,group_id,starts_at,ends_at,grace_ends_at)
  values(item.id,item.student,item.course,item.group_id,start_at,finish_at,
    finish_at+make_interval(days=>(item.terms->>'grace_days')::integer));
  if item.payable_minor=0 and item.discount_minor>0 then
    insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
      values(item.course,item.group_id,item.currency,'discount',item.discount_minor,item.id,item.id,item.payer)
      on conflict do nothing;
  end if;
  perform liveschool_internal.notify_event(item.payer,case when item.renewal_of is null then 'finance_activated' else 'finance_renewed' end,item.id::text,item.id);
  return true;
end;
$$;
create or replace function liveschool_internal.can_read_course_lessons(p_course_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  course_status text;
  course_teacher uuid;
begin
  if actor_id is null then
    return false;
  end if;

  select c.status, c.teacher_id into course_status, course_teacher
  from public.courses c
  where c.id = p_course_id;
  if not found or course_status <> 'published' then
    return false;
  end if;

  if liveschool_internal.has_active_role(actor_id, array['admin']) then
    return true;
  end if;
  if liveschool_internal.has_active_role(actor_id, array['teacher'])
     and (
       course_teacher = actor_id
       or exists (
         select 1
         from public.learning_groups lg
         where lg.course_id = p_course_id
           and lg.teacher_id = actor_id
           and lg.active = true
       )
     ) then
    return true;
  end if;
  -- A paid group includes its book. An unmanaged course alone is not evidence of payment.
  if liveschool_internal.has_active_role(actor_id,array['student']) and exists(
    select from finance.entitlements e
    join public.learning_groups g on g.id=e.group_id and g.course_id=e.course and g.active
    join public.group_members m on m.group_id=g.id and m.student_id=e.student
    join finance.orders o on o.id=e.order_id and o.student=e.student and o.course=e.course and (o.group_id=e.group_id or exists(select from finance.group_allocations x where x.order_id=o.id and x.group_id=e.group_id))
    join finance.offers f on f.id=o.offer and f.remedial_id is null and f.group_id=o.group_id
    where e.course=p_course_id and e.student=actor_id and e.suspended_at is null and e.revoked_at is null
    and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp()
  ) then return true; end if;
  if liveschool_internal.has_active_role(actor_id, array['student'])
     and exists (
       select 1
       from public.course_enrollments e
       where e.course_id = p_course_id
         and e.status = 'active'
         and e.student_id = actor_id
         and finance.access_allowed(e.student_id,e.course_id,null)
     ) then
    return true;
  end if;
  if liveschool_internal.has_active_role(actor_id, array['parent'])
     and exists (
       select 1
       from public.course_enrollments e
       join public.guardian_links gl on gl.student_id = e.student_id
       where e.course_id = p_course_id
         and e.status = 'active'
         and gl.guardian_id = actor_id
         and finance.access_allowed(e.student_id,e.course_id,null)
         and liveschool_internal.has_active_role(e.student_id, array['student'])
     ) then
    return true;
  end if;
  return false;
end;
$function$;

create function public.set_group_capacity(p_capacity integer,p_group uuid default null) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false) or p_capacity is null or p_capacity not between 1 and 500 then return false; end if;
 if p_group is null then update finance.group_defaults set capacity=p_capacity;
 else update public.learning_groups set capacity=p_capacity where id=p_group; end if;
 return found;
end $$;


revoke all on function finance.group_snapshot(uuid) from service_role;
revoke all on liveschool_internal.portal_files,liveschool_internal.specializations,finance.group_defaults,finance.group_allocations from public,anon,authenticated,service_role;
revoke all on function public.set_group_capacity(p_capacity integer, p_group uuid) from public,anon,service_role;
grant execute on function public.set_group_capacity(p_capacity integer, p_group uuid) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('set_group_capacity','public.set_group_capacity(p_capacity integer, p_group uuid) -> boolean','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['liveschool_internal.portal_files'::regclass,'liveschool_internal.specializations'::regclass,'finance.group_defaults'::regclass,'finance.group_allocations'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select count(*) from public.course_enrollments)<>5 or exists(select from finance.orders) or exists(select from finance.entitlements) or (select capacity from finance.group_defaults)<>10 then raise exception 'Unexpected orders or enrollment';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('set_group_capacity')) as rolled_back;
