select (select count(*) from public.chat_messages) messages,(select count(*) from public.chat_threads) threads,
(select count(*) from public.chat_messages m join public.chat_threads t on t.id=m.thread_id where t.kind in ('group','remedial') and not exists(select from public.in_app_notifications n where n.thread_id=t.id and n.source_id=m.id and n.event_type='message')) missing_receipts,
(select array_agg(policyname) from pg_policies where schemaname='public' and tablename='chat_messages') policies,
(select count(*) from storage.buckets where id in ('portal-private','lesson-media')) buckets,
(select count(*) from public.course_editions) editions,
(select count(*) from public.lessons) lessons,
(select count(*) from public.lesson_completions) completions,
(select array_agg(attname) from pg_attribute where attrelid='public.course_editions'::regclass and attnum>0) edition_columns;
