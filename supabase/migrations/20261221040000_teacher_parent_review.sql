begin;
set local lock_timeout='3s';

-- Retire immediate activation, including calls from previously loaded pages.
revoke all on function public.enable_teacher_parent() from public,anon,authenticated,service_role;
create or replace function public.enable_teacher_parent() returns boolean
language sql security invoker set search_path='' as $$ select false $$;

create table liveschool_internal.teacher_parent_requests (
  id uuid primary key default gen_random_uuid(),
  teacher uuid not null,
  requested_at timestamptz not null default clock_timestamp(),
  approved boolean,
  reviewer uuid,
  reviewed_at timestamptz,
  check (teacher<>reviewer),
  check ((approved is null)=(reviewed_at is null) and (approved is null)=(reviewer is null))
);
create unique index teacher_parent_pending on liveschool_internal.teacher_parent_requests(teacher)
  where approved is null;
alter table liveschool_internal.teacher_parent_requests enable row level security;
revoke all on liveschool_internal.teacher_parent_requests from public,anon,authenticated,service_role;

create function liveschool_internal.teacher_parent_eligible(p_teacher uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.profiles p join auth.users u on u.id=p.user_id
    join public.teacher_profiles t on t.user_id=p.user_id
    where p.user_id=p_teacher and p.status='active' and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
    for update of p for share of u,t;
  if not found then return false; end if;
  perform 1 from public.account_roles where user_id=p_teacher for share;
  return exists(select from public.account_roles where user_id=p_teacher and role_code='teacher')
     and not exists(select from public.account_roles where user_id=p_teacher and role_code<>'teacher');
end $$;
revoke all on function liveschool_internal.teacher_parent_eligible(uuid) from public,anon,authenticated,service_role;

create function public.request_teacher_parent() returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not liveschool_internal.teacher_parent_eligible(auth.uid()) then return false; end if;
  insert into liveschool_internal.teacher_parent_requests(teacher) values(auth.uid())
    on conflict (teacher) where approved is null do nothing;
  return true;
end $$;

create function public.teacher_parent_status() returns text
language sql stable security definer set search_path='' as $$
  select coalesce((select case when approved is null then 'pending' when approved then 'approved' else 'rejected' end
    from liveschool_internal.teacher_parent_requests where teacher=auth.uid()
    order by requested_at desc,id limit 1),'none')
$$;

create function public.teacher_parent_queue()
returns table(id uuid,teacher_name text,email text,requested_at timestamptz)
language sql stable security definer set search_path='' as $$
  select r.id,p.display_name::text,u.email::text,r.requested_at
  from liveschool_internal.teacher_parent_requests r
  join public.profiles p on p.user_id=r.teacher join auth.users u on u.id=r.teacher
  where r.approved is null and liveschool_internal.messaging_active(auth.uid(),array['admin'])
  order by r.requested_at,r.id
$$;

create function public.review_teacher_parent(p_id uuid,p_approve boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  if p_approve is null or liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true
    then return false; end if;
  select teacher into target from liveschool_internal.teacher_parent_requests
    where id=p_id and approved is null and teacher<>auth.uid() for update;
  if not found then return false; end if;
  if p_approve then
    if not liveschool_internal.teacher_parent_eligible(target) then return false; end if;
    insert into public.account_roles(user_id,role_code) values(target,'parent');
    insert into liveschool_internal.teacher_parent_activations(actor) values(target);
  end if;
  update liveschool_internal.teacher_parent_requests
    set approved=p_approve,reviewer=auth.uid(),reviewed_at=clock_timestamp() where id=p_id;
  return true;
end $$;
revoke all on function public.request_teacher_parent(),public.teacher_parent_status(),
  public.teacher_parent_queue(),public.review_teacher_parent(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.request_teacher_parent(),public.teacher_parent_status(),
  public.teacher_parent_queue(),public.review_teacher_parent(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
