create or replace function public.delete_learning_group(p_actor uuid, p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not exists (
    select 1
    from public.account_roles as roles
    join public.profiles as profile on profile.user_id = roles.user_id
    where roles.user_id = p_actor
      and roles.role_code in ('admin', 'owner')
      and profile.status = 'active'
  ) then
    raise exception 'group_forbidden' using errcode = '42501';
  end if;

  delete from public.learning_groups where id = p_group;
  if not found then
    raise exception 'group_missing' using errcode = 'P0002';
  end if;
end;
$function$;

revoke all on function public.delete_learning_group(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_learning_group(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
