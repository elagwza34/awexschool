create table finance.managed_courses (
 course uuid primary key references public.courses(id), enabled_at timestamptz not null, enabled_by uuid not null
);
create table finance.legacy_access (
 course uuid references finance.managed_courses(course), student uuid references public.profiles(user_id),
 group_id uuid references public.learning_groups(id), granted_at timestamptz not null default clock_timestamp(),
 unique nulls not distinct(course,student,group_id)
);
alter table finance.managed_courses enable row level security;
alter table finance.legacy_access enable row level security;
revoke all on finance.managed_courses,finance.legacy_access from public,anon,authenticated;

create function public.finance_enable_course(p_course uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner']) or nullif(trim(p_reason),'') is null
    or not exists(select 1 from public.courses where id=p_course and status='published')
  then raise exception 'finance_denied' using errcode='42501'; end if;

  lock table public.course_enrollments, public.group_members in share mode;
  insert into finance.managed_courses values(p_course,clock_timestamp(),auth.uid()) on conflict do nothing;
  if not found then return false; end if;

  insert into finance.legacy_access(course,student,group_id)
  select p_course,e.student_id,null from public.course_enrollments e
  where e.course_id=p_course and e.status='active' and e.student_id is not null
  on conflict do nothing;
  insert into finance.legacy_access(course,student,group_id)
  select p_course,m.student_id,g.id from public.learning_groups g join public.group_members m on m.group_id=g.id
  where g.course_id=p_course and g.active
  on conflict do nothing;
  perform finance.log('commercial_course_enabled',p_course,null,'true',trim(p_reason));
  return true;
end;
$$;

create function finance.access_allowed(p_student uuid,p_course uuid,p_group uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from finance.managed_courses where course=p_course)
   or exists(select 1 from finance.legacy_access l where l.student=p_student and l.course=p_course
     and (p_group is null or l.group_id=p_group))
   or exists(select 1 from finance.entitlements e where e.student=p_student and e.course=p_course
     and (p_group is null or e.group_id is null or e.group_id=p_group)
     and e.revoked_at is null and e.suspended_at is null
     and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp());
$$;

create function public.finance_learning_access(p_course uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.can_read_course_lessons(p_course);
$$;

revoke all on function finance.access_allowed(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.finance_enable_course(uuid,text),public.finance_learning_access(uuid) from public,anon,authenticated;
grant execute on function public.finance_enable_course(uuid,text),public.finance_learning_access(uuid) to authenticated;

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

  if liveschool_internal.has_active_role(actor_id, array['admin', 'owner']) then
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


create or replace function academic.eligible(p_exam uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.messaging_active(p_student,array['student']) and exists (
    select 1 from academic.exams x join public.courses c on c.id=x.course
    join public.course_enrollments e on e.course_id=c.id
    where x.id=p_exam and c.status='published' and e.student_id=p_student and e.status='active'
      and finance.access_allowed(p_student,x.course,x.group_id)
      and (x.group_id is null or exists (
        select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
        where g.id=x.group_id and g.course_id=x.course and g.active and m.student_id=p_student
      ))
  );
$$;


create or replace function liveschool_internal.messaging_academic(p_user uuid, p_teacher uuid, p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select liveschool_internal.messaging_active(p_teacher, array['teacher'])
    and exists (
      select 1 from public.courses c join public.course_enrollments e on e.course_id = c.id
      where c.id = p_course and c.status = 'published' and e.status = 'active'
        and finance.access_allowed(e.student_id,c.id,null)
        and (c.teacher_id = p_teacher or exists (
          select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
          where g.course_id=c.id and g.active and g.teacher_id=p_teacher and m.student_id=e.student_id
        ))
        and liveschool_internal.messaging_active(e.student_id, array['student'])
        and ((e.student_id = p_user and liveschool_internal.messaging_active(p_user, array['student']))
          or (liveschool_internal.messaging_active(p_user, array['parent']) and exists (
            select 1 from public.guardian_links g where g.student_id = e.student_id and g.guardian_id = p_user
          )))
    );
$$;


create or replace function liveschool_internal.messaging_member(p_thread uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat_threads t
    where t.id = p_thread and case t.kind
      when 'academic' then p_user in (t.requester_id,t.counterpart_id)
        and liveschool_internal.messaging_academic(t.requester_id,t.counterpart_id,t.course_id)
      when 'group' then exists (
        select 1 from public.learning_groups g where g.id = t.group_id and g.active and (
          (g.teacher_id = p_user and liveschool_internal.messaging_active(p_user,array['teacher']))
          or (liveschool_internal.messaging_active(p_user,array['student']) and finance.access_allowed(p_user,g.course_id,g.id) and exists (
            select 1 from public.group_members m where m.group_id = g.id and m.student_id = p_user
          ))
        )
      )
      when 'administration' then liveschool_internal.messaging_active(t.requester_id,array['student','teacher','parent'])
        and (p_user = t.requester_id or (p_user = t.counterpart_id
          and liveschool_internal.messaging_active(p_user,array['owner','admin'])))
      else false end
  );
$$;


create or replace function public.finance_transition_offer(p_offer uuid,p_publish boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.offers;
begin
  select * into item from finance.offers where id=p_offer for update;
  if not found or not finance.allowed(auth.uid(),item.course,'offers') or p_publish is null or nullif(trim(p_reason),'') is null
     then raise exception 'finance_denied' using errcode='42501'; end if;
  if item.retired_at is not null or (p_publish and item.published_at is not null) then return false; end if;
  if p_publish and item.price_minor>0 and not exists(select 1 from finance.managed_courses where course=item.course)
    then raise exception 'finance_course_not_enabled' using errcode='22023'; end if;
  if p_publish and (not exists(select 1 from public.courses where id=item.course and status='published')
    or (item.group_id is not null and not exists(select 1 from public.learning_groups
      where id=item.group_id and course_id=item.course and active))) then return false; end if;
  update finance.offers set published_at=case when p_publish then clock_timestamp() else published_at end,
    retired_at=case when not p_publish then clock_timestamp() end where id=item.id;
  perform finance.log('offer_state',item.id,jsonb_build_object('published',item.published_at is not null),
    jsonb_build_object('published',p_publish),trim(p_reason));
  return true;
end;
$$;


alter policy "Students read their accessible lesson completions" on public.lesson_completions
using (student_id=(select auth.uid()) and liveschool_internal.has_active_role((select auth.uid()),array['student']));
