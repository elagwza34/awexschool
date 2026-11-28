create schema academic;
revoke all on schema academic from public,anon,authenticated;

create table academic.scopes (
  actor uuid references public.profiles(user_id),
  course uuid references public.courses(id),
  permission text check (permission in ('admin','manager')),
  primary key(actor,course,permission)
);
create table academic.audit (
  id bigint generated always as identity primary key,
  actor uuid not null, action text not null, subject uuid not null,
  previous jsonb, current_value jsonb, reason text not null,
  at timestamptz not null default clock_timestamp()
);
create table academic.exams (
  id uuid primary key default gen_random_uuid(),
  course uuid not null references public.courses(id),
  group_id uuid references public.learning_groups(id)
);
create table academic.versions (
  id uuid primary key default gen_random_uuid(),
  exam uuid not null references academic.exams(id),
  revision integer not null check (revision>0),
  title text not null check (length(trim(title)) between 1 and 160),
  instructions text not null,
  duration_seconds integer not null check (duration_seconds>0),
  attempt_limit integer not null default 1 check (attempt_limit>0),
  pass_percent numeric(5,2) not null check (pass_percent between 0 and 100),
  opens_at timestamptz not null,
  closes_at timestamptz not null check (closes_at>opens_at),
  state text not null default 'draft' check (state in ('draft','published','closed','archived')),
  unique(exam,revision)
);
create unique index exam_current_published on academic.versions(exam) where state='published';
create table academic.questions (
  version uuid references academic.versions(id),
  ordinal integer check (ordinal>0),
  kind text not null check (kind in ('single','boolean','multiple','short','essay')),
  prompt text not null check (length(trim(prompt))>0),
  options jsonb not null default '[]',
  answer_key jsonb,
  scoring text not null check (scoring in ('exact','partial','manual')),
  points numeric(10,2) not null check (points between 0.01 and 99999999.99),
  primary key(version,ordinal),
  check (jsonb_typeof(options)='array'),
  check ((kind in ('single','boolean') and scoring='exact')
    or (kind='multiple' and scoring in ('exact','partial'))
    or (kind='short' and scoring in ('exact','manual'))
    or (kind='essay' and scoring='manual')),
  check ((scoring='manual' and answer_key is null) or (scoring<>'manual' and answer_key is not null))
);
create table academic.attempts (
  id uuid primary key default gen_random_uuid(),
  exam uuid not null references academic.exams(id),
  version uuid not null references academic.versions(id),
  student uuid not null references public.profiles(user_id),
  started_at timestamptz not null,
  deadline timestamptz not null check (deadline>started_at),
  submitted_at timestamptz,
  unique(id,version)
);
create unique index exam_one_open_attempt on academic.attempts(exam,student) where submitted_at is null;
create index exam_due_attempts on academic.attempts(deadline) where submitted_at is null;
create table academic.answers (
  attempt uuid not null,
  version uuid not null,
  ordinal integer not null,
  sequence integer not null check (sequence>0),
  response jsonb not null,
  primary key(attempt,ordinal),
  foreign key(attempt,version) references academic.attempts(id,version),
  foreign key(version,ordinal) references academic.questions(version,ordinal)
);
create table academic.accommodations (
  exam uuid references academic.exams(id),
  student uuid references public.profiles(user_id),
  extra_attempts integer not null default 0 check (extra_attempts>=0),
  primary key(exam,student)
);
create table academic.grade_history (
  attempt uuid not null,
  version uuid not null,
  ordinal integer not null,
  revision integer not null check (revision>0),
  points numeric(10,2) not null check (points>=0),
  feedback text,
  actor uuid,
  reason text,
  at timestamptz not null default clock_timestamp(),
  primary key(attempt,ordinal,revision),
  foreign key(attempt,version) references academic.attempts(id,version),
  foreign key(version,ordinal) references academic.questions(version,ordinal)
);
create table academic.releases (
  attempt uuid references academic.attempts(id),
  revision integer check (revision>0),
  actor uuid not null,
  score numeric not null,
  maximum numeric not null check (maximum>0 and score between 0 and maximum),
  passed boolean not null,
  details jsonb not null,
  at timestamptz not null default clock_timestamp(),
  primary key(attempt,revision)
);

do $policy$
declare table_name text;
begin
  for table_name in select tablename from pg_tables where schemaname='academic' loop
    execute format('alter table academic.%I enable row level security',table_name);
  end loop;
end
$policy$;
revoke all on all tables in schema academic from public,anon,authenticated;

create function academic.eligible(p_exam uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.messaging_active(p_student,array['student']) and exists (
    select 1 from academic.exams x join public.courses c on c.id=x.course
    join public.course_enrollments e on e.course_id=c.id
    where x.id=p_exam and c.status='published' and e.student_id=p_student and e.status='active'
      and (x.group_id is null or exists (
        select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
        where g.id=x.group_id and g.course_id=x.course and g.active and m.student_id=p_student
      ))
  );
$$;

create function academic.manage(p_course uuid,p_group uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.courses c where c.id=p_course
    and (p_group is null or exists(select 1 from public.learning_groups g where g.id=p_group and g.course_id=c.id))
    and (
      (liveschool_internal.messaging_active(p_actor,array['admin']) and exists (
        select 1 from academic.scopes s where s.actor=p_actor and s.course=c.id and s.permission='admin'
      ))
      or (liveschool_internal.messaging_active(p_actor,array['teacher']) and (c.teacher_id=p_actor or exists (
        select 1 from public.learning_groups g where g.id=p_group and g.course_id=c.id and g.teacher_id=p_actor and g.active
      )))
    )
  );
$$;

create function public.exam_set_scope(p_actor uuid,p_course uuid,p_role text,p_grant boolean,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['owner'])
    or p_grant is null or nullif(trim(p_reason),'') is null
    or p_role is null or p_role not in ('admin','manager')
    or (p_grant and not liveschool_internal.messaging_active(p_actor,array[p_role])) then
    raise exception 'exam_denied' using errcode='42501';
  end if;
  if p_grant then
    insert into academic.scopes values(p_actor,p_course,p_role) on conflict do nothing;
  else
    delete from academic.scopes where actor=p_actor and course=p_course and permission=p_role;
  end if;
  get diagnostics changed=row_count;
  if changed>0 then
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
    values(auth.uid(),'scope',p_actor,jsonb_build_object('granted',not p_grant,'course',p_course,'role',p_role),
      jsonb_build_object('granted',p_grant,'course',p_course,'role',p_role),trim(p_reason));
  end if;
end;
$$;

create function academic.protect_version()
returns trigger language plpgsql set search_path='' as $$
begin
  if old.state<>'draft' then
    if tg_op='DELETE' then raise exception 'exam_version_frozen'; end if;
    if (to_jsonb(old)-'state') is distinct from (to_jsonb(new)-'state')
      or not ((old.state='published' and new.state='closed') or (old.state='closed' and new.state='archived')) then
      raise exception 'exam_version_frozen';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
create trigger exam_freeze_version before update or delete on academic.versions
for each row execute function academic.protect_version();

create function academic.protect_question()
returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op<>'INSERT' and not exists(select 1 from academic.versions where id=old.version and state='draft') then
    raise exception 'exam_version_frozen';
  end if;
  if tg_op<>'DELETE' and not exists(select 1 from academic.versions where id=new.version and state='draft') then
    raise exception 'exam_version_frozen';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
create trigger exam_freeze_questions before insert or update or delete on academic.questions
for each row execute function academic.protect_question();

create function public.exam_save_draft(p_exam uuid,p_course uuid,p_group uuid,p_settings jsonb,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare x academic.exams; v uuid; item record;
begin
  if not academic.manage(p_course,p_group,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 1 and 200 or octet_length(p_questions::text)>600000 then
    raise exception 'exam_invalid_questions' using errcode='22023';
  end if;
  if p_exam is null then
    insert into academic.exams(course,group_id) values(p_course,p_group) returning * into x;
  else
    select * into x from academic.exams where id=p_exam for update;
    if not found or x.course<>p_course or x.group_id is distinct from p_group then raise exception 'exam_denied' using errcode='42501'; end if;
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
  return v;
end;
$$;

create function public.exam_transition(p_version uuid,p_state text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams; v academic.versions; prior academic.versions; event_name text;
begin
  select e.* into x from academic.exams e join academic.versions w on w.exam=e.id where w.id=p_version for update of e;
  if not found or not academic.manage(x.course,x.group_id,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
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
    perform liveschool_internal.notify_event(e.student_id,event_name,v.id::text,x.id)
      from public.course_enrollments e where e.course_id=x.course and academic.eligible(x.id,e.student_id);
  elsif (p_state='closed' and v.state='published') or (p_state='archived' and v.state='closed') then
    update academic.versions set state=p_state where id=v.id;
  else raise exception 'exam_invalid_transition' using errcode='22023';
  end if;
end;
$$;

create function academic.finish(p_attempt uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare a academic.attempts;
begin
  select * into a from academic.attempts where id=p_attempt for update;
  if not found then return null; end if;
  if a.submitted_at is not null then return a.submitted_at; end if;
  update academic.attempts set submitted_at=least(clock_timestamp(),a.deadline) where id=a.id returning submitted_at into a.submitted_at;
  insert into academic.grade_history(attempt,version,ordinal,revision,points)
  select a.id,q.version,q.ordinal,1,case
    when r.response is null then 0
    when q.kind='short' then case when lower(trim(q.answer_key#>>'{}'))=lower(trim(r.response#>>'{}')) then q.points else 0 end
    when q.scoring='partial' then round(q.points*greatest(0,(
      select count(*) filter(where q.answer_key @> jsonb_build_array(option))-count(*) filter(where not q.answer_key @> jsonb_build_array(option))
      from jsonb_array_elements(r.response) option
    ))/jsonb_array_length(q.answer_key),2)
    when q.answer_key @> r.response and r.response @> q.answer_key then q.points
    else 0 end
  from academic.questions q left join academic.answers r on r.attempt=a.id and r.ordinal=q.ordinal
  where q.version=a.version and q.scoring<>'manual';
  perform liveschool_internal.notify_event(a.student,'exam_submitted',a.id::text,a.exam);
  if not exists(select 1 from academic.questions where version=a.version and scoring='manual') then
    perform liveschool_internal.notify_event(a.student,'exam_graded',a.id::text,a.exam);
  end if;
  return a.submitted_at;
end;
$$;

create function public.exam_begin(p_exam uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a academic.attempts; v academic.versions; t timestamptz; actor uuid:=auth.uid();
begin
  if not academic.eligible(p_exam,actor) then raise exception 'exam_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_exam::text||':'||actor::text,0));
  select * into a from academic.attempts where exam=p_exam and student=actor and submitted_at is null for update;
  t:=clock_timestamp();
  if found then
    if a.deadline>t then return a.id; end if;
    perform academic.finish(a.id);
  end if;
  select * into v from academic.versions where exam=p_exam and state='published' and opens_at<=t and t<closes_at;
  if not found then raise exception 'exam_unavailable' using errcode='22023'; end if;
  if (select count(*) from academic.attempts where exam=p_exam and student=actor)
    >=v.attempt_limit+coalesce((select extra_attempts from academic.accommodations where exam=p_exam and student=actor),0)
  then raise exception 'exam_attempt_limit' using errcode='22023'; end if;
  insert into academic.attempts(exam,version,student,started_at,deadline)
    values(p_exam,v.id,actor,t,least(v.closes_at,t+make_interval(secs=>v.duration_seconds))) returning id into a.id;
  return a.id;
end;
$$;

create function public.exam_save_answer(p_attempt uuid,p_ordinal integer,p_sequence integer,p_response jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare a academic.attempts; q academic.questions;
begin
  select * into a from academic.attempts where id=p_attempt and student=auth.uid() for update;
  if not found or not academic.eligible(a.exam,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
  if a.submitted_at is not null or clock_timestamp()>=a.deadline then return false; end if;
  select * into q from academic.questions where version=a.version and ordinal=p_ordinal;
  if not found or p_sequence is null or p_sequence<1 or p_response is null or octet_length(p_response::text)>20000 then raise exception 'exam_invalid_answer' using errcode='22023'; end if;
  if q.kind in ('single','multiple','boolean') then
    if jsonb_typeof(p_response)<>'array' then raise exception 'exam_invalid_answer' using errcode='22023'; end if;
    if (q.kind<>'multiple' and jsonb_array_length(p_response)>1)
      or (select count(distinct k) from jsonb_array_elements(p_response) k)<>jsonb_array_length(p_response)
      or exists(select 1 from jsonb_array_elements(p_response) k where not exists(
        select 1 from generate_series(0,jsonb_array_length(q.options)-1) i where to_jsonb(i)=k
      )) then raise exception 'exam_invalid_answer' using errcode='22023'; end if;
  elsif jsonb_typeof(p_response)<>'string' then raise exception 'exam_invalid_answer' using errcode='22023';
  end if;
  insert into academic.answers as saved values(a.id,a.version,p_ordinal,p_sequence,p_response)
  on conflict(attempt,ordinal) do update set sequence=excluded.sequence,response=excluded.response
    where saved.sequence<excluded.sequence;
  return found or exists(select 1 from academic.answers where attempt=a.id and ordinal=p_ordinal and sequence=p_sequence and response=p_response);
end;
$$;

create function public.exam_submit(p_attempt uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare a academic.attempts;
begin
  select * into a from academic.attempts where id=p_attempt and student=auth.uid() for update;
  if not found or not liveschool_internal.messaging_active(auth.uid(),array['student'])
    or (a.submitted_at is null and a.deadline>clock_timestamp() and not academic.eligible(a.exam,auth.uid()))
  then raise exception 'exam_denied' using errcode='42501'; end if;
  return academic.finish(a.id);
end;
$$;

create function academic.finalize_due()
returns void language plpgsql security definer set search_path='' as $$
declare item uuid;
begin
  for item in select id from academic.attempts where submitted_at is null and deadline<=clock_timestamp()
    order by deadline limit 200 for update skip locked loop
    perform academic.finish(item);
  end loop;
end;
$$;
revoke all on all functions in schema academic from public,anon,authenticated;

revoke all on function public.exam_set_scope(uuid,uuid,text,boolean,text),public.exam_save_draft(uuid,uuid,uuid,jsonb,jsonb),
 public.exam_transition(uuid,text),public.exam_begin(uuid),public.exam_save_answer(uuid,integer,integer,jsonb),public.exam_submit(uuid)
 from public,anon,authenticated;
grant execute on function public.exam_set_scope(uuid,uuid,text,boolean,text),public.exam_save_draft(uuid,uuid,uuid,jsonb,jsonb),
 public.exam_transition(uuid,text),public.exam_begin(uuid),public.exam_save_answer(uuid,integer,integer,jsonb),public.exam_submit(uuid)
 to authenticated;

create function public.exam_attempt_view(p_attempt uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',a.id,'version',a.version,'title',v.title,'instructions',v.instructions,
   'deadline',a.deadline,'server_time',statement_timestamp(),'submitted_at',a.submitted_at,
   'questions',coalesce((select jsonb_agg(jsonb_build_object('number',q.ordinal,'kind',q.kind,
     'prompt',q.prompt,'options',q.options,'points',q.points,'response',r.response,'sequence',r.sequence) order by q.ordinal)
     from academic.questions q left join academic.answers r on r.attempt=a.id and r.ordinal=q.ordinal where q.version=a.version),'[]'::jsonb))
 from academic.attempts a join academic.versions v on v.id=a.version
 where a.id=p_attempt and a.student=auth.uid() and academic.eligible(a.exam,auth.uid());
$$;

create function public.exam_available()
returns table(id uuid,title text,instructions text,opens_at timestamptz,closes_at timestamptz,duration_seconds integer,can_start boolean)
language sql stable security definer set search_path='' as $$
 select v.exam,v.title,v.instructions,v.opens_at,v.closes_at,v.duration_seconds,v.opens_at<=statement_timestamp()
 from academic.versions v where state='published' and closes_at>statement_timestamp()
 and academic.eligible(v.exam,auth.uid()) order by v.opens_at,v.exam;
$$;

create function public.exam_attempt_history()
returns table(id uuid,title text,started_at timestamptz,deadline timestamptz,submitted_at timestamptz)
language sql stable security definer set search_path='' as $$
 select a.id,v.title,a.started_at,a.deadline,a.submitted_at
 from academic.attempts a join academic.versions v on v.id=a.version
 where a.student=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['student'])
 order by a.started_at desc,a.id;
$$;

create function public.exam_staff_versions()
returns table(exam uuid,version uuid,course uuid,group_id uuid,title text,state text,revision integer)
language sql stable security definer set search_path='' as $$
 select e.id,v.id,e.course,e.group_id,v.title,v.state,v.revision
 from academic.versions v join academic.exams e on e.id=v.exam
 where academic.manage(e.course,e.group_id,auth.uid()) order by e.id,v.revision desc;
$$;

create function public.exam_staff_preview(p_version uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('settings',to_jsonb(v),'course',e.course,'group_id',e.group_id,
   'questions',(select jsonb_agg(to_jsonb(q)-'version' order by q.ordinal)
       from academic.questions q where q.version=v.id))
 from academic.versions v join academic.exams e on e.id=v.exam
 where v.id=p_version and academic.manage(e.course,e.group_id,auth.uid());
$$;

create function public.exam_grade_queue(p_version uuid)
returns table(id uuid,student uuid,student_name text,submitted_at timestamptz,released boolean)
language sql stable security definer set search_path='' as $$
 select a.id,a.student,p.display_name,a.submitted_at,exists(select 1 from academic.releases r where r.attempt=a.id)
 from academic.attempts a join academic.exams e on e.id=a.exam join public.profiles p on p.user_id=a.student
 where a.version=p_version and academic.manage(e.course,e.group_id,auth.uid())
 order by a.submitted_at,a.id;
$$;

create function public.exam_grade_view(p_attempt uuid)
returns table(ordinal integer,prompt text,response jsonb,maximum numeric,awarded numeric,feedback text)
language sql stable security definer set search_path='' as $$
 select q.ordinal,q.prompt,b.response,q.points,h.points,h.feedback
 from academic.attempts a join academic.exams e on e.id=a.exam
 join academic.questions q on q.version=a.version
 left join academic.answers b on b.attempt=a.id and b.ordinal=q.ordinal
 left join lateral (select g.points,g.feedback from academic.grade_history g where g.attempt=a.id and g.ordinal=q.ordinal
   order by g.revision desc limit 1) h on true
 where a.id=p_attempt and a.submitted_at is not null and academic.manage(e.course,e.group_id,auth.uid())
 order by q.ordinal;
$$;

create function public.exam_grade_question(p_attempt uuid,p_ordinal integer,p_points numeric,p_feedback text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare a academic.attempts; x academic.exams; q academic.questions; old_grade academic.grade_history;
begin
  select * into a from academic.attempts where id=p_attempt for update;
  select * into x from academic.exams where id=a.exam;
  if a.submitted_at is null or not academic.manage(x.course,x.group_id,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
  select * into q from academic.questions where version=a.version and ordinal=p_ordinal;
  if not found or p_points is null or p_points not between 0 and q.points or p_points<>round(p_points,2)
    or length(coalesce(p_feedback,''))>5000 then raise exception 'exam_invalid_score' using errcode='22023'; end if;
  select * into old_grade from academic.grade_history where attempt=a.id and ordinal=q.ordinal order by revision desc limit 1;
  if found and (old_grade.points,old_grade.feedback) is not distinct from (p_points,p_feedback) then return; end if;
  if (old_grade.revision is not null or q.scoring<>'manual') and nullif(trim(p_reason),'') is null then
    raise exception 'exam_correction_reason_required' using errcode='22023';
  end if;
  insert into academic.grade_history(attempt,version,ordinal,revision,points,feedback,actor,reason)
    values(a.id,a.version,q.ordinal,coalesce(old_grade.revision,0)+1,p_points,p_feedback,auth.uid(),p_reason);
  if old_grade.revision is not null then
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
    values(auth.uid(),'grade_correction',a.id,to_jsonb(old_grade),
      jsonb_build_object('ordinal',q.ordinal,'points',p_points,'feedback',p_feedback),trim(p_reason));
  end if;
  if not exists(select 1 from academic.questions w where w.version=a.version and not exists(
      select 1 from academic.grade_history h where h.attempt=a.id and h.ordinal=w.ordinal))
    then perform liveschool_internal.notify_event(a.student,'exam_graded',a.id::text,a.exam); end if;
end;
$$;

create function public.exam_release(p_attempt uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare a academic.attempts; x academic.exams; previous academic.releases; latest jsonb;
        score numeric; maximum numeric; threshold numeric; next_revision integer;
begin
  select * into a from academic.attempts where id=p_attempt for update;
  select * into x from academic.exams where id=a.exam;
  if a.submitted_at is null or not academic.manage(x.course,x.group_id,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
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

create table academic.answer_reviews (
  exam uuid primary key references academic.exams(id),
  actor uuid not null,
  released_at timestamptz not null default clock_timestamp()
);
alter table academic.answer_reviews enable row level security;
revoke all on academic.answer_reviews from public,anon,authenticated;

create function public.exam_release_answers(p_exam uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams;
begin
  select * into x from academic.exams where id=p_exam for update;
  if not found or not academic.manage(x.course,x.group_id,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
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
revoke all on function public.exam_release_answers(uuid,text) from public,anon,authenticated;
grant execute on function public.exam_release_answers(uuid,text) to authenticated;

create function public.exam_results()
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
   row_number() over(partition by a.exam,a.student order by r.score/r.maximum desc,a.started_at desc,a.id)=1
 from academic.attempts a join academic.versions v on v.id=a.version join public.profiles p on p.user_id=a.student
 join lateral (select * from academic.releases fresh where fresh.attempt=a.id order by revision desc limit 1) r on true
 where (a.student=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['student']))
 or (liveschool_internal.messaging_active(auth.uid(),array['parent']) and liveschool_internal.messaging_active(a.student,array['student'])
   and exists(select 1 from public.guardian_links where guardian_id=auth.uid() and student_id=a.student))
 order by r.at desc,a.id;
$$;

create function public.exam_accommodate(p_exam uuid,p_student uuid,p_extra integer,p_attempt uuid,p_deadline timestamptz,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams; a academic.attempts; old_extra integer; closing timestamptz;
begin
  select * into x from academic.exams where id=p_exam for update;
  if not found or not academic.manage(x.course,x.group_id,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
  if nullif(trim(p_reason),'') is null or (p_extra is null and p_deadline is null) then raise exception 'exam_reason_required' using errcode='22023'; end if;
  if not academic.eligible(p_exam,p_student) then raise exception 'exam_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_exam::text||':'||p_student::text,0));
  if p_extra is not null then
    select extra_attempts into old_extra from academic.accommodations where exam=p_exam and student=p_student;
    if p_extra<=coalesce(old_extra,0) then raise exception 'exam_invalid_extension' using errcode='22023'; end if;
    insert into academic.accommodations values(p_exam,p_student,p_extra)
      on conflict(exam,student) do update set extra_attempts=excluded.extra_attempts;
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
      values(auth.uid(),'extra_attempts',p_exam,jsonb_build_object('student',p_student,'extra',coalesce(old_extra,0)),
        jsonb_build_object('student',p_student,'extra',p_extra),trim(p_reason));
  end if;
  if p_deadline is not null then
    select * into a from academic.attempts where id=p_attempt and exam=p_exam and student=p_student for update;
    select closes_at into closing from academic.versions where id=a.version;
    if not found or a.submitted_at is not null or a.deadline<=clock_timestamp()
      or p_deadline<=a.deadline or p_deadline>closing then raise exception 'exam_invalid_extension' using errcode='22023'; end if;
    update academic.attempts set deadline=p_deadline where id=a.id;
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
      values(auth.uid(),'deadline_extension',a.id,to_jsonb(a.deadline),to_jsonb(p_deadline),trim(p_reason));
  end if;
end;
$$;

revoke all on function public.exam_attempt_view(uuid),public.exam_available(),public.exam_attempt_history(),
 public.exam_staff_versions(),public.exam_staff_preview(uuid),public.exam_grade_queue(uuid),public.exam_grade_view(uuid),
 public.exam_grade_question(uuid,integer,numeric,text,text),public.exam_release(uuid),public.exam_results(),
 public.exam_accommodate(uuid,uuid,integer,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.exam_attempt_view(uuid),public.exam_available(),public.exam_attempt_history(),
 public.exam_staff_versions(),public.exam_staff_preview(uuid),public.exam_grade_queue(uuid),public.exam_grade_view(uuid),
 public.exam_grade_question(uuid,integer,numeric,text,text),public.exam_release(uuid),public.exam_results(),
 public.exam_accommodate(uuid,uuid,integer,uuid,timestamptz,text) to authenticated;

create table academic.bank (
  id uuid primary key default gen_random_uuid(),
  author uuid not null references public.profiles(user_id),
  title text not null check(length(trim(title)) between 1 and 160),
  questions jsonb not null check(jsonb_typeof(questions)='array')
);
alter table academic.bank enable row level security;
revoke all on academic.bank from public,anon,authenticated;

create function public.exam_bank(p_title text default null,p_questions jsonb default null)
returns table(id uuid,title text,questions jsonb)
language plpgsql security definer set search_path='' as $$
begin
  if not liveschool_internal.messaging_active(auth.uid(),array['admin','teacher']) then raise exception 'exam_denied' using errcode='42501'; end if;
  if p_title is not null then
    if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 1 and 200
       or octet_length(p_questions::text)>600000 then raise exception 'exam_invalid_questions' using errcode='22023'; end if;
    insert into academic.bank(author,title,questions) values(auth.uid(),trim(p_title),p_questions);
  end if;
  return query select b.id,b.title,b.questions from academic.bank b where b.author=auth.uid() order by b.title,b.id;
end;
$$;

create function public.exam_author_scopes()
returns table(course uuid,group_id uuid,title text)
language sql stable security definer set search_path='' as $$
 select c.id,null::uuid,c.title from public.courses c where academic.manage(c.id,null,auth.uid())
 union all
 select c.id,g.id,c.title||' · '||g.name
 from public.learning_groups g join public.courses c on c.id=g.course_id
 where g.active and academic.manage(c.id,g.id,auth.uid())
 order by 3;
$$;

create table academic.rosters (
  version uuid references academic.versions(id),
  student uuid references public.profiles(user_id),
  primary key(version,student)
);
alter table academic.versions add column roster_frozen_at timestamptz;
create index exam_rosters_due on academic.versions(closes_at,id) where state<>'draft' and roster_frozen_at is null;
alter table academic.rosters enable row level security;
revoke all on academic.rosters from public,anon,authenticated;

create function academic.freeze_rosters()
returns void language plpgsql security definer set search_path='' as $$
declare revision record;
begin
  for revision in select id,exam from academic.versions where state<>'draft'
    and roster_frozen_at is null and closes_at<=clock_timestamp() order by id for update loop
    insert into academic.rosters(version,student)
      select revision.id,s.student_id from academic.exams x join public.course_enrollments s on s.course_id=x.course
      where x.id=revision.exam and academic.eligible(x.id,s.student_id) on conflict do nothing;
    update academic.versions set roster_frozen_at=clock_timestamp() where id=revision.id;
  end loop;
end;
$$;

create or replace function academic.protect_version()
returns trigger language plpgsql set search_path='' as $$
begin
  if old.state<>'draft' then
    if tg_op='DELETE' then raise exception 'exam_version_frozen'; end if;
    if (to_jsonb(old)-'roster_frozen_at')=(to_jsonb(new)-'roster_frozen_at')
      and old.roster_frozen_at is null and new.roster_frozen_at is not null then return new; end if;
    if (to_jsonb(old)-'state') is distinct from (to_jsonb(new)-'state')
      or not ((old.state='published' and new.state='closed') or (old.state='closed' and new.state='archived')) then
      raise exception 'exam_version_frozen';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;

create function academic.freeze_before_scope_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform academic.freeze_rosters();
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
create trigger exams_enrollment_roster before insert or update or delete on public.course_enrollments for each statement execute function academic.freeze_before_scope_change();
create trigger exams_group_roster before insert or update or delete on public.learning_groups for each statement execute function academic.freeze_before_scope_change();
create trigger exams_membership_roster before insert or update or delete on public.group_members for each statement execute function academic.freeze_before_scope_change();
create trigger exams_account_roster before update of status or delete on public.profiles for each statement execute function academic.freeze_before_scope_change();
create trigger exams_role_roster before insert or update or delete on public.account_roles for each statement execute function academic.freeze_before_scope_change();
create trigger exams_course_roster before update of status or delete on public.courses for each statement execute function academic.freeze_before_scope_change();

create function public.exam_reports()
returns table(version uuid,title text,course_title text,group_name text,opens_at timestamptz,closes_at timestamptz,
  eligible_count bigint,absent bigint,incomplete bigint,submitted bigint,awaiting_grading bigint,
  failed bigint,passed bigint,average_score numeric,highest_score numeric)
language sql stable security definer set search_path='' as $$
 select v.id,v.title,c.title,g.name,v.opens_at,v.closes_at,
   stats.cohort,stats.absent,stats.incomplete,stats.submitted,stats.awaiting,
   case when access.scores then stats.failed end,case when access.scores then stats.passed end,
   case when access.scores then stats.average end,case when access.scores then stats.highest end
 from academic.versions v join academic.exams x on x.id=v.exam join public.courses c on c.id=x.course
 left join public.learning_groups g on g.id=x.group_id
 cross join lateral (
   select academic.manage(x.course,x.group_id,auth.uid()) as staff,
     liveschool_internal.messaging_active(auth.uid(),array['owner']) as owner,
     (liveschool_internal.messaging_active(auth.uid(),array['manager']) and exists(select 1 from academic.scopes s
       where s.actor=auth.uid() and s.course=x.course and s.permission='manager')) as manager
 ) rights
 cross join lateral (select rights.staff or rights.owner as scores) access
 cross join lateral (
   select count(*) as cohort,count(*) filter(where a.started is null) as absent,
      count(*) filter(where a.started and not a.submitted) as incomplete,count(*) filter(where a.submitted) as submitted,
      count(*) filter(where a.submitted and not a.graded) as awaiting,
      count(*) filter(where best.passed=false) as failed,count(*) filter(where best.passed=true) as passed,
      avg(best.percent) as average,max(best.percent) as highest
   from (
     select r.student from academic.rosters r where r.version=v.id
     union
     select distinct e.student_id from public.course_enrollments e where v.roster_frozen_at is null
       and e.course_id=x.course and academic.eligible(x.id,e.student_id)
   ) roster
   left join lateral (select bool_or(true) started,bool_or(t.submitted_at is not null) submitted,
     bool_or(t.submitted_at is not null and not exists(select 1 from academic.questions q where q.version=v.id
       and not exists(select 1 from academic.grade_history h where h.attempt=t.id and h.ordinal=q.ordinal))) graded
     from academic.attempts t where t.version=v.id and t.student=roster.student) a on true
   left join lateral (
     select release.score*100/release.maximum as percent,release.passed from academic.attempts t
     join lateral (select * from academic.releases r where r.attempt=t.id order by revision desc limit 1) release on true
     where t.student=roster.student and t.version=v.id order by percent desc,t.started_at desc,t.id limit 1
   ) best on true
 ) stats
 where v.state<>'draft' and (rights.staff or ((rights.owner or rights.manager) and stats.cohort>=5))
 order by v.opens_at desc,v.id;
$$;

create function public.exam_item_report(p_version uuid)
returns table(ordinal integer,prompt text,answered bigint,average_points numeric,maximum numeric)
language sql stable security definer set search_path='' as $$
 select q.ordinal,q.prompt,count(answer.response),avg(grades.points),q.points
 from academic.questions q join academic.versions v on v.id=q.version join academic.exams x on x.id=v.exam
 left join lateral (
   select distinct on(a.student) a.id from academic.attempts a
   join lateral (select * from academic.releases r where r.attempt=a.id order by revision desc limit 1) rel on true
   where a.version=q.version
   order by a.student,rel.score/rel.maximum desc,a.started_at desc,a.id
 ) best on true
 left join academic.answers answer on answer.attempt=best.id and answer.ordinal=q.ordinal
 left join lateral (
   select (item->>'points')::numeric as points from
    (select details from academic.releases r where r.attempt=best.id order by revision desc limit 1) r,
    jsonb_array_elements(r.details) item where (item->>'ordinal')::integer=q.ordinal
 ) grades on true
 where q.version=p_version and academic.manage(x.course,x.group_id,auth.uid())
 group by q.ordinal,q.prompt,q.points order by q.ordinal;
$$;

create function academic.send_reminders()
returns void language sql security definer set search_path='' as $$
 select liveschool_internal.notify_event(s.student_id,'exam_reminder',v.id::text,x.id)
 from academic.versions v join academic.exams x on x.id=v.exam
 join public.course_enrollments s on s.course_id=x.course
 where v.state='published' and v.opens_at>now() and v.opens_at<=now()+interval '1 hour'
   and academic.eligible(x.id,s.student_id);
$$;
revoke all on all functions in schema academic from public,anon,authenticated;
revoke all on function public.exam_bank(text,jsonb),public.exam_author_scopes(),public.exam_reports(),public.exam_item_report(uuid)
 from public,anon,authenticated;
grant execute on function public.exam_bank(text,jsonb),public.exam_author_scopes(),public.exam_reports(),public.exam_item_report(uuid)
 to authenticated;

create function public.exam_expire(p_attempt uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare a academic.attempts;
begin
  select * into a from academic.attempts where id=p_attempt and student=auth.uid() for update;
  if not found or not liveschool_internal.messaging_active(auth.uid(),array['student'])
    then raise exception 'exam_denied' using errcode='42501'; end if;
  if a.submitted_at is null and a.deadline>clock_timestamp() then return null; end if;
  return academic.finish(a.id);
end;
$$;
revoke all on function public.exam_expire(uuid) from public,anon,authenticated;
grant execute on function public.exam_expire(uuid) to authenticated;
