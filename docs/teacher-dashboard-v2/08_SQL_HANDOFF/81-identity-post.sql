begin read only;
do $verify$
declare f regprocedure; a regprocedure:='public.submit_teacher_identity(text,text,text,text,integer)'::regprocedure;
begin
 if (select md5(jsonb_agg(to_jsonb(c)-'educational_name'-'years' order by c.id)::text) from public.teacher_profile_changes c) is distinct from '1d106c3ad68993251cfac039e0f89e84'
 or exists(select from public.teacher_profile_changes where educational_name is not null or years is not null)
 or not (select relrowsecurity from pg_class where oid='liveschool_internal.teacher_thumbnails'::regclass)
 or not exists(select from pg_trigger where tgname='publish_identity' and tgrelid='public.teacher_profile_changes'::regclass and tgenabled='O')
 then raise exception 'Profile verification failed'; end if;
 foreach f in array array[a,'public.read_teacher_thumbnail(uuid)'::regprocedure,'public.replace_teacher_thumbnail(uuid,text)'::regprocedure] loop
 if has_function_privilege('anon',f,'execute') or has_function_privilege('authenticated',f,'execute')<>(f=a) or has_function_privilege('service_role',f,'execute')<>(f<>a) then raise exception 'Identity grant mismatch';end if;
 end loop;
end $verify$;
select count(*) as requests from public.teacher_profile_changes;
rollback;
