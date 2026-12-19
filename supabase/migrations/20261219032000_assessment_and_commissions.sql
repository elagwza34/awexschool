begin;
set local lock_timeout='4s';
create table academic.pair_plans(class_id uuid primary key references public.remedial_classes,
 before_id uuid not null references academic.bank, after_id uuid not null references academic.bank,
 rubric text not null, author uuid not null references public.profiles(user_id), created timestamptz not null,
 check(before_id<>after_id));
alter table academic.pair_plans enable row level security;
revoke all on academic.pair_plans from public,anon,authenticated;
revoke execute on function public.prepare_remedial_pair(uuid,uuid,int,numeric,timestamptz) from authenticated,public,anon;
create function public.prepare_remedial_pair(p_class uuid,p_template uuid,p_final uuid,p_rubric text,p_duration int,p_pass numeric,p_until timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.remedial_classes; b academic.bank; f academic.bank; phase_name text; k uuid; v uuid; item record;
begin
 select * into c from public.remedial_classes where id=p_class and teacher_id=auth.uid() and status in ('draft','scheduled','active') for update;
 if not found or not liveschool_internal.qualified(auth.uid(),c.grade_id,c.subject_id) or p_duration is null or p_duration not between 1 and 1440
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
 values(k,1,left((case when phase_name='initial' then 'تقييم قبلي · ' else 'تقييم بعدي · ' end)||c.name,160),b.title,p_duration*60,1,p_pass,clock_timestamp(),p_until)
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
revoke all on function public.prepare_remedial_pair(uuid,uuid,uuid,text,int,numeric,timestamptz) from public,anon;
grant execute on function public.prepare_remedial_pair(uuid,uuid,uuid,text,int,numeric,timestamptz) to authenticated;
create or replace function public.remedial_evaluations(p_view text,p_student uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.title,q.name),'[]'::jsonb) from (
 select c.id,c.name title,m.student_id student,p.display_name name,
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

alter table finance.production_reviews add work_reference text, add completion_evidence text;
drop index finance.production_once;
create unique index production_work_once on finance.production_reviews(edition,lower(trim(work_reference))) where approved is not false;
revoke execute on function public.request_production(uuid,text) from public,anon,authenticated;
create function public.request_production(p_edition uuid,p_work text,p_reference text,p_evidence text) returns boolean language plpgsql security definer set search_path='' as $$
declare item public.course_editions; k uuid;
begin
 select * into item from public.course_editions where id=p_edition and state='published' for share;
 if not found or coalesce(length(trim(p_reference)),0) not between 2 and 100 or coalesce(length(trim(p_evidence)),0) not between 3 and 1000 or coalesce(length(trim(p_work)),0) not between 3 and 1000 or
 not ((item.author_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
 or (liveschool_internal.messaging_active(auth.uid(),array['admin']) and finance.allowed(auth.uid(),item.course_id,'compensation'))) then return false; end if;
 insert into finance.production_reviews(edition,teacher,actor,description,work_reference,completion_evidence)
 values(item.id,item.author_id,auth.uid(),trim(p_work),trim(p_reference),trim(p_evidence)) on conflict do nothing returning id into k;
 if k is null then return false; end if;
 perform finance.log('production_request',k,null,to_jsonb(item.id),'Content review');
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
 and user_id not in (auth.uid(),item.author_id) and finance.allowed(user_id,item.course_id,'compensation') on conflict do nothing;
 return true;
end $$;
revoke all on function public.request_production(uuid,text,text,text) from public,anon;
grant execute on function public.request_production(uuid,text,text,text) to authenticated;
commit;
