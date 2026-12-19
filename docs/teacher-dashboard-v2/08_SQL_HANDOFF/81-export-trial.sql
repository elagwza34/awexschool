begin;
set local lock_timeout='4s';
set local statement_timeout='15s';
do $pre$
begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.teacher_service_report(uuid,uuid,date,date)'::regprocedure) is distinct from '139c7569ad4df7fc9a2a80bbb33f5134'
 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.teacher_earning_entries()'::regprocedure) is distinct from 'f212c5761facd83519cc1cedebe1f032'
 then raise exception 'Export scope changed'; end if;
end $pre$;
create table liveschool_internal.teacher_exports(
 id uuid primary key default gen_random_uuid(),actor uuid not null,format text not null,
 group_id uuid,class_id uuid,start_date date,until_date date,created_at timestamptz not null default clock_timestamp());
alter table liveschool_internal.teacher_exports enable row level security;
revoke all on liveschool_internal.teacher_exports from public,anon,authenticated;
create trigger immutable_export before update or delete on liveschool_internal.teacher_exports for each row execute function finance.immutable();
create function public.teacher_export(p_format text,p_group uuid,p_class uuid,p_start date,p_until date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
 if p_format is null or p_format not in ('print','excel') or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']),false) then return null; end if;
 if num_nonnulls(p_group,p_class,p_start,p_until)=0 then rows:=public.teacher_earning_entries();
 else rows:=public.teacher_service_report(p_group,p_class,p_start,p_until); end if;
 if rows is null or jsonb_array_length(rows)=0 then return null; end if;
 insert into liveschool_internal.teacher_exports(actor,format,group_id,class_id,start_date,until_date)
 values(auth.uid(),p_format,p_group,p_class,p_start,p_until);
 return rows;
end $$;

revoke all on liveschool_internal.teacher_exports from service_role;
revoke all on function public.teacher_export(text,uuid,uuid,date,date) from public,anon,service_role;
grant execute on function public.teacher_export(text,uuid,uuid,date,date) to authenticated;
do $check$
declare f regprocedure:='public.teacher_export(text,uuid,uuid,date,date)'::regprocedure;
begin
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute')
 or not (select relrowsecurity from pg_class where oid='liveschool_internal.teacher_exports'::regclass)
 or exists(select from unnest(array['authenticated','anon','service_role']) r where has_table_privilege(r,'liveschool_internal.teacher_exports','select,insert,update,delete,truncate,references,trigger,maintain'))
 or not exists(select from pg_trigger where tgrelid='liveschool_internal.teacher_exports'::regclass and tgname='immutable_export' and tgenabled='O')
 then raise exception 'Export verification failed'; end if;
end $check$;
rollback;
select to_regclass('liveschool_internal.teacher_exports') is null as rolled_back;
