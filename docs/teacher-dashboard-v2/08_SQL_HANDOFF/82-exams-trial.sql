begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('prepare_remedial_pair','remedial_evaluations')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
create function public.prepare_remedial_pair(p_class uuid,p_template uuid,p_final uuid,p_rubric text,p_duration int,p_pass numeric,p_until timestamptz,p_before timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.remedial_classes; b academic.bank; f academic.bank; phase_name text; k uuid; v uuid; item record;
begin
 select * into c from public.remedial_classes where id=p_class and teacher_id=auth.uid() and status in ('draft','scheduled','active') for update;
 if not found or p_before is null or p_before<=clock_timestamp() or p_before>=p_until or not liveschool_internal.qualified(auth.uid(),c.grade_id,c.subject_id) or p_duration is null or p_duration not between 1 and 1440
 or p_pass is null or p_pass not between 0 and 100 or p_until is null or not isfinite(p_until) or p_until<=clock_timestamp()
 or exists(select from academic.exams where remedial=p_class) then return false; end if;
 select * into b from academic.bank where id=p_template and author=auth.uid() for share;
 if not found or jsonb_array_length(b.questions) not between 1 and 200 then return false; end if;
 select * into f from academic.bank where id=p_final and author=auth.uid() for share;
 if not found or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']),false)
 or coalesce(length(trim(p_rubric)),0) not between 10 and 2000 or b.id=f.id
 or jsonb_array_length(b.questions)<>jsonb_array_length(f.questions)
 or exists(select from jsonb_array_elements(b.questions) with ordinality x(q,n)
 join jsonb_array_elements(f.questions) with ordinality y(q,n) using(n)
 where x.q->>'kind' is distinct from y.q->>'kind' or (x.q->>'points')::numeric is distinct from (y.q->>'points')::numeric
 or x.q->>'scoring' is distinct from y.q->>'scoring')
 or exists(select from jsonb_array_elements(b.questions) x cross join jsonb_array_elements(f.questions) y
 where regexp_replace(lower(x->>'prompt'),'[[:space:][:punct:]]','','g')=regexp_replace(lower(y->>'prompt'),'[[:space:][:punct:]]','','g'))
 then return false; end if;
 insert into academic.pair_plans values(c.id,b.id,f.id,trim(p_rubric),auth.uid(),now());
 foreach phase_name in array array['initial','final'] loop
 if phase_name='final' then b:=f; end if;
 insert into academic.exams(remedial,phase,template,created_by) values(c.id,phase_name,b.id,auth.uid()) returning id into k;
 insert into academic.versions(exam,revision,title,instructions,duration_seconds,attempt_limit,pass_percent,opens_at,closes_at)
 values(k,1,left((case when phase_name='initial' then 'تقييم قبلي · ' else 'تقييم بعدي · ' end)||c.name,160),b.title,p_duration*60,1,p_pass,clock_timestamp(),case when phase_name='initial' then p_before else p_until end)
 returning id into v;
   for item in select value as q,ordinality as n from jsonb_array_elements(b.questions) with ordinality loop
    insert into academic.questions(version,ordinal,kind,prompt,options,answer_key,scoring,points)
    values(v,item.n,item.q->>'kind',item.q->>'prompt',coalesce(item.q->'options','[]'),
      nullif(item.q->'answer_key','null'),coalesce(item.q->>'scoring',case when item.q->>'kind' in ('essay','short') then 'manual' else 'exact' end),
      (item.q->>'points')::numeric);
  end loop;
 end loop;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',v::text,v from public.account_roles where role_code='admin' and user_id<>auth.uid()
 and liveschool_internal.messaging_active(user_id,array['admin']) on conflict do nothing;
 return true;
end $$;
revoke all on function public.prepare_remedial_pair(uuid,uuid,uuid,text,int,numeric,timestamptz,timestamptz) from public,anon;
grant execute on function public.prepare_remedial_pair(uuid,uuid,uuid,text,int,numeric,timestamptz,timestamptz) to authenticated;
create function academic.require_pair() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.teacher_id is distinct from old.teacher_id and exists(select from academic.exams where remedial=new.id)
 then raise exception 'review_assessment_assignment'; end if;
 if new.status is not distinct from old.status then return new; end if;
 if new.status in ('active','completed') and (select count(*) from academic.exams x join academic.versions v on v.exam=x.id where x.remedial=new.id and v.state='published')<>2
 then raise exception 'required_assessment_pair'; end if;
 if new.status='completed' and (not exists(select from public.remedial_memberships where class_id=new.id and removed_at is null) or
 exists(select from public.remedial_memberships m cross join (values('initial'),('final')) p(phase)
 where m.class_id=new.id and m.removed_at is null and not exists(
 select from academic.checkpoint(new.id,m.student_id,p.phase) a where a.released is not null and a.maximum>0)))
 then raise exception 'required_assessment_results'; end if;
 return new;
end $$;
create trigger require_remedial_evaluation before update of status,teacher_id on public.remedial_classes
for each row execute function academic.require_pair();


create or replace function public.remedial_evaluations(p_view text,p_student uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.title,q.name),'[]'::jsonb) from (
 select c.id,c.name title,c.status class_state,(select reviewed_at from academic.operational_closures where class_id=c.id) operational_end,m.student_id student,p.display_name name,
 case when p_view<>'family' then (select jsonb_agg(jsonb_build_object('version',v.id,'phase',x.phase,'state',v.state,'title',v.instructions,'rubric',(select rubric from academic.pair_plans where class_id=c.id))
 order by x.phase desc) from academic.exams x join academic.versions v on v.exam=x.id where x.remedial=c.id) end versions,
 to_jsonb(i) initial,to_jsonb(f) final,
 case when i.maximum=f.maximum and i.maximum>0 and exists(select from academic.pair_plans plan where plan.class_id=c.id and plan.before_id=i.template and plan.after_id=f.template) and f.submitted>i.submitted
 and i.released is not null and f.released is not null then round((f.score-i.score)*100/i.maximum,2) end difference
 from public.remedial_classes c
 left join public.remedial_memberships m on m.class_id=c.id and m.removed_at is null
 left join public.profiles p on p.user_id=m.student_id
 left join lateral academic.checkpoint(c.id,m.student_id,'initial') i on true
 left join lateral academic.checkpoint(c.id,m.student_id,'final') f on true
 where c.status<>'cancelled' and case p_view
 when 'teacher' then auth.uid()=c.teacher_id and liveschool_internal.qualified(auth.uid(),c.grade_id,c.subject_id)
 when 'admin' then liveschool_internal.messaging_active(auth.uid(),array['admin']) and liveschool_internal.remedial_allowed('edit')
 when 'family' then p_student=m.student_id and liveschool_internal.family_scope(auth.uid(),p_student)
 else false end) q;
$$;

revoke all on function academic.require_pair() from public,anon,authenticated,service_role;

revoke all on function public.prepare_remedial_pair(p_class uuid, p_template uuid, p_final uuid, p_rubric text, p_duration integer, p_pass numeric, p_until timestamp with time zone, p_before timestamp with time zone) from public,anon,service_role;
grant execute on function public.prepare_remedial_pair(p_class uuid, p_template uuid, p_final uuid, p_rubric text, p_duration integer, p_pass numeric, p_until timestamp with time zone, p_before timestamp with time zone) to authenticated;
revoke all on function public.remedial_evaluations(p_view text, p_student uuid) from public,anon,service_role;
grant execute on function public.remedial_evaluations(p_view text, p_student uuid) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('prepare_remedial_pair','public.prepare_remedial_pair(p_class uuid, p_template uuid, p_final uuid, p_rubric text, p_duration integer, p_pass numeric, p_until timestamp with time zone, p_before timestamp with time zone) -> boolean','authenticated'),
('remedial_evaluations','public.remedial_evaluations(p_view text, p_student uuid) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if (select md5(jsonb_agg(to_jsonb(v)-'grading_policy' order by v.id)::text) from academic.versions v) is distinct from '161e66cd982f9b07b86e3e95f3964256' or (select count(*) from academic.releases)<>1 or (select count(*) from academic.attempts)<>1 then raise exception 'Academic data mismatch';end if;if (select md5(jsonb_agg(to_jsonb(e)-'remedial'-'phase'-'template' order by e.id)::text) from academic.exams e) is distinct from 'cae3c3a5b09ec35f0381249435ed907e' or exists(select from public.remedial_memberships) or exists(select from public.remedial_classes) then raise exception 'Exam or membership state changed';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('prepare_remedial_pair','remedial_evaluations')) as rolled_back;
