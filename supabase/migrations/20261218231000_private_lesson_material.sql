begin;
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
  select subject_id into subject from public.teacher_profiles where user_id=actor
    and (onboarding_details->'grades') @> jsonb_build_array(p_grade) for share;
  if not found then raise exception 'unapproved grade' using errcode='42501'; end if;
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
create function public.course_lesson_total(p_course uuid) returns bigint language sql stable security definer set search_path='' as $$
 select count(*) from public.lessons l join public.course_units u on u.id=l.unit_id
 where u.course_id=p_course and liveschool_internal.can_read_course_lessons(p_course);
$$;
revoke all on function public.course_lesson_total(uuid) from public,anon;
grant execute on function public.course_lesson_total(uuid) to authenticated;
commit;
