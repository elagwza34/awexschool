-- BR-001/002/004/016/017. New editions are private until an explicit decision and publication.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '45s';

do $scope$
begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc
     where oid='finance.access_allowed(uuid,uuid,uuid)'::regprocedure)
    is distinct from 'f9833046687512984e36e24abb9751ba'
 then raise exception 'Unexpected finance access definition. Reconcile first.'; end if;
end
$scope$;

create or replace function finance.access_allowed(p_student uuid,p_course uuid,p_group uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select not exists(select 1 from finance.managed_courses where course=p_course)
    or exists(select 1 from finance.legacy_access l where l.student=p_student and l.course=p_course
      and l.group_id is not distinct from p_group)
    or exists(select 1 from finance.entitlements e where e.student=p_student and e.course=p_course
      and e.group_id is not distinct from p_group and e.revoked_at is null and e.suspended_at is null
      and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp());
$$;
revoke all on function finance.access_allowed(uuid,uuid,uuid) from public,anon,authenticated;

create table public.course_editions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete restrict,
  author_id uuid not null references public.teacher_profiles(user_id) on delete restrict,
  revision integer not null check(revision>0),
  title text not null check(length(btrim(title)) between 3 and 160),
  description text not null check(length(description)<=3000),
  units jsonb not null check(jsonb_typeof(units)='array'),
  state text not null check(state in ('draft','review','rejected','approved','published')),
  created_at timestamptz not null default clock_timestamp(),
  submitted_at timestamptz,
  decided_at timestamptz, decided_by uuid, reason text,
  published_at timestamptz, published_by uuid, offer_id uuid references finance.offers(id),
  unique(course_id, revision),
  check(state <> 'rejected' or nullif(trim(reason),'') is not null),
  check(decided_by is distinct from author_id)
);
create index course_editions_author on public.course_editions(author_id,created_at desc);
create unique index course_editions_open on public.course_editions(course_id)
  where state in ('draft','review','approved');
alter table public.course_editions enable row level security;
revoke all on public.course_editions from public,anon,authenticated,service_role;
grant select on public.course_editions to authenticated;
create function liveschool_internal.edition_role(p_role text) returns boolean
language sql stable security definer set search_path='' as $role$
 select p_role in ('admin','teacher') and liveschool_internal.has_active_role(auth.uid(),array[p_role])
$role$;
revoke all on function liveschool_internal.edition_role(text) from public,anon;
grant execute on function liveschool_internal.edition_role(text) to authenticated;
create policy "Author and active admin read editions" on public.course_editions for select to authenticated
using (liveschool_internal.edition_role('admin')
  or (author_id=auth.uid() and liveschool_internal.edition_role('teacher')));

create function public.assign_course_draft(p_teacher uuid,p_grade text,p_subject text,p_track text,p_title text,p_description text)
returns uuid language plpgsql security definer set search_path='' as $draft$
declare c uuid:=gen_random_uuid();
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false)
   or not coalesce(liveschool_internal.has_active_role(p_teacher,array['teacher']),false)
   or not exists(select from public.teacher_profiles where user_id=p_teacher and subject_id=p_subject)
   or not exists(select from public.grades where id=p_grade) or p_track is null or p_track not in ('arabic','languages')
   then raise exception 'denied' using errcode='42501'; end if;
 insert into public.courses(id,slug,grade_id,subject_id,track,title,description,status,teacher_id)
 values(c,c::text,p_grade,p_subject,p_track,trim(p_title),p_description,'draft',p_teacher);
 insert into public.course_editions(course_id,author_id,revision,title,description,units,state)
 values(c,p_teacher,1,trim(p_title),p_description,'[]','draft');
 return c;
end
$draft$;
revoke all on function public.assign_course_draft(uuid,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.assign_course_draft(uuid,text,text,text,text,text) to authenticated;

create function liveschool_internal.protect_course_publication() returns trigger
language plpgsql security definer set search_path='' as $guard$
begin
 if new.status='published' and (tg_op='INSERT' or old.status<>'published'
    or (exists(select from public.course_editions where course_id=new.id)
      and (new.title,new.description,new.teacher_id,new.track,new.grade_id,new.subject_id)
        is distinct from (old.title,old.description,old.teacher_id,old.track,old.grade_id,old.subject_id))) then
   if not exists(select from public.course_editions where course_id=new.id and state='published'
     and title=new.title and description=new.description and author_id=new.teacher_id and published_by=auth.uid()
     and published_at>=statement_timestamp()) then raise exception 'edition publication required'; end if;
 end if;
 return new;
end
$guard$;
revoke all on function liveschool_internal.protect_course_publication() from public,anon,authenticated;
create trigger protect_course_publication before insert or update on public.courses
 for each row execute function liveschool_internal.protect_course_publication();

-- An edition id is the idempotency key. A new revision never edits the published snapshot.
create function public.save_course_edition(p_id uuid,p_course uuid,p_grade text,p_track text,
  p_title text,p_description text,p_units jsonb,p_submit boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); subject text; c uuid; prev public.course_editions; unit jsonb; lesson jsonb;
begin
  if actor is null or not coalesce(liveschool_internal.has_active_role(actor,array['teacher']),false)
    then raise exception 'denied' using errcode='42501'; end if;
  select subject_id into subject from public.teacher_profiles where user_id=actor;
  if subject is null or p_id is null or p_submit is null or p_track is null or p_track not in ('arabic','languages')
     or not exists(select 1 from public.grades where id=p_grade)
     or jsonb_typeof(p_units) is distinct from 'array' or (p_submit and jsonb_array_length(p_units)=0)
     or (p_submit and nullif(trim(p_description),'') is null)
     then raise exception 'invalid edition'; end if;
  for unit in select value from jsonb_array_elements(p_units) loop
    if jsonb_typeof(unit) is distinct from 'object' or unit-'title'-'lessons'<>'{}'::jsonb
      or jsonb_typeof(unit->'title') is distinct from 'string' or nullif(trim(unit->>'title'),'') is null
      or jsonb_typeof(unit->'lessons') is distinct from 'array' or jsonb_array_length(unit->'lessons')=0
      then raise exception 'invalid unit'; end if;
    for lesson in select value from jsonb_array_elements(unit->'lessons') loop
      if jsonb_typeof(lesson) is distinct from 'object' or lesson-'title'-'body'<>'{}'::jsonb
        or jsonb_typeof(lesson->'title') is distinct from 'string' or jsonb_typeof(lesson->'body') is distinct from 'string'
        or nullif(trim(lesson->>'title'),'') is null or nullif(trim(lesson->>'body'),'') is null
        then raise exception 'invalid lesson'; end if;
    end loop;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
  select * into prev from public.course_editions where id=p_id;
  if found and (prev.author_id<>actor or (p_course is not null and prev.course_id<>p_course))
    then raise exception 'denied' using errcode='42501'; end if;
  if found and p_course is null then return prev.course_id; end if;
  c:=coalesce(p_course,gen_random_uuid());
  if p_course is null then
    insert into public.courses(id,slug,grade_id,subject_id,track,title,description,status,teacher_id)
    values(c,c::text,p_grade,subject,p_track,trim(p_title),p_description,'draft',actor);
  else
    perform 1 from public.courses where id=c and teacher_id=actor and subject_id=subject
      and grade_id=p_grade and track=p_track and status in ('draft','published') for update;
    if not found then raise exception 'denied' using errcode='42501'; end if;
    select * into prev from public.course_editions where course_id=c order by revision desc limit 1 for update;
    if not found or prev.state in ('review','approved') or
       (prev.state='draft' and prev.id<>p_id) or (prev.state<>'draft' and prev.id=p_id)
      then raise exception 'stale edition'; end if;
  end if;
  if prev.state='draft' then
    update public.course_editions set title=trim(p_title),description=p_description,units=p_units,
      state=case when p_submit then 'review' else 'draft' end,
      submitted_at=case when p_submit then clock_timestamp() end where id=prev.id;
  else
    insert into public.course_editions(id,course_id,author_id,revision,title,description,units,state,submitted_at)
    values(p_id,c,actor,coalesce(prev.revision,0)+1,trim(p_title),p_description,p_units,
      case when p_submit then 'review' else 'draft' end,case when p_submit then clock_timestamp() end);
  end if;
  if p_submit then update public.courses set status='review' where id=c and status='draft'; end if;
  return c;
end;
$$;

create function public.decide_course_edition(p_id uuid,p_action text,p_reason text default null,
  p_minor bigint default null,p_days integer default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.course_editions; course public.courses; next_state text;
  offer uuid; unit jsonb; lesson jsonb; u integer:=0; n integer; unit_id_value uuid;
begin
  if actor is null or not coalesce(liveschool_internal.has_active_role(actor,array['admin']),false)
    then raise exception 'denied' using errcode='42501'; end if;
  select * into course from public.courses where id=(select course_id from public.course_editions where id=p_id) for update;
  select * into item from public.course_editions where id=p_id for update;
  if not found or item.author_id=actor or course.teacher_id is distinct from item.author_id
    or course.status='archived' or not coalesce(liveschool_internal.has_active_role(item.author_id,array['teacher']),false)
    then raise exception 'denied' using errcode='42501'; end if;
  if p_action in ('approve','reject') and item.state='review' then
    if nullif(btrim(p_reason),'') is null then raise exception 'reason required'; end if;
    next_state:=case when p_action='approve' then 'approved' else 'rejected' end;
    update public.course_editions set state=next_state,decided_at=clock_timestamp(),decided_by=actor,
      reason=btrim(p_reason) where id=item.id;
    update public.courses set status='draft' where id=item.course_id and status='review';
  elsif p_action='publish' and item.state='approved' then
    if not finance.allowed(actor,item.course_id,'offers') or p_minor is null or p_days is null
      then raise exception 'pricing authorization required' using errcode='42501'; end if;
    -- The lesson position identifies a stable slot. Existing completions keep their original lesson id.
    for unit in select value from jsonb_array_elements(item.units) loop
      u:=u+1; n:=0;
      insert into public.course_units(id,course_id,title,position)
        values(gen_random_uuid(),item.course_id,unit->>'title',u)
        on conflict(course_id,position) do update set title=excluded.title returning id into unit_id_value;
      for lesson in select value from jsonb_array_elements(unit->'lessons') loop
        n:=n+1;
        insert into public.lessons(id,unit_id,title,body,position)
          values(gen_random_uuid(),unit_id_value,lesson->>'title',lesson->>'body',n)
          on conflict(unit_id,position) do update set title=excluded.title,body=excluded.body;
      end loop;
      if exists(select 1 from public.lessons where unit_id=unit_id_value and position>n)
        then raise exception 'cannot remove historical lesson'; end if;
    end loop;
    if exists(select 1 from public.course_units where course_id=item.course_id and position>u)
      then raise exception 'cannot remove historical unit'; end if;
    perform public.finance_transition_offer(old.offer_id,false,'Superseded edition')
      from public.course_editions old where old.course_id=item.course_id and old.state='published';
    select public.finance_create_offer(item.course_id,null,item.title,case when p_minor=0 then 'free' else 'single' end,
      p_minor,p_days,0,statement_timestamp(),null,null) into offer;
    insert into finance.managed_courses values(item.course_id,clock_timestamp(),actor) on conflict do nothing;
    next_state:='published';
    update public.course_editions set state=next_state,published_at=clock_timestamp(),published_by=actor,
      offer_id=offer where id=item.id;
    update public.courses set status='published',title=item.title,description=item.description where id=item.course_id;
    if not public.finance_transition_offer(offer,true,'Course edition publication') then raise exception 'offer failed'; end if;
  else raise exception 'invalid transition'; end if;
  insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id,detail)
    values(item.author_id,'course_decision',item.id::text||':'||next_state,item.id,next_state);
  return true;
end;
$$;

revoke all on function public.save_course_edition(uuid,uuid,text,text,text,text,jsonb,boolean),
  public.decide_course_edition(uuid,text,text,bigint,integer) from public,anon,authenticated,service_role;
grant execute on function public.save_course_edition(uuid,uuid,text,text,text,text,jsonb,boolean),
  public.decide_course_edition(uuid,text,text,bigint,integer) to authenticated;
commit;
