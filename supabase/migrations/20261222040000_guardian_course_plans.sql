begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

-- The parent-specific branch previously granted full lesson access. Keep the
-- three independent grants (administrator, assigned teacher, enrolled student).
do $patch$
declare def text; marker text:='  if liveschool_internal.has_active_role(actor_id, array[''parent''])'; body text;
begin
 select pg_get_functiondef(oid),replace(prosrc,chr(13),'') into strict def,body
 from pg_proc where oid='liveschool_internal.can_read_course_lessons(uuid)'::regprocedure;
 if md5(body)<>'1883caa5cc37ea2bccb444480487833c' or position(marker in body)=0 then
   raise exception 'Lesson access definition mismatch';
 end if;
 execute split_part(def,marker,1)||'  return false; end; $function$';
end $patch$;

-- A guardian can see metadata for their own child's actual enrollments only.
-- Keep pending/declined requests separate from earned access and prior groups.
create function public.guardian_course_plans(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or p_student=auth.uid()
 or liveschool_internal.scoped_family('academic',auth.uid(),p_student) is not true then return null; end if;
 return (
 with purchases as (
  select e.* from finance.entitlements e
  join finance.orders o on o.id=e.order_id and o.student=e.student and o.course=e.course
  join finance.offers f on f.id=o.offer and f.remedial_id is null
  where e.student=p_student
 ), ids as (
  select course_id id from public.course_enrollments where student_id=p_student and status='active'
  union select course from purchases
 ), memberships as (
  select g.course_id,g.name,g.id,g.teacher_id,g.active and finance.access_allowed(p_student,g.course_id,g.id) current_member
  from public.group_members m join public.learning_groups g on g.id=m.group_id
  where m.student_id=p_student
  union all
  select g.course_id,g.name,g.id,g.teacher_id,false from purchases e
  join public.learning_groups g on g.course_id=e.course and (g.id=e.group_id or exists(
    select from liveschool_internal.transfers t where t.item=e.order_id and t.previous_group=g.id))
  where not exists(select from public.group_members m where m.student_id=p_student and m.group_id=g.id)
 ), eligible as (
  select c.id,c.title,c.status='published' and (
   (exists(select from public.course_enrollments a where a.student_id=p_student and a.course_id=c.id and a.status='active')
     and finance.access_allowed(p_student,c.id,null))
   or exists(select from purchases e join memberships m on m.id=e.group_id and m.current_member
     where e.course=c.id and e.revoked_at is null and e.suspended_at is null
       and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp())
   ) as available
  from ids join public.courses c using(id)
 )
 select coalesce(jsonb_agg(jsonb_build_object('course',c.id,'title',c.title,'active',c.available,
 'groups',coalesce((select jsonb_agg(distinct jsonb_build_object('name',m.name,'active',m.current_member and c.available))
     from memberships m where m.course_id=c.id),'[]'::jsonb),
 'units',coalesce((select jsonb_agg(jsonb_build_object('title',u.title,'lessons',
    coalesce((select jsonb_agg(jsonb_build_object('title',l.title,'completed',lc.completed_at,
     'attachment',nullif(e.units->(u.position-1)->'lessons'->(l.position-1)->>'asset','') is not null,
     'exercise',nullif(e.units->(u.position-1)->'lessons'->(l.position-1)->>'exercise','') is not null)
      order by l.position,l.id) from public.lessons l
      left join public.lesson_completions lc on lc.lesson_id=l.id and lc.student_id=p_student
      where l.unit_id=u.id and (c.available or lc.completed_at is not null)),'[]'::jsonb))
    order by u.position,u.id) from public.course_units u
    left join lateral (select units from public.course_editions where course_id=c.id and state='published' order by revision desc limit 1) e on true
    where u.course_id=c.id and (c.available or exists(select from public.lessons l join public.lesson_completions lc on lc.lesson_id=l.id where l.unit_id=u.id and lc.student_id=p_student))),'[]'::jsonb))
    order by c.title,c.id),'[]'::jsonb) from eligible c
 );
end $$;
revoke all on function public.guardian_course_plans(uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_course_plans(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
