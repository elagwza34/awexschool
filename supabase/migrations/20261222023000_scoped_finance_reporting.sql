begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

create function liveschool_internal.report_operator() returns boolean
language sql stable security definer set search_path='' as $$
 select liveschool_internal.active_request_account()
 and liveschool_internal.messaging_active(auth.uid(),array['admin'])
 and exists(select from auth.users where id=auth.uid() and not coalesce(raw_app_meta_data?'qa_run',false)
   and (banned_until is null or banned_until<=clock_timestamp()))
$$;
revoke all on function liveschool_internal.report_operator() from public,anon,authenticated,service_role;

create function public.finance_report_scopes() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if liveschool_internal.report_operator() is not true then return null;end if;
 perform public.require_assurance();
 return jsonb_build_object(
 'people',(select coalesce(jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.display_name,
 'eligible',p.user_id<>auth.uid() and liveschool_internal.messaging_active(p.user_id,array['admin','manager'])
 and (u.banned_until is null or u.banned_until<=now())) order by p.display_name,p.user_id),'[]')
 from public.profiles p join auth.users u on u.id=p.user_id
 where not coalesce(u.raw_app_meta_data?'qa_run',false)
 and (exists(select from public.account_roles r where r.user_id=p.user_id and role_code in ('admin','manager'))
 or exists(select from finance.delegations d where d.actor=p.user_id and permission='report'))),
 'courses',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title) order by c.title,c.id),'[]')
 from public.courses c where not exists(select from auth.users u where u.id=c.teacher_id and u.raw_app_meta_data?'qa_run')),
 'grants',(select coalesce(jsonb_agg(jsonb_build_object('actor',d.actor,'course',d.course)),'[]')
 from finance.delegations d join auth.users u on u.id=d.actor join public.courses c on c.id=d.course
 where d.permission='report' and not coalesce(u.raw_app_meta_data?'qa_run',false)
 and not exists(select from auth.users t where t.id=c.teacher_id and t.raw_app_meta_data?'qa_run')));
end $$;
revoke all on function public.finance_report_scopes() from public,anon,authenticated,service_role;
grant execute on function public.finance_report_scopes() to authenticated;

-- Restrict only report operations. Keep the existing atomic write and finance.log.
do $patch$
declare body text; needle text:='  if not liveschool_internal.messaging_active(auth.uid(),';
begin
 select pg_get_functiondef(oid) into strict body from pg_proc
 where oid='public.finance_delegate(uuid,uuid,text,boolean,text)'::regprocedure
 and md5(replace(replace(replace(prosrc,chr(13),''),'array[''owner'']','array[''owner'',''admin'']'),
 'array[''admin'']','array[''owner'',''admin'']'))='542750430c13674729b32e3327e301b9';
 if array_length(string_to_array(body,needle),1)<>2 then raise exception 'Unexpected finance delegate definition';end if;
 execute replace(body,needle,$guard$  if p_permission='report' then
    if liveschool_internal.report_operator() is not true or p_grant is null
      or p_actor is null or p_course is null or coalesce(length(btrim(p_reason)),0) not between 3 and 300
      then raise insufficient_privilege;end if;
    perform public.require_assurance();
    if p_grant and (auth.uid()=p_actor or liveschool_internal.messaging_active(p_actor,array['admin','manager']) is not true
       or not exists(select from auth.users u where u.id=p_actor and not coalesce(u.raw_app_meta_data?'qa_run',false)
         and (u.banned_until is null or u.banned_until<=now()))
       or not exists(select from public.courses c where c.id=p_course and not exists(
         select from auth.users u where u.id=c.teacher_id and u.raw_app_meta_data?'qa_run')))
      then raise insufficient_privilege;end if;
  elsif not liveschool_internal.messaging_active(auth.uid(),$guard$);
end $patch$;
notify pgrst,'reload schema';
commit;
