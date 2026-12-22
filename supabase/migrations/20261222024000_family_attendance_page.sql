begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

create function public.family_attendance_page(p_student uuid,p_session uuid,p_from date,p_until date,p_page integer)
returns jsonb language sql stable security definer set search_path='' as $$
 with learners as materialized (
   select l.student_id,p.display_name from public.guardian_links l
   join public.profiles p on p.user_id=l.student_id
   where l.guardian_id=auth.uid() and (p_student is null or p_student=l.student_id)
   and liveschool_internal.scoped_family('attendance',auth.uid(),l.student_id)
 ), eligible as materialized (
   select r.student_id,s.id session_id,s.title,s.starts_at,s.ends_at,s.remedial_class_id is not null remedial,
     case when m.status='excused' or m.teacher_reviewed_at is not null then m.status end mark
   from learners l join public.session_roster_entries r on r.student_id=l.student_id
   join public.class_sessions s on s.id=r.session_id
   left join public.session_attendance m on m.session_id=s.id and m.student_id=r.student_id
   where s.status='completed' and (s.group_id is not null or s.remedial_class_id is not null)
   and (r.enrolled_at is null or r.enrolled_at<=s.starts_at)
   and (p_session is null or s.id=p_session)
   and (p_from is null or s.starts_at>=p_from::timestamp at time zone 'Africa/Cairo')
   and (p_until is null or s.starts_at<(p_until+1)::timestamp at time zone 'Africa/Cairo')
 ), summary as (
   select l.student_id,l.display_name,count(e.session_id) eligible,
   count(*) filter(where mark='present') present,count(*) filter(where mark='late') late,
   count(*) filter(where mark='absent') absent,count(*) filter(where mark='excused') excused
   from learners l left join eligible e using(student_id) group by l.student_id,l.display_name
 ), page as (
   select * from eligible order by starts_at desc,session_id,student_id limit 50 offset 50::bigint*greatest(p_page::bigint-1,0)
 )
 select case when p_page>=1 and (p_from is null or p_until is null or p_from<=p_until)
   and (p_student is null or exists(select from learners)) then jsonb_build_object(
   'summary',coalesce((select jsonb_agg(to_jsonb(t) order by t.student_id) from summary t),'[]'),
   'records',coalesce((select jsonb_agg(jsonb_build_object(
      'student_id',e.student_id,'session_id',e.session_id,'status',coalesce(e.mark,'pending'),
      'profiles',jsonb_build_object('display_name',l.display_name),
      'class_sessions',jsonb_build_object('title',e.title,'starts_at',e.starts_at),
      'remedial',e.remedial,
      'required_seconds',case when w.session_id is null then floor(extract(epoch from e.ends_at-e.starts_at))
           else (select floor(extract(epoch from sum(upper(span)-lower(span)))) from unnest(w.educational) span) end,
      'attended_seconds',liveschool_internal.connection(e.session_id,e.student_id)->'seconds')
      order by e.starts_at desc,e.session_id,e.student_id)
    from page e join learners l using(student_id)
    left join liveschool_internal.required_time w on w.session_id=e.session_id),'[]')) end
$$;
revoke all on function public.family_attendance_page(uuid,uuid,date,date,integer) from public,anon,authenticated,service_role;
grant execute on function public.family_attendance_page(uuid,uuid,date,date,integer) to authenticated;
notify pgrst,'reload schema';
commit;
