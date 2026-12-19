begin;
set local lock_timeout='4s';
-- Approve all items of the same booking in one transaction. The existing checks still run per line.
create function finance.approve_line(p_order uuid,p_day integer default null,p_time time default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare o finance.orders; base public.learning_groups; c public.courses; target uuid; day_no int; slot time; n int; actor uuid:=auth.uid();
begin
 if not coalesce(liveschool_internal.has_active_role(actor,array['admin']),false) then raise insufficient_privilege; end if;
 select * into o from finance.orders where id=p_order for update;
 if not found or o.group_id is null or not (o.terms ? 'allocation') or o.cancelled_at is not null then return null; end if;
 select group_id into target from finance.group_allocations where order_id=o.id;
 if found then return target; end if;
 if not coalesce(liveschool_internal.messaging_active(o.student,array['student']),false)
 or not exists(select from finance.managed_courses where course=o.course)
 or (o.payable_minor>0 and not exists(select from finance.claims where order_id=o.id and state='confirmed' and confirmed_at is not null))
 or exists(select from finance.postings where order_id=o.id and kind='refund') then return null; end if;
 perform 1 from public.course_enrollments where student_id=o.student and course_id=o.course and status='active' for share;
 if not found then return null; end if;
 select * into c from public.courses where id=o.course and status='published' for share;
 if not found then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended('allocate:'||(o.terms->'allocation'->>'teacher'),0));
 select * into base from public.learning_groups where id=o.group_id and active and course_id=o.course for update;
 if not found or finance.group_snapshot(base.id) is distinct from o.terms->'allocation'
 or not coalesce(liveschool_internal.messaging_active(base.teacher_id,array['teacher']),false)
 or not liveschool_internal.qualified(base.teacher_id,c.grade_id,c.subject_id) then return null; end if;
 -- An existing member stays in their actual service on renewal.
 select g.id into target from public.learning_groups g join public.group_members m on m.group_id=g.id
 where m.student_id=o.student and g.course_id=c.id and g.teacher_id=base.teacher_id and g.active
 and (g.id=base.id or exists(select from finance.group_allocations a join finance.orders prior on prior.id=a.order_id
 where a.group_id=g.id and prior.student=o.student and prior.group_id=base.id))
 order by (g.id=base.id) desc,g.id limit 1 for update of g;
 if target is null then
   if liveschool_internal.learning_group_seats_used(base.id)<base.capacity
    or exists(select from public.group_join_requests where group_id=base.id and student_id=o.student
      and (status='paid' or (status='reserved' and expires_at>statement_timestamp()))) then target:=base.id;
   else
     day_no:=coalesce(p_day,base.weekday); slot:=coalesce(p_time,base.starts_at_local);
     if day_no not between 1 and 7 or (p_day is null)<>(p_time is null) then return null; end if;
     select g.id into target from public.learning_groups g where g.active and g.course_id=c.id and g.teacher_id=base.teacher_id
       and g.weekday=day_no and g.starts_at_local=slot and g.timezone=base.timezone and g.fee_minor=base.fee_minor
       and g.id<>base.id and liveschool_internal.learning_group_seats_used(g.id)<g.capacity
       order by g.id limit 1 for update;
     if target is null then
       if exists(select from public.learning_groups where teacher_id=base.teacher_id and active and weekday=day_no and starts_at_local=slot)
         then raise exception 'alternate_slot_required' using errcode='22023'; end if;
       select capacity into n from finance.group_defaults;
       insert into public.learning_groups(id,course_id,teacher_id,name,capacity,fee_minor,weekday,starts_at_local,timezone,active)
       values(gen_random_uuid(),o.course,base.teacher_id,left(base.name,135)||' · '||left(o.id::text,8),n,base.fee_minor,day_no,slot,base.timezone,true)
       returning id into target;
     end if;
   end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(o.student::text||':'||target::text,0));
 if o.renewal_of is null and exists(
   select from finance.orders prior left join finance.entitlements e on e.order_id=prior.id
   where prior.student=o.student and prior.id<>o.id and (prior.group_id=target or e.group_id=target)
   and ((e.order_id is null and prior.cancelled_at is null) or (e.revoked_at is null and e.grace_ends_at>now()))
 ) then raise exception 'existing_group_subscription' using errcode='22023'; end if;
 insert into finance.group_allocations(order_id,group_id,approved_by,accepted_minor) values(o.id,target,actor,o.payable_minor);
 insert into public.group_members(group_id,student_id,enrolled_at) values(target,o.student,clock_timestamp()) on conflict(group_id,student_id) do nothing;
 update public.group_join_requests set status='approved',reviewed_by=actor,reviewed_at=clock_timestamp()
 where group_id=target and student_id=o.student and (status='paid' or (status='reserved' and expires_at>statement_timestamp()));
 perform finance.activate(o.id);
 if not exists(select from finance.entitlements where order_id=o.id and group_id=target and student=o.student)
 then raise exception 'activation failed'; end if;
 insert into public.chat_threads(kind,group_id) values('group',target) on conflict(group_id) do nothing;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select recipient,'group_allocated',o.id::text,target from unnest(array[o.student,base.teacher_id]) recipient on conflict do nothing;
 return target;
end $$;
revoke all on function finance.approve_line(uuid,int,time) from public,anon,authenticated;
create or replace function public.approve_group_order(p_order uuid,p_day integer default null,p_time time default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare basket uuid; row_item record; target uuid; selected uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege; end if;
 select booking into basket from finance.booking_items where order_id=p_order;
 if basket is null then return finance.approve_line(p_order,p_day,p_time); end if;
 perform 1 from finance.bookings where id=basket for update;
 for row_item in select b.order_id from finance.booking_items b join finance.orders o on o.id=b.order_id
 where b.booking=basket order by o.terms->'allocation'->>'teacher',b.order_id loop
 target:=finance.approve_line(row_item.order_id,case when row_item.order_id=p_order then p_day end,case when row_item.order_id=p_order then p_time end);
 if target is null then raise exception 'booking_incomplete'; end if;
 if row_item.order_id=p_order then selected:=target; end if;
 end loop;
 return selected;
end $$;

alter table academic.versions add grading_policy text not null default 'highest' check(grading_policy in ('highest','last','average'));
create table academic.grading_options(
 id bigint generated always as identity primary key, actor uuid not null references public.profiles(user_id),
 allowed text[] not null check(allowed @> array['highest'] and allowed <@ array['highest','last','average']),
 changed timestamptz not null default clock_timestamp());
alter table academic.grading_options enable row level security;
revoke all on academic.grading_options from public,anon,authenticated;
create function public.grading_options(p_allowed text[] default null) returns text[]
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin','teacher']),false) then raise insufficient_privilege; end if;
 if p_allowed is not null then
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege; end if;
 insert into academic.grading_options(actor,allowed) values(auth.uid(),p_allowed);
 end if;
 return coalesce((select allowed from academic.grading_options order by id desc limit 1),array['highest']);
end $$;
revoke all on function public.grading_options(text[]) from anon,public;
grant execute on function public.grading_options(text[]) to authenticated;
create or replace function public.exam_save_draft(p_exam uuid,p_course uuid,p_group uuid,p_settings jsonb,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare x academic.exams; v uuid; item record;
begin
  if not academic.manage(p_course,p_group,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 1 and 200 or octet_length(p_questions::text)>600000 then
    raise exception 'exam_invalid_questions' using errcode='22023';
  end if;
  if p_exam is null then
    insert into academic.exams(course,group_id,created_by) values(p_course,p_group,auth.uid()) returning * into x;
  else
    select * into x from academic.exams where id=p_exam for update;
    if not found or not academic.exam_responsible(x.id,null) or x.remedial is not null or x.course is distinct from p_course or x.group_id is distinct from p_group then raise exception 'exam_denied' using errcode='42501'; end if;
  end if;
  if exists(select 1 from academic.answer_reviews where exam=x.id) then raise exception 'exam_answer_review_frozen' using errcode='22023'; end if;
  select id into v from academic.versions where exam=x.id and state='draft' order by revision desc limit 1 for update;
  if found then
    update academic.versions set title=p_settings->>'title',instructions=coalesce(p_settings->>'instructions',''),
      opens_at=(p_settings->>'opens_at')::timestamptz,closes_at=(p_settings->>'closes_at')::timestamptz,
      duration_seconds=(p_settings->>'duration_seconds')::integer,
      attempt_limit=coalesce((p_settings->>'attempt_limit')::integer,1),pass_percent=(p_settings->>'pass_percent')::numeric
      where id=v;
    delete from academic.questions where version=v;
  else
    insert into academic.versions(exam,revision,title,instructions,opens_at,closes_at,duration_seconds,attempt_limit,pass_percent)
    select x.id,coalesce(max(revision),0)+1,p_settings->>'title',coalesce(p_settings->>'instructions',''),
      (p_settings->>'opens_at')::timestamptz,(p_settings->>'closes_at')::timestamptz,
      (p_settings->>'duration_seconds')::integer,coalesce((p_settings->>'attempt_limit')::integer,1),(p_settings->>'pass_percent')::numeric
      from academic.versions where exam=x.id returning id into v;
  end if;
  for item in select value as q,ordinality as n from jsonb_array_elements(p_questions) with ordinality loop
    insert into academic.questions(version,ordinal,kind,prompt,options,answer_key,scoring,points)
    values(v,item.n,item.q->>'kind',item.q->>'prompt',coalesce(item.q->'options','[]'),
      nullif(item.q->'answer_key','null'),coalesce(item.q->>'scoring',case when item.q->>'kind' in ('essay','short') then 'manual' else 'exact' end),
      (item.q->>'points')::numeric);
  end loop;
  insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
  select sc.actor,'exam_review_requested',v::text,v from academic.scopes sc
  where sc.course=p_course and sc.permission='admin' and sc.actor<>auth.uid()
  and liveschool_internal.messaging_active(sc.actor,array['admin']) on conflict do nothing;
  if not (coalesce(p_settings->>'grading_policy','highest')=any(public.grading_options())) then raise exception 'policy_disabled'; end if;
  update academic.versions set grading_policy=coalesce(p_settings->>'grading_policy','highest') where id=v and state='draft';
  return v;
end;
$$;

-- Old APIs keep returning individual attempt scores. A mean is never mislabeled as a single attempt.
create or replace function public.exam_results()
returns table(attempt uuid,exam uuid,title text,student_name text,score numeric,maximum numeric,passed boolean,published_at timestamptz,details jsonb,effective boolean)
language sql stable security definer set search_path='' as $$
 select a.id,a.exam,v.title,p.display_name,r.score,r.maximum,r.passed,r.at,
   case when v.closes_at<=statement_timestamp() and not exists(
     select 1 from academic.versions active_version where active_version.exam=a.exam
       and active_version.state='published' and active_version.closes_at>statement_timestamp()
   ) and not exists(
     select 1 from academic.attempts open_attempt where open_attempt.exam=a.exam
       and open_attempt.submitted_at is null and open_attempt.deadline>statement_timestamp()
   ) then coalesce((select jsonb_agg(
        case when approved.exam is not null and q.answer_key is not null then d||jsonb_build_object(
          'answer',case when q.kind='short' then q.answer_key#>>'{}' else (
            select string_agg(q.options->>((item#>>'{}')::integer),' / ') from jsonb_array_elements(q.answer_key) item
          ) end)
        else d end order by q.ordinal)
      from jsonb_array_elements(r.details) d join academic.questions q on q.version=a.version
        and q.ordinal=(d->>'ordinal')::integer left join academic.answer_reviews approved on approved.exam=a.exam),
      r.details) else (
     select jsonb_agg(d-'feedback' order by (d->>'ordinal')::integer) from jsonb_array_elements(r.details) d
   ) end,
   v.grading_policy<>'average' and row_number() over(partition by a.version,a.student order by case when v.grading_policy='highest' then r.score/r.maximum end desc,a.started_at desc,a.id)=1
 from academic.attempts a join academic.versions v on v.id=a.version join public.profiles p on p.user_id=a.student
 join lateral (select * from academic.releases fresh where fresh.attempt=a.id order by revision desc limit 1) r on true
 where (a.student=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['student']))
 or (liveschool_internal.messaging_active(auth.uid(),array['parent']) and liveschool_internal.messaging_active(a.student,array['student'])
   and exists(select 1 from public.guardian_links where guardian_id=auth.uid() and student_id=a.student))
 order by r.at desc,a.id;
$$;
create function public.published_exam_scores(p_student uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(summary)),'[]') from (
 select v.id,v.title,r.student_name,v.grading_policy,count(*) attempts,
 case v.grading_policy when 'highest' then max(r.score) when 'average' then avg(r.score)
 else (array_agg(r.score order by a.started_at desc,a.id))[1] end score,max(r.maximum) maximum
 from public.exam_results() r join academic.attempts a on a.id=r.attempt join academic.versions v on v.id=a.version
 where (p_student is null or a.student=p_student) and liveschool_internal.family_scope(auth.uid(),a.student)
 group by v.id,v.title,v.grading_policy,a.student,r.student_name having count(*)>1 and min(r.maximum)=max(r.maximum)
 ) summary
$$;
revoke all on function public.published_exam_scores(uuid) from public,anon;
grant execute on function public.published_exam_scores(uuid) to authenticated;

create function academic.require_closed_window() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from academic.attempts a join academic.versions v on v.id=a.version
 where a.id=new.attempt and v.state='published' and v.closes_at>clock_timestamp()) then raise exception 'exam_window_open'; end if;
 return new;
end $$;
create trigger release_after_close before insert on academic.releases for each row execute function academic.require_closed_window();
revoke execute on function public.prepare_remedial_pair(uuid,uuid,uuid,text,int,numeric,timestamptz) from authenticated;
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
commit;
