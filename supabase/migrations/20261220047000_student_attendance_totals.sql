begin;
set local lock_timeout='3s';
create function public.student_attendance_totals(p_from date,p_until date,p_session uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with eligible as (
   select case when m.status='excused' or m.teacher_reviewed_at is not null then m.status end as mark
   from public.session_roster_entries e
   join public.class_sessions s on s.id=e.session_id
   left join public.session_attendance m on m.session_id=e.session_id and m.student_id=e.student_id
   where e.student_id=auth.uid() and s.status='completed'
   and (s.group_id is not null or s.remedial_class_id is not null)
   and (e.enrolled_at is null or e.enrolled_at<=s.starts_at)
   and (p_session is null or e.session_id=p_session)
   and (p_from is null or (s.starts_at at time zone 'Africa/Cairo')::date>=p_from)
   and (p_until is null or (s.starts_at at time zone 'Africa/Cairo')::date<=p_until)
 )
 select case when liveschool_internal.messaging_active(auth.uid(),array['student'])
 and (p_from is null or p_until is null or p_from<=p_until)
 then jsonb_build_object('eligible',count(*),'present',count(*) filter(where mark='present'),
 'late',count(*) filter(where mark='late'),'absent',count(*) filter(where mark='absent'),
 'excused',count(*) filter(where mark='excused')) end from eligible
$$;
revoke all on function public.student_attendance_totals(date,date,uuid) from public,anon;
grant execute on function public.student_attendance_totals(date,date,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
