BEGIN READ ONLY;
WITH expected(name,digest) AS (VALUES ('liveschool_internal.validate_class_session','366599423c66475909211e69d0199c6b'),
('liveschool_internal.capture_session_roster_on_insert','b05b0f6adc4689081529b38e46e84518'),
('public.manage_remedial_session','a30d43be72e0c8a30de97caeedc5cb72'),
('public.manage_class_session','fcfe5962dd49e164f9ea62fa43df7498'),
('public.class_session_join_url','51f5012e2ca7ea36415be6006b4c642c'),
('liveschool_internal.remedial_session_audience','a3840cd18818e5677d91ce3c7f84bc7e'),
('liveschool_internal.can_access_attendance_session','906460974ba5451bd8aacd9c9e188ebf'),
('liveschool_internal.can_read_attendance_row','ef43f651664f961a42edcbcef13726f4'),
('public.record_session_attendance','d1dcfc19f16445a86d098bd8a176568d'))
SELECT jsonb_build_object('routine_count',count(*),'mismatches', array_agg(e.name) FILTER (WHERE p.oid IS NULL OR md5(regexp_replace(p.prosrc,'[[:space:]]+','','g'))<>e.digest OR NOT p.prosecdef OR NOT coalesce('search_path=""'=ANY(p.proconfig),false)),
 'schedule_guard',pg_get_functiondef('liveschool_internal.remedial_allowed(text)'::regprocedure),
 'class_create_guard',strpos(pg_get_functiondef('public.remedial_save(uuid,text,text,text,text,text,date,date,integer)'::regprocedure),'remedial_allowed')>0,
 'finance_guard',strpos(pg_get_functiondef('liveschool_internal.messaging_member(uuid,uuid)'::regprocedure),'finance.access_allowed(p_user,g.course_id,g.id)')>0,
 'policies',(SELECT jsonb_object_agg(policyname,qual) FROM pg_policies WHERE schemaname='public' AND tablename='class_sessions'),
 'trigger',(SELECT pg_get_triggerdef(oid) FROM pg_trigger WHERE tgrelid='public.class_sessions'::regclass AND tgname='class_session_teacher_consistency' AND tgenabled IN ('O','A')),
 'index',pg_get_indexdef('public.class_sessions_remedial_schedule'::regclass),
 'orphan_attendance',(SELECT count(*) FROM public.session_attendance a WHERE NOT EXISTS(SELECT 1 FROM public.session_roster_entries r WHERE (r.session_id,r.student_id)=(a.session_id,a.student_id))))
FROM expected e LEFT JOIN pg_namespace n ON n.nspname=split_part(e.name,'.',1) LEFT JOIN pg_proc p ON p.pronamespace=n.oid AND p.proname=split_part(e.name,'.',2);
COMMIT;
