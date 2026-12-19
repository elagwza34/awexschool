begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('request_specialization','review_specialization','specialization_history','teacher_propose_remedial')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
create function public.request_specialization(p_grade text,p_subject text,p_evidence text) returns boolean language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['teacher']) or liveschool_internal.qualified(auth.uid(),p_grade,p_subject)
 or not exists(select from liveschool_internal.portal_files where owner_id=auth.uid() and name=p_evidence and message_id is null and approved)
 then return false; end if;
 insert into liveschool_internal.specializations(teacher,grade,stage,subject,evidence)
 select auth.uid(),g.id,g.stage_id,s.id,p_evidence from public.grades g cross join public.subjects s
 where g.id=p_grade and s.id=p_subject and g.stage_id is not null on conflict do nothing returning id into k;
 if k is null then return false; end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin' and user_id<>auth.uid()
 and liveschool_internal.messaging_active(user_id,array['admin']) on conflict do nothing;
 return true;
end $$;
create function public.review_specialization(p_id uuid,p_accept boolean,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['admin']) or p_accept is null or coalesce(length(trim(p_reason)),0) not between 1 and 500 then return false; end if;
 update liveschool_internal.specializations r set reviewer=auth.uid(),accepted=p_accept,reason=trim(p_reason),reviewed=clock_timestamp()
 where r.id=p_id and r.teacher<>auth.uid() and r.accepted is null and (not p_accept or
 (liveschool_internal.messaging_active(r.teacher,array['teacher']) and exists(select from public.grades g where g.id=r.grade and g.stage_id=r.stage)
 and exists(select from liveschool_internal.portal_files f where f.name=r.evidence and f.owner_id=r.teacher and f.approved and f.message_id is null)))
 returning teacher into t;
 if not found then return false; end if;
 perform liveschool_internal.notify_event(t,'teacher_specialization',p_id::text,p_id);
 return true;
end $$;
create function public.specialization_history(p_admin boolean default false) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('name',p.display_name,'grade_name',coalesce(to_jsonb(g)->>'name',g.id),
 'subject_name',coalesce(to_jsonb(s)->>'name',s.id)) order by r.submitted desc),'[]'::jsonb)
 from liveschool_internal.specializations r join public.profiles p on p.user_id=r.teacher join public.grades g on g.id=r.grade join public.subjects s on s.id=r.subject
 where case when p_admin then liveschool_internal.messaging_active(auth.uid(),array['admin'])
 else r.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']) end
$$;
create function liveschool_internal.check_assignment_specialization() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='learning_groups' then
 if new.active and not exists(select from public.courses c where c.id=new.course_id and liveschool_internal.qualified(new.teacher_id,c.grade_id,c.subject_id)) then raise insufficient_privilege; end if;
 elsif tg_table_name='exams' then
 if new.group_id is not null and not exists(select from public.learning_groups g join public.courses c on c.id=g.course_id
 where g.id=new.group_id and g.course_id=new.course and g.active and liveschool_internal.qualified(g.teacher_id,c.grade_id,c.subject_id)) then raise insufficient_privilege; end if;
 elsif new.teacher_id is not null and not liveschool_internal.qualified(new.teacher_id,new.grade_id,new.subject_id) then raise insufficient_privilege;
 end if;
 return new;
end $$;
create trigger specialization_assignment before insert or update of teacher_id,course_id,active on public.learning_groups for each row execute function liveschool_internal.check_assignment_specialization();
create trigger specialization_remedial before insert or update of teacher_id,grade_id,subject_id on public.remedial_classes for each row execute function liveschool_internal.check_assignment_specialization();
create trigger specialization_exam before insert or update of group_id,course on academic.exams for each row execute function liveschool_internal.check_assignment_specialization();
revoke all on function liveschool_internal.qualified(uuid,text,text),liveschool_internal.check_assignment_specialization(),public.request_specialization(text,text,text),public.review_specialization(uuid,boolean,text),public.specialization_history(boolean) from public,anon,authenticated;
grant execute on function public.request_specialization(text,text,text),public.review_specialization(uuid,boolean,text),public.specialization_history(boolean) to authenticated;

alter table public.remedial_classes add column proposal_mode text check(proposal_mode in ('individual','group')),
 add constraint individual_seat check(proposal_mode is distinct from 'individual' or capacity=1);

create or replace function public.teacher_propose_remedial(p_id uuid,p_name text,p_grade text,p_mode text,p_plan text,p_goals text,p_start date,p_end date)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); subject text;
begin
 if not coalesce(liveschool_internal.messaging_active(actor,array['teacher']),false) then raise insufficient_privilege; end if;
  if left(p_grade,1)='@' then
 select r.grade,r.subject into p_grade,subject from liveschool_internal.specializations r where '@'||r.id::text=p_grade and r.teacher=actor and r.accepted;
 else
 select t.subject_id into subject from public.teacher_profiles t where t.user_id=actor
 and (t.onboarding_details->'grades') @> jsonb_build_array(p_grade) for share;
 end if;
 if not liveschool_internal.qualified(actor,p_grade,subject) then raise insufficient_privilege; end if;
 if subject is null then raise insufficient_privilege; end if;
 if p_mode is null or p_mode not in ('individual','group') or nullif(btrim(p_goals),'') is null or nullif(btrim(p_plan),'') is null
   or not isfinite(p_start) or not isfinite(p_end) then raise invalid_parameter_value; end if;
 insert into public.remedial_classes(id,name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity,status,proposal_mode)
 values(p_id,trim(p_name),trim(p_plan),trim(p_goals),p_grade,subject,actor,p_start,p_end,1,'draft',p_mode);
 insert into public.remedial_activity(class_id,actor_id,event) values(p_id,actor,'created');
 return p_id;
end $$;

create or replace function liveschool_internal.cover_candidates(p_session uuid) returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
 select p.user_id,p.display_name::text from public.class_sessions s
 left join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
 left join public.courses c on c.id=g.course_id
 left join public.remedial_classes rc on rc.id=s.remedial_class_id and rc.teacher_id=s.teacher_id and rc.status in ('active','scheduled')
 join public.teacher_profiles t on liveschool_internal.qualified(t.user_id,coalesce(c.grade_id,rc.grade_id),coalesce(c.subject_id,rc.subject_id))
 join public.profiles p on p.user_id=t.user_id
 where s.id=p_session and s.status='scheduled' and s.starts_at>clock_timestamp() and p.user_id<>s.teacher_id
 and p.user_id<>auth.uid() and liveschool_internal.messaging_active(p.user_id,array['teacher'])
 and not exists(select from public.class_sessions other where other.id<>s.id and other.status<>'cancelled'
 and other.starts_at<s.ends_at and other.ends_at>s.starts_at
 and liveschool_internal.executor_for(other.id,other.teacher_id)=p.user_id)
$$;

revoke all on function liveschool_internal.check_assignment_specialization() from service_role;

revoke all on function public.request_specialization(p_grade text, p_subject text, p_evidence text) from public,anon,service_role;
grant execute on function public.request_specialization(p_grade text, p_subject text, p_evidence text) to authenticated;
revoke all on function public.review_specialization(p_id uuid, p_accept boolean, p_reason text) from public,anon,service_role;
grant execute on function public.review_specialization(p_id uuid, p_accept boolean, p_reason text) to authenticated;
revoke all on function public.specialization_history(p_admin boolean) from public,anon,service_role;
grant execute on function public.specialization_history(p_admin boolean) to authenticated;
revoke all on function public.teacher_propose_remedial(p_id uuid, p_name text, p_grade text, p_mode text, p_plan text, p_goals text, p_start date, p_end date) from public,anon,service_role;
grant execute on function public.teacher_propose_remedial(p_id uuid, p_name text, p_grade text, p_mode text, p_plan text, p_goals text, p_start date, p_end date) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('request_specialization','public.request_specialization(p_grade text, p_subject text, p_evidence text) -> boolean','authenticated'),
('review_specialization','public.review_specialization(p_id uuid, p_accept boolean, p_reason text) -> boolean','authenticated'),
('specialization_history','public.specialization_history(p_admin boolean) -> jsonb','authenticated'),
('teacher_propose_remedial','public.teacher_propose_remedial(p_id uuid, p_name text, p_grade text, p_mode text, p_plan text, p_goals text, p_start date, p_end date) -> uuid','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if exists(select from public.remedial_classes) or exists(select from liveschool_internal.specializations) or (select count(*) from public.learning_groups)<>3 then raise exception 'Assignment baseline changed';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('request_specialization','review_specialization','specialization_history','teacher_propose_remedial')) as rolled_back;
