begin;
set local statement_timeout='15s';
set local lock_timeout='3s';
create table liveschool_internal.followup_rules(
 id bigint generated always as identity primary key,
 attendance int check(attendance between 0 and 100), homework int check(homework between 0 and 100),
 exam int check(exam between 0 and 100), actor uuid not null, created_at timestamptz not null default clock_timestamp());
alter table liveschool_internal.followup_rules enable row level security;
revoke all on liveschool_internal.followup_rules from public,anon,authenticated;
create trigger immutable_followup_rules before update or delete on liveschool_internal.followup_rules for each row execute function finance.immutable();
create function public.followup_rules(p_save boolean default false,p_attendance int default null,p_homework int default null,p_exam int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher','admin']),false) then return null; end if;
 if p_save then
  if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false) then return null; end if;
  insert into liveschool_internal.followup_rules(attendance,homework,exam,actor) values(p_attendance,p_homework,p_exam,auth.uid());
 end if;
 return coalesce((select jsonb_build_object('attendance',attendance,'homework',homework,'exam',exam,'version',id)
 from liveschool_internal.followup_rules order by id desc limit 1),'{}'::jsonb);
end $$;
create function public.course_lesson_total(p_course uuid) returns bigint language sql stable security definer set search_path='' as $$
 select count(*) from public.lessons l join public.course_units u on u.id=l.unit_id
 where u.course_id=p_course and liveschool_internal.can_read_course_lessons(p_course);
$$;
revoke all on liveschool_internal.followup_rules from service_role;
revoke all on sequence liveschool_internal.followup_rules_id_seq from public,anon,authenticated,service_role;
revoke all on function public.course_lesson_total(uuid),public.followup_rules(boolean,int,int,int) from public,anon,service_role;
grant execute on function public.course_lesson_total(uuid),public.followup_rules(boolean,int,int,int) to authenticated;
do $verify$
declare f regprocedure;
begin
 foreach f in array array['public.course_lesson_total(uuid)'::regprocedure,'public.followup_rules(boolean,int,int,int)'::regprocedure] loop
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') then raise exception 'Academic grant mismatch'; end if;
 end loop;
 if not (select relrowsecurity from pg_class where oid='liveschool_internal.followup_rules'::regclass) or
 exists(select from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'liveschool_internal.followup_rules','select,insert,update,delete,truncate,references,trigger,maintain'))
 or auth.uid() is not null or public.course_lesson_total(null)<>0 or public.followup_rules() is not null then raise exception 'Academic isolation mismatch'; end if;
end $verify$;
rollback;
select to_regclass('liveschool_internal.followup_rules') is null and to_regprocedure('public.course_lesson_total(uuid)') is null as rolled_back;
