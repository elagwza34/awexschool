begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
-- Filter before paging. Only Auth-managed metadata identifies a QA account.
create function public.archived_operational_profiles()
returns table(user_id uuid,display_name text,status text,created_at timestamptz,account_roles jsonb)
language sql stable security definer set search_path='' as $$
 select p.user_id,p.display_name::text,p.status::text,p.created_at,
   (select jsonb_agg(jsonb_build_object('role_code',r.role_code) order by r.role_code)
    from public.account_roles r where r.user_id=p.user_id)
 from public.profiles p join auth.users u on u.id=p.user_id
 where liveschool_internal.messaging_active(auth.uid(),array['admin'])
 and exists(select from auth.users a where a.id=auth.uid() and a.deleted_at is null
   and (a.banned_until is null or a.banned_until<=now()) and not coalesce(a.raw_app_meta_data?'qa_run',false))
 and p.status='disabled' and not coalesce(u.raw_app_meta_data?'qa_run',false)
$$;
create function liveschool_internal.block_qa_reactivation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from auth.users where id=new.target and raw_app_meta_data?'qa_run') then
   raise insufficient_privilege;
 end if;
 return new;
end $$;
create trigger block_qa_reactivation before insert on liveschool_internal.account_transition
 for each row when(new.operation='reactivate') execute function liveschool_internal.block_qa_reactivation();
revoke all on function public.archived_operational_profiles(),liveschool_internal.block_qa_reactivation()
 from public,anon,authenticated,service_role;
grant execute on function public.archived_operational_profiles() to authenticated;
notify pgrst,'reload schema';
commit;
