select has_any_column_privilege('authenticated','public.chat_messages','insert') inserts,
has_any_column_privilege('authenticated','public.chat_messages','update') updates,has_table_privilege('authenticated','public.chat_messages','delete') deletes,
(select array_agg(tgname) from pg_trigger where tgrelid='public.chat_messages'::regclass and not tgisinternal) triggers,
(select array_agg(proname) from pg_proc where pronamespace='liveschool_internal'::regnamespace and proname in ('messaging_signal','messaging_can_read','messaging_member')) helpers,
(select count(*) from storage.objects where bucket_id in ('portal-private','lesson-media')) existing;
