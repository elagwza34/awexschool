begin read only;
do $$begin
 if has_function_privilege('authenticated','public.replace_teacher_thumbnail(uuid,text)','execute') or
 has_function_privilege('anon','public.issue_remedial_fee(uuid,uuid,bigint,timestamptz,timestamptz,text)','execute') or
 not has_function_privilege('authenticated','public.submit_teacher_identity(text,text,text,text,integer)','execute') or
 not exists(select from pg_trigger where tgrelid='public.teacher_profile_changes'::regclass and tgname='publish_identity' and tgenabled='O') then raise exception 'Identity or agreement privileges mismatch'; end if;
 if exists(select from finance.earnings e join finance.agreements a on a.id=e.agreement join public.class_sessions s on s.id=e.session_id where a.remedial is not null and (a.remedial is distinct from s.remedial_class_id or a.teacher<>e.teacher or a.fixed_minor<>e.amount_minor)) then raise exception 'Remedial attribution mismatch'; end if;
end $$;
commit;
