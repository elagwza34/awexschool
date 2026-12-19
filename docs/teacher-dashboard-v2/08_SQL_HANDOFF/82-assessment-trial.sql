begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('grading_options','published_exam_scores')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
create function liveschool_internal.family_scope(p_user uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select liveschool_internal.messaging_active(p_student,array['student']) and (p_student=p_user or (
 liveschool_internal.messaging_active(p_user,array['parent']) and exists(select from public.guardian_links
 where guardian_id=p_user and student_id=p_student)))
$$;

revoke all on function liveschool_internal.family_scope(uuid,uuid) from public,anon,authenticated,service_role;
set local lock_timeout='4s';
create table academic.pair_plans(class_id uuid primary key references public.remedial_classes,
 before_id uuid not null references academic.bank, after_id uuid not null references academic.bank,
 rubric text not null, author uuid not null references public.profiles(user_id), created timestamptz not null,
 check(before_id<>after_id));
alter table academic.pair_plans enable row level security;
revoke all on academic.pair_plans from public,anon,authenticated;
create or replace function academic.eligible(p_exam uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.messaging_active(p_student,array['student']) and (exists(
    select from academic.exams a join public.remedial_classes r on r.id=a.remedial
    where a.id=p_exam and r.status in ('scheduled','active') and finance.remedial_entitled(p_student,r.id)
    and (a.phase='initial' or (r.status='active' and exists(
     select from academic.checkpoint(r.id,p_student,'initial') i join public.class_sessions s
      on s.remedial_class_id=r.id and s.status='completed' and s.starts_at>=i.submitted
      where i.released is not null and s.ends_at<=clock_timestamp())
     and not exists(select from public.class_sessions s where s.remedial_class_id=r.id and s.status='scheduled'))))
    or exists (
    select 1 from academic.exams x join public.courses c on c.id=x.course

    where x.id=p_exam and c.status='published' and (x.group_id is not null or exists(select from public.course_enrollments e where e.course_id=c.id and e.student_id=p_student and e.status='active'))
      and finance.access_allowed(p_student,x.course,x.group_id)
      and (x.group_id is null or exists (
        select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
        where g.id=x.group_id and g.course_id=x.course and g.active and m.student_id=p_student
      ))
  ));
$$;
create or replace function academic.exam_responsible(p_exam uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from academic.exams e where e.id=p_exam and (
   (e.remedial is not null and exists(select from public.remedial_classes c where c.id=e.remedial and
     ((liveschool_internal.messaging_active(auth.uid(),array['admin']) and liveschool_internal.remedial_allowed('edit') and auth.uid()<>e.created_by)
       or (c.teacher_id=auth.uid() and e.created_by=auth.uid() and liveschool_internal.qualified(auth.uid(),c.grade_id,c.subject_id)))
     and (p_student is null or exists(select from public.remedial_memberships where class_id=c.id and student_id=p_student and removed_at is null))))
   or 
   (liveschool_internal.messaging_active(auth.uid(),array['admin']) and exists (
     select from academic.scopes sc where sc.actor=auth.uid() and sc.course=e.course and sc.permission='admin'))
   or (e.created_by=auth.uid() and academic.manage(e.course,e.group_id,auth.uid())
     and (p_student is null or academic.eligible(e.id,p_student)))
 ));
$$;
create or replace function public.exam_transition(p_version uuid,p_state text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams; v academic.versions; prior academic.versions; event_name text;
begin
  select e.* into x from academic.exams e join academic.versions w on w.exam=e.id where w.id=p_version for update of e;
  if not found or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or (x.remedial is null and not exists(
    select from academic.scopes sc where sc.actor=auth.uid() and sc.course=x.course and sc.permission='admin'))
    or not academic.exam_responsible(x.id,null) then raise exception 'exam_denied' using errcode='42501'; end if;
  if x.remedial is not null and p_state<>'published' then raise insufficient_privilege; end if;
  select * into v from academic.versions where id=p_version;
  if exists(select 1 from academic.answer_reviews where exam=x.id) then raise exception 'exam_answer_review_frozen' using errcode='22023'; end if;
  if p_state='published' and v.state='draft' and v.closes_at>clock_timestamp() then
    perform pg_advisory_xact_lock(hashtextextended('academic.answer_reviews',0));
    if exists(select 1 from academic.questions q join academic.questions disclosed
        on q.kind=disclosed.kind and q.prompt=disclosed.prompt and q.options=disclosed.options and q.answer_key @> disclosed.answer_key and disclosed.answer_key @> q.answer_key
      join academic.versions pv on pv.id=disclosed.version join academic.answer_reviews reviewed on reviewed.exam=pv.exam
      where q.version=v.id)
    then raise exception 'exam_question_already_disclosed' using errcode='22023'; end if;
    if not exists(select 1 from academic.questions where version=v.id) or exists(
      select 1 from academic.questions q where q.version=v.id and (
        (q.kind in ('single','boolean','multiple') and (
          jsonb_array_length(q.options)<2 or (q.kind='boolean' and jsonb_array_length(q.options)<>2)
          or exists(select 1 from jsonb_array_elements(q.options) o where jsonb_typeof(o)<>'string')
          or case when jsonb_typeof(q.answer_key)='array' then
            jsonb_array_length(q.answer_key)=0 or (q.kind<>'multiple' and jsonb_array_length(q.answer_key)<>1)
            or (select count(distinct k) from jsonb_array_elements(q.answer_key) k)<>jsonb_array_length(q.answer_key)
            or exists(select 1 from jsonb_array_elements(q.answer_key) k where not exists(
              select 1 from generate_series(0,jsonb_array_length(q.options)-1) i where to_jsonb(i)=k
            ))
          else true end
        ))
        or (q.kind='short' and q.scoring='exact' and (jsonb_typeof(q.answer_key)<>'string' or length(trim(q.answer_key#>>'{}'))=0))
      )
    ) then raise exception 'exam_invalid_key' using errcode='22023'; end if;
    select * into prior from academic.versions where exam=x.id and state='published';
    event_name:=case when prior.id is not null and (prior.opens_at,prior.closes_at) is distinct from (v.opens_at,v.closes_at)
        then 'exam_rescheduled' else 'exam_published' end;
    update academic.versions set state='closed' where exam=x.id and state='published';
    update academic.versions set state='published' where id=v.id;
    perform liveschool_internal.notify_event(m.student_id,event_name,v.id::text,x.id) from public.remedial_memberships m
      where m.class_id=x.remedial and m.removed_at is null and academic.eligible(x.id,m.student_id);
    perform liveschool_internal.notify_event(e.student_id,event_name,v.id::text,x.id)
      from public.course_enrollments e where e.course_id=x.course and academic.eligible(x.id,e.student_id);
  elsif (p_state='closed' and v.state='published') or (p_state='archived' and v.state='closed') then
    update academic.versions set state=p_state where id=v.id;
  else raise exception 'exam_invalid_transition' using errcode='22023';
  end if;
end;
$$;
create or replace function public.exam_release(p_attempt uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare a academic.attempts; x academic.exams; previous academic.releases; latest jsonb;
        score numeric; maximum numeric; threshold numeric; next_revision integer;
begin
  select * into a from academic.attempts where id=p_attempt for update;
  select * into x from academic.exams where id=a.exam;
  if a.submitted_at is null or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or (x.remedial is null and not exists(
    select from academic.scopes sc where sc.actor=auth.uid() and sc.course=x.course and sc.permission='admin'))
    or not academic.exam_responsible(x.id,a.student) then raise exception 'exam_denied' using errcode='42501'; end if;
  select v.pass_percent into threshold from academic.versions v where v.id=a.version;
  select sum(h.points),sum(q.points),jsonb_agg(jsonb_build_object('ordinal',q.ordinal,'points',h.points,
    'maximum',q.points,'feedback',h.feedback,'grade_revision',h.revision) order by q.ordinal)
  into score,maximum,latest from academic.questions q
  left join lateral (select * from academic.grade_history g where g.attempt=a.id and g.ordinal=q.ordinal order by revision desc limit 1) h on true
  where q.version=a.version
  having count(*)=count(h.points) and count(*)>0;
  if not found then raise exception 'exam_grading_incomplete' using errcode='22023'; end if;
  select * into previous from academic.releases where attempt=a.id order by revision desc limit 1;
  if found and previous.details=latest then return previous.revision; end if;
  next_revision:=coalesce(previous.revision,0)+1;
  insert into academic.releases(attempt,revision,actor,score,maximum,passed,details)
    values(a.id,next_revision,auth.uid(),score,maximum,score*100>=threshold*maximum,latest);
  perform liveschool_internal.notify_learner(a.student,case when next_revision=1 then 'exam_result' else 'exam_corrected' end,
    a.id::text||':'||next_revision::text,a.exam);
  return next_revision;
end;
$$;

create or replace function public.exam_release_answers(p_exam uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams;
begin
  select * into x from academic.exams where id=p_exam for update;
  if not found or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or not exists(
    select from academic.scopes sc where sc.actor=auth.uid() and sc.course=x.course and sc.permission='admin')
    or not academic.exam_responsible(x.id,null) then raise exception 'exam_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('academic.answer_reviews',0));
  if nullif(trim(p_reason),'') is null
    or exists(select 1 from academic.questions q join academic.versions base on base.id=q.version
      join academic.questions shared on shared.kind=q.kind and shared.prompt=q.prompt and shared.options=q.options and shared.answer_key @> q.answer_key and q.answer_key @> shared.answer_key
      join academic.versions other on other.id=shared.version
      where base.exam=x.id and other.exam<>x.id and (
        (other.state='published' and other.closes_at>clock_timestamp())
        or exists(select 1 from academic.attempts active where active.version=other.id and active.submitted_at is null)))
    or exists(select 1 from academic.attempts where exam=x.id and submitted_at is null)
    or exists(select 1 from academic.versions where exam=x.id and state<>'archived')
    or not exists(select 1 from academic.releases r join academic.attempts a on a.id=r.attempt where a.exam=x.id)
  then raise exception 'exam_answer_review_unavailable' using errcode='22023'; end if;
  insert into academic.answer_reviews(exam,actor) values(x.id,auth.uid()) on conflict do nothing;
  if found then
    insert into academic.audit(actor,action,subject,current_value,reason)
      values(auth.uid(),'answer_review_release',x.id,'true',trim(p_reason));
  end if;
end;
$$;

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


revoke all on sequence academic.grading_options_id_seq from public,anon,authenticated,service_role;
revoke all on function academic.require_closed_window() from public,anon,authenticated,service_role;
revoke all on academic.pair_plans,academic.grading_options from public,anon,authenticated,service_role;
revoke all on function public.grading_options(p_allowed text[]) from public,anon,service_role;
grant execute on function public.grading_options(p_allowed text[]) to authenticated;
revoke all on function public.published_exam_scores(p_student uuid) from public,anon,service_role;
grant execute on function public.published_exam_scores(p_student uuid) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('grading_options','public.grading_options(p_allowed text[]) -> text[]','authenticated'),
('published_exam_scores','public.published_exam_scores(p_student uuid) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['academic.pair_plans'::regclass,'academic.grading_options'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select md5(jsonb_agg(to_jsonb(v)-'grading_policy' order by v.id)::text) from academic.versions v) is distinct from '161e66cd982f9b07b86e3e95f3964256' or (select count(*) from academic.releases)<>1 or (select count(*) from academic.attempts)<>1 then raise exception 'Academic data mismatch';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('grading_options','published_exam_scores')) as rolled_back;
