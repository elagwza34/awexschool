begin;
set local lock_timeout='5s';
create table liveschool_internal.specializations(
 id uuid primary key default gen_random_uuid(), teacher uuid not null references public.teacher_profiles(user_id),
 grade text not null references public.grades(id), stage text not null, subject text not null references public.subjects(id),
 evidence text not null references liveschool_internal.portal_files(name), submitted timestamptz not null default clock_timestamp(),
 reviewer uuid, accepted boolean, reason text, reviewed timestamptz,check(reviewer<>teacher));
create unique index one_specialization on liveschool_internal.specializations(teacher,grade,subject) where accepted is not false;
alter table liveschool_internal.specializations enable row level security;
revoke all on liveschool_internal.specializations from public,anon,authenticated;
create function liveschool_internal.qualified(t uuid,g text,s text) returns boolean language sql stable security definer set search_path='' as $$
 select liveschool_internal.messaging_active(t,array['teacher']) and
 (exists(select from public.teacher_profiles p where p.user_id=t and p.subject_id=s and p.onboarding_details->'grades' @> jsonb_build_array(g))
 or exists(select from liveschool_internal.specializations r join public.grades c on c.id=r.grade and c.stage_id=r.stage
 where r.teacher=t and r.grade=g and r.subject=s and r.accepted));
$$;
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
create or replace function public.approve_group_order(p_order uuid,p_day integer default null,p_time time default null)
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
commit;
