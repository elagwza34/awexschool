begin;
set local lock_timeout='3s';
do $$ begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc
     where oid='liveschool_internal.assurance_ok()'::regprocedure and prosecdef)
   is distinct from '665f4387fda6e4b2adfcd03d0a4835dc'
 then raise exception 'Review changed assurance guard'; end if;
end $$;

create table liveschool_internal.student_security(
 version bigint generated always as identity primary key,
 mandatory boolean not null, actor uuid not null,
 changed timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.student_security enable row level security;
revoke all on liveschool_internal.student_security from public,anon,authenticated,service_role;
create trigger immutable_student_security before update or delete on liveschool_internal.student_security
 for each row execute function finance.immutable();

create function public.student_mfa_policy() returns boolean
 language sql stable security definer set search_path='' as $$
 select coalesce((select mandatory from liveschool_internal.student_security order by version desc limit 1),false)
$$;
create function public.set_student_mfa(p_required boolean) returns boolean
 language plpgsql security definer set search_path='' as $$
begin
 if p_required is null or auth.uid() is null or not coalesce(liveschool_internal.assured(),false)
 or not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false)
 then return false; end if;
 perform pg_advisory_xact_lock(72017);
 if public.student_mfa_policy()<>p_required then
   insert into liveschool_internal.student_security(mandatory,actor) values(p_required,auth.uid());
 end if;
 return true;
end $$;
revoke all on function public.student_mfa_policy(),public.set_student_mfa(boolean) from public,anon,authenticated,service_role;
grant execute on function public.student_mfa_policy(),public.set_student_mfa(boolean) to authenticated;

-- Keep the same guard identity for the API, Storage and Realtime policies.
create or replace function liveschool_internal.assurance_ok() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is null or liveschool_internal.assured() or not (
 exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified' and factor_type='totp')
 or (public.teacher_mfa_policy() and exists(select from public.account_roles where user_id=auth.uid() and role_code='teacher'))
 or (public.student_mfa_policy() and exists(select from public.account_roles where user_id=auth.uid() and role_code='student')))
$$;
do $$ begin
 if public.student_mfa_policy() or public.set_student_mfa(true)
 or has_function_privilege('anon','public.set_student_mfa(boolean)','execute')
 or not has_function_privilege('authenticated','public.student_mfa_policy()','execute')
 or has_table_privilege('authenticated','liveschool_internal.student_security','select,insert,update,delete')
 then raise exception 'Unexpected student assurance baseline';end if;
end $$;
notify pgrst,'reload schema';
commit;
