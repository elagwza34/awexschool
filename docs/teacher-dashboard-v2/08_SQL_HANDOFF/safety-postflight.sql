begin read only;
set local statement_timeout='15s';
do $check$
declare f regprocedure; t regclass;
begin
 foreach f in array array['public.book_remedial_sessions(uuid,uuid,uuid[],uuid)'::regprocedure,
   'public.publish_session_price(uuid,uuid,bigint,integer,text)'::regprocedure,
   'public.final_teacher_statement()'::regprocedure] loop
   if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute')
     then raise exception 'incorrect grants %',f; end if;
 end loop;
 f:='public.transition_account(uuid,uuid,uuid,text,text)'::regprocedure;
 if not has_function_privilege('service_role',f,'execute') or has_function_privilege('authenticated',f,'execute')
   or has_function_privilege('anon',f,'execute') then raise exception 'transition grants'; end if;
 foreach t in array array['finance.session_prices'::regclass,'liveschool_internal.teacher_departures'::regclass,
    'liveschool_internal.account_transition'::regclass] loop
   if not (select relrowsecurity from pg_class where oid=t)
     or has_table_privilege('authenticated',t,'select,insert,update,delete')
     or has_table_privilege('anon',t,'select,insert,update,delete')
     then raise exception 'unexpected direct access %',t; end if;
 end loop;
 foreach t in array array['public.profiles'::regclass,'public.account_roles'::regclass,
   'public.teacher_profiles'::regclass,'public.guardian_links'::regclass,
   'storage.objects'::regclass,'realtime.messages'::regclass] loop
   if not exists(select from pg_policy p join pg_class c on c.oid=p.polrelid where c.oid=t and c.relrowsecurity
     and not p.polpermissive and p.polname='live_account_required') then raise exception 'missing guard %',t; end if;
 end loop;
 if not exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) x
   where s.setrole='authenticator'::regrole and x='pgrst.db_pre_request=public.require_assurance')
    then raise exception 'verify active MFA and session pre-request hook'; end if;
 if (select count(*) from pg_trigger where tgenabled in ('O','A') and (tgrelid,tgname) in (
   ('finance.session_prices'::regclass,'preserve_session_price'),
   ('finance.claims'::regclass,'session_collection_guard'),
   ('public.account_roles'::regclass,'require_reappointment')))<>3 then raise exception 'trigger missing'; end if;
end $check$;
rollback;
