begin;
set local lock_timeout='4s';
create function public.family_learning_report(p_student uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when liveschool_internal.family_scope(auth.uid(),p_student) then
 jsonb_build_object('results',coalesce((select jsonb_agg(jsonb_build_object('title',r.title,'score',r.score,'maximum',r.maximum,
 'date',r.published_at,'effective',r.effective,'policy',v.grading_policy) order by r.published_at desc)
 from public.exam_results() r join academic.attempts a on a.id=r.attempt join academic.versions v on v.id=a.version
 where a.student=p_student),'[]'::jsonb),
 'work',coalesce((select jsonb_agg(jsonb_build_object('title',a.title,'course',c.title,'date',a.created_at,'due',a.due_on,
 'submitted',s.submitted_at,'reviewed',s.feedback is not null) order by a.created_at desc)
 from public.course_assignments a join public.courses c on c.id=a.course_id
 left join public.course_assignment_submissions s on s.assignment_id=a.id and s.student_id=p_student
 where a.archived_at is null and c.status='published' and finance.access_allowed(p_student,c.id,a.group_id)
 and exists(select from public.course_enrollments e where e.course_id=c.id and e.student_id=p_student and e.status='active')
 and (a.group_id is null or exists(select from public.group_members m join public.learning_groups g on g.id=m.group_id
 where m.student_id=p_student and m.group_id=a.group_id and g.active and g.course_id=c.id
 and (a.due_on is null or a.due_on>=(m.enrolled_at at time zone 'Africa/Cairo')::date)))),'[]'::jsonb),
 'notes',coalesce((select jsonb_agg(jsonb_build_object('date',n->>'reviewed','title',n->>'title','note',n->>'body'))
 from jsonb_array_elements(public.operation_history('family',p_student,null)) n
 where n->>'kind' in ('shared','report') and n->>'decision'='true'),'[]'::jsonb))
 end
$$;
create function public.recommended_bookings() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('request',o.id,'classId',r.id,'title',r.name) order by r.name),'[]'::jsonb)
 from liveschool_internal.operational_requests o
 left join public.learning_groups g on g.id=o.resource
 left join public.courses c on c.id=g.course_id
 join public.remedial_classes r on r.teacher_id=o.actor and (r.id=o.resource or (r.grade_id=c.grade_id and r.subject_id=c.subject_id))
 where o.student=auth.uid() and o.decision and o.kind='recommend'
 and liveschool_internal.messaging_active(auth.uid(),array['student'])
 and liveschool_internal.teaches_member(o.actor,o.resource,o.student)
 and (select choice from liveschool_internal.recommendation_actions where request=o.id order by id desc limit 1)='interested'
 and jsonb_array_length(public.remedial_booking_options(r.id)->'sessions')>0
$$;
revoke all on function public.family_learning_report(uuid),public.recommended_bookings() from public,anon;
grant execute on function public.family_learning_report(uuid),public.recommended_bookings() to authenticated;
commit;
