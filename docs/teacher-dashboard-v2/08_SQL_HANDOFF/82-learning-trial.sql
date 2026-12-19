begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('teacher_edition_grades','lesson_materials')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
set local lock_timeout='4s';
alter table public.course_editions add column cover_path text;
create function public.teacher_edition_grades() returns setof text
language sql stable security definer set search_path='' as $$
 select g.id from public.teacher_profiles t join public.grades g on (t.onboarding_details->'grades') @> jsonb_build_array(g.id)
 where t.user_id=auth.uid() and t.subject_id is not null and liveschool_internal.has_active_role(auth.uid(),array['teacher']);
$$;
revoke all on function public.teacher_edition_grades() from public,anon;
grant execute on function public.teacher_edition_grades() to authenticated;
set local lock_timeout='4s';
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lesson-media','lesson-media',false,104857600,array['application/pdf','image/png','image/jpeg','video/mp4']);
alter table public.course_editions add column sequential boolean not null default false;
create or replace function public.save_course_edition(p_id uuid,p_course uuid,p_grade text,p_track text,
  p_title text,p_description text,p_units jsonb,p_submit boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); subject text; c uuid; prev public.course_editions; cover text; requested_sequence boolean; unit jsonb; lesson jsonb;
begin
  if actor is null or not coalesce(liveschool_internal.has_active_role(actor,array['teacher']),false)
    then raise exception 'denied' using errcode='42501'; end if;
   if left(p_grade,1)='@' then
 select r.grade,r.subject into p_grade,subject from liveschool_internal.specializations r where '@'||r.id::text=p_grade and r.teacher=actor and r.accepted;
 else
 if p_course is not null then select subject_id into subject from public.courses where id=p_course and teacher_id=actor and grade_id=p_grade;
 else select subject_id into subject from public.teacher_profiles where user_id=actor
    and (onboarding_details->'grades') @> jsonb_build_array(p_grade) for share;
  if not found then raise exception 'unapproved grade' using errcode='42501'; end if; end if;
 end if;
 if not liveschool_internal.qualified(actor,p_grade,subject) then raise insufficient_privilege; end if;
  if subject is null or p_id is null or p_submit is null or p_track is null or p_track not in ('arabic','languages')
     or not exists(select 1 from public.grades where id=p_grade)
     or jsonb_typeof(p_units) is distinct from 'array' or (p_submit and jsonb_array_length(p_units)=0)
     or (p_submit and nullif(trim(p_description),'') is null)
     then raise exception 'invalid edition'; end if;
  requested_sequence:=(p_units->0->>'sequential')::boolean;
  p_units:=p_units #- '{0,sequential}';
  cover:=p_units->0->>'cover';
  if cover is not null then
    if cover !~ ('^/course-covers/'||p_id::text||'-[0-9a-f-]{36}[.](png|webp|jpg)$')
       or not exists(select from storage.objects where bucket_id='course-covers' and name=substr(cover,2))
       then raise exception 'invalid cover'; end if;
    p_units:=p_units #- '{0,cover}';
  end if;
  for unit in select value from jsonb_array_elements(p_units) loop
    if jsonb_typeof(unit) is distinct from 'object' or unit-'title'-'lessons'-'origin'<>'{}'::jsonb
      or jsonb_typeof(unit->'title') is distinct from 'string' or nullif(trim(unit->>'title'),'') is null
      or jsonb_typeof(unit->'lessons') is distinct from 'array' or jsonb_array_length(unit->'lessons')=0
      then raise exception 'invalid unit'; end if;
    for lesson in select value from jsonb_array_elements(unit->'lessons') loop
      if jsonb_typeof(lesson) is distinct from 'object' or lesson-'title'-'body'-'origin'-'asset'-'exercise'<>'{}'::jsonb
        or jsonb_typeof(lesson->'title') is distinct from 'string' or jsonb_typeof(lesson->'body') is distinct from 'string'
        or nullif(trim(lesson->>'title'),'') is null or nullif(trim(lesson->>'body'),'') is null
        or (lesson ? 'exercise' and (jsonb_typeof(lesson->'exercise')<>'string' or length(lesson->>'exercise')>3000))
        or (lesson ? 'asset' and not exists(select from storage.objects so where so.bucket_id='lesson-media'
          and so.name=lesson->>'asset' and split_part(so.name,'/',1)=actor::text))
        then raise exception 'invalid lesson'; end if;
    end loop;
  end loop;
  if exists(select from jsonb_array_elements(p_units) u where u ? 'origin' and coalesce(u->>'origin','') !~ '^[0-9]{1,8}$')
    or exists(select from jsonb_array_elements(p_units) u, lateral jsonb_array_elements(u->'lessons') l
      where l ? 'origin' and coalesce(l->>'origin','') !~ '^[0-9]{1,8}$') then raise exception 'invalid origin'; end if;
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
  update public.course_editions set sequential=coalesce(requested_sequence,prev.sequential,false),cover_path=coalesce(cover,prev.cover_path) where id=p_id;
  if p_submit then update public.courses set status='review' where id=c and status='draft'; end if;
  return c;
end;
$$;

create or replace function public.decide_course_edition(p_id uuid,p_action text,p_reason text default null,
  p_minor bigint default null,p_days integer default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.course_editions; course public.courses; next_state text;
  unit jsonb; lesson jsonb; u integer:=0; n integer; unit_id_value uuid; source_pos integer; displacement integer;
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
    if p_minor is not null or p_days is not null then raise exception 'standalone price disabled'; end if;
    if not liveschool_internal.qualified(item.author_id,course.grade_id,course.subject_id)
      then raise exception 'unapproved specialization' using errcode='42501'; end if;
    -- Move existing rows outside the target range before swapping positions.
    -- Identity never crosses the locked course or its original unit.
    select greatest(coalesce(max(position),0),jsonb_array_length(item.units)) into displacement
      from public.course_units where course_id=item.course_id;
    update public.course_units set position=position+displacement where course_id=item.course_id;
    for unit in select value from jsonb_array_elements(item.units) loop
      u:=u+1; n:=0;
      source_pos:=coalesce((unit->>'origin')::integer,u);
      update public.course_units set position=u,title=unit->>'title'
        where course_id=item.course_id and source_pos>0 and position=displacement+source_pos
        returning id into unit_id_value;
      if not found then
        insert into public.course_units(id,course_id,title,position)
          values(gen_random_uuid(),item.course_id,unit->>'title',u) returning id into unit_id_value;
      end if;
      declare lesson_shift integer;
      begin
        select greatest(coalesce(max(position),0),jsonb_array_length(unit->'lessons')) into lesson_shift
          from public.lessons where unit_id=unit_id_value;
        update public.lessons set position=position+lesson_shift where unit_id=unit_id_value;
        for lesson in select value from jsonb_array_elements(unit->'lessons') loop
          n:=n+1;
          source_pos:=coalesce((lesson->>'origin')::integer,n);
          update public.lessons set title=lesson->>'title',body=lesson->>'body',position=n
            where unit_id=unit_id_value and source_pos>0 and position=lesson_shift+source_pos;
          if not found then
            insert into public.lessons(id,unit_id,title,body,position)
              values(gen_random_uuid(),unit_id_value,lesson->>'title',lesson->>'body',n);
          end if;
        end loop;
        if exists(select from public.lessons where unit_id=unit_id_value and position>n)
          then raise exception 'cannot remove historical lesson'; end if;
      end;
    end loop;
    if exists(select from public.course_units where course_id=item.course_id and position>u)
      then raise exception 'cannot remove historical unit'; end if;
    -- This publication never sells the book separately. Existing entitlements remain valid.
    perform public.finance_transition_offer(old.offer_id,false,'Superseded edition')
      from public.course_editions old join finance.offers o on o.id=old.offer_id
      where old.course_id=item.course_id and old.state='published' and o.published_at is not null and o.retired_at is null;
    insert into finance.managed_courses values(item.course_id,clock_timestamp(),actor) on conflict do nothing;
    next_state:='published';
    update public.course_editions set state=next_state,published_at=clock_timestamp(),published_by=actor,
      offer_id=null where id=item.id;
    update public.courses set status='published',title=item.title,description=item.description,cover_path=coalesce(item.cover_path,cover_path) where id=item.course_id;
  else raise exception 'invalid transition'; end if;
  insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id,detail)
    values(item.author_id,'course_decision',item.id::text||':'||next_state,item.id,next_state);
  return true;
end;
$$;

create function liveschool_internal.lesson_unlocked(p_lesson uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.lessons l join public.course_units u on u.id=l.unit_id
 where l.id=p_lesson and liveschool_internal.can_read_course_lessons(u.course_id)
 and (not coalesce((select sequential from public.course_editions e where e.course_id=u.course_id and e.state='published'
  order by e.revision desc limit 1),false)
 or liveschool_internal.has_active_role(auth.uid(),array['teacher','admin'])
 or (liveschool_internal.has_active_role(auth.uid(),array['student']) and not exists(
  select from public.course_units prev join public.lessons earlier on earlier.unit_id=prev.id
  where prev.course_id=u.course_id and (prev.position,earlier.position)<(u.position,l.position)
  and not exists(select from public.lesson_completions lc where lc.student_id=auth.uid() and lc.lesson_id=earlier.id)))));
$$;
revoke all on function liveschool_internal.lesson_unlocked(uuid) from public,anon;
grant execute on function liveschool_internal.lesson_unlocked(uuid) to authenticated;
alter table public.lessons enable row level security;
create policy "Require lesson sequence" on public.lessons as restrictive for select to authenticated
 using(liveschool_internal.lesson_unlocked(id));
create policy "Require eligible progress" on public.lesson_completions as restrictive for insert to authenticated
 with check(student_id=auth.uid() and liveschool_internal.lesson_unlocked(lesson_id));

create function public.lesson_materials(p_course uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with latest as (select units from public.course_editions where course_id=p_course and state='published' order by revision desc limit 1)
 select coalesce(jsonb_object_agg(l.id::text,jsonb_build_object('asset',x.body->>'asset','exercise',x.body->>'exercise')),'{}'::jsonb)
 from latest e join public.course_units u on u.course_id=p_course join public.lessons l on l.unit_id=u.id
 cross join lateral (select e.units->(u.position-1)->'lessons'->(l.position-1) body) x
 where liveschool_internal.lesson_unlocked(l.id);
$$;
revoke all on function public.lesson_materials(uuid) from public,anon;
grant execute on function public.lesson_materials(uuid) to authenticated;
create function liveschool_internal.media_visible(p_key text) returns boolean language sql stable security definer set search_path='' as $$
 select (liveschool_internal.has_active_role(auth.uid(),array['teacher']) and split_part(p_key,'/',1)=auth.uid()::text)
 or exists(select from public.course_editions e where e.units @> jsonb_build_array(jsonb_build_object('lessons',jsonb_build_array(jsonb_build_object('asset',p_key))))
 and ((e.state<>'draft' and liveschool_internal.has_active_role(auth.uid(),array['admin']))
 or (e.state='published' and exists(select from jsonb_each(public.lesson_materials(e.course_id)) m where m.value->>'asset'=p_key))));
$$;
revoke all on function liveschool_internal.media_visible(text) from public,anon;
grant execute on function liveschool_internal.media_visible(text) to authenticated;
create policy "Lesson audience" on storage.objects for select to authenticated
 using(bucket_id='lesson-media' and liveschool_internal.media_visible(name));
create policy "Isolate lesson objects" on storage.objects as restrictive for select to authenticated
 using(bucket_id<>'lesson-media' or liveschool_internal.media_visible(name));
create policy "No anonymous lesson files" on storage.objects as restrictive for select to anon using(bucket_id<>'lesson-media');
create policy "Lesson files require server validation" on storage.objects as restrictive for insert to authenticated,anon with check(bucket_id<>'lesson-media');
create policy "Immutable lesson files" on storage.objects as restrictive for update to authenticated,anon using(bucket_id<>'lesson-media') with check(bucket_id<>'lesson-media');
create policy "Retain lesson files" on storage.objects as restrictive for delete to authenticated,anon using(bucket_id<>'lesson-media');


revoke all on function liveschool_internal.lesson_unlocked(uuid),liveschool_internal.media_visible(text) from service_role;

revoke all on function public.teacher_edition_grades() from public,anon,service_role;
grant execute on function public.teacher_edition_grades() to authenticated;
revoke all on function public.lesson_materials(p_course uuid) from public,anon,service_role;
grant execute on function public.lesson_materials(p_course uuid) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('teacher_edition_grades','public.teacher_edition_grades() -> SETOF text','authenticated'),
('lesson_materials','public.lesson_materials(p_course uuid) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if exists(select from public.course_editions) or (select count(*) from public.lessons)<>101 or (select count(*) from public.lesson_completions)<>3 or not exists(select from storage.buckets where id='lesson-media' and not public) or (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and permissive='RESTRICTIVE' and (qual like '%lesson-media%' or with_check like '%lesson-media%'))<5 then raise exception 'Lesson policy mismatch';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('teacher_edition_grades','lesson_materials')) as rolled_back;
