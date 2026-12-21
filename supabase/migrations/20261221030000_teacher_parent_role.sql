begin;
set local lock_timeout = '3s';

create table liveschool_internal.teacher_parent_activations (
  actor uuid not null,
  activated_at timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.teacher_parent_activations enable row level security;
revoke all on liveschool_internal.teacher_parent_activations from public,anon,authenticated,service_role;

-- No caller-selected identity, role, student, or relationship.
create function public.enable_teacher_parent() returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then return false; end if;
  perform 1 from public.profiles p join auth.users u on u.id=p.user_id
    join public.teacher_profiles t on t.user_id=p.user_id
    where p.user_id=actor and p.status='active' and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
    for update of p for share of u,t;
  if not found then return false; end if;
  perform 1 from public.account_roles where user_id=actor for share;
  if not exists(select from public.account_roles where user_id=actor and role_code='teacher')
     or exists(select from public.account_roles where user_id=actor and role_code not in ('teacher','parent'))
  then return false; end if;
  if exists(select from public.account_roles where user_id=actor and role_code='parent') then return true; end if;
  insert into public.account_roles(user_id,role_code) values(actor,'parent');
  insert into liveschool_internal.teacher_parent_activations(actor) values(actor);
  return true;
end;
$$;

-- Keep actual parent/teacher overlaps visible to administrators, including later allocations.
create function public.teacher_family_overlaps()
returns table(teacher_name text, student_name text, group_name text)
language sql stable security definer set search_path='' as $$
  select t.display_name::text,s.display_name::text,g.name::text
  from public.guardian_links l
  join public.group_members m on m.student_id=l.student_id
  join public.learning_groups g on g.id=m.group_id and g.teacher_id=l.guardian_id and g.active
  join public.profiles t on t.user_id=l.guardian_id
  join public.profiles s on s.user_id=l.student_id
  where liveschool_internal.messaging_active(auth.uid(),array['admin'])
  order by g.name,t.display_name,s.display_name
$$;
revoke all on function public.enable_teacher_parent(), public.teacher_family_overlaps()
  from public,anon,authenticated,service_role;
grant execute on function public.enable_teacher_parent(), public.teacher_family_overlaps() to authenticated;
notify pgrst, 'reload schema';
commit;
