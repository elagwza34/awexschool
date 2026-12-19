begin read only;
do $$ begin
 if current_setting('server_version_num')::int<150000 or to_regclass('finance.agreement_acceptances') is null
 or to_regprocedure('liveschool_internal.message_visible(uuid)') is null
 or to_regprocedure('liveschool_internal.learning_group_seats_used(uuid)') is null
 or to_regclass('finance.group_allocations') is not null or to_regclass('liveschool_internal.session_sync') is not null
 or to_regclass('liveschool_internal.portal_files') is not null or to_regclass('liveschool_internal.session_requests') is not null
 or exists(select from storage.buckets where id in ('portal-private','lesson-media'))
 or not exists(select from pg_class where oid='storage.objects'::regclass and relrowsecurity)
 or not exists(select from pg_constraint where conrelid='public.session_meetings'::regclass and conname='session_meetings_join_url_check')
 or exists(select from finance.earnings where session_id is not null group by session_id having count(*)>1)
 then raise exception 'operations prerequisites or drift need review'; end if;
end $$;
select oid::regprocedure,md5(pg_get_functiondef(oid)),proacl from pg_proc where proname in
 ('teacher_session_marks','teacher_review_mark','activate','finance_place_order','save_course_edition','can_read_course_lessons') order by 1;
select count(*) as historical_groups from public.learning_groups;
select count(*) as historical_earnings from finance.earnings;
rollback;
