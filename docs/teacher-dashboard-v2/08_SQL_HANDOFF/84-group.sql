select liveschool_internal.messaging_active(g.teacher_id,array['teacher']) active_teacher,t.user_id is not null has_profile, t.subject_id is not distinct from c.subject_id same_subject,coalesce(t.onboarding_details->'grades' @> jsonb_build_array(c.grade_id),false) grade_approved,c.grade_id is not null grade_defined,c.subject_id is not null subject_defined,
(select count(*) from public.group_members m where m.group_id=g.id) members,
(select count(*) from public.class_sessions s where s.group_id=g.id) history,
(select count(*) from public.class_sessions s where s.group_id=g.id and ends_at>=now()) upcoming,
(select count(*) from public.course_enrollments e where e.course_id=c.id and e.status='active') subscriptions,
(select count(*) from liveschool_internal.specializations r where r.teacher=g.teacher_id and r.grade=c.grade_id and r.subject=c.subject_id and r.accepted) exceptions
from public.learning_groups g join public.courses c on c.id=g.course_id left join public.teacher_profiles t on t.user_id=g.teacher_id
where g.active and not liveschool_internal.qualified(g.teacher_id,c.grade_id,c.subject_id);
