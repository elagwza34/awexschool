begin;
set local lock_timeout='4s';
alter table liveschool_internal.operational_requests
 drop constraint operational_requests_kind_check,
 add constraint operational_requests_kind_check check(kind in ('excuse','inquiry','termination','recommend','report','internal','shared','complaint','parent_review','transfer','attendance_review','learner_record'));
create table liveschool_internal.transfers(
 request uuid primary key references liveschool_internal.operational_requests,
 item uuid not null references finance.orders, previous_group uuid not null references public.learning_groups,
 destination uuid not null references public.learning_groups, joined timestamptz not null,
 moved timestamptz, check(previous_group<>destination));
alter table liveschool_internal.transfers enable row level security;
revoke all on liveschool_internal.transfers from public,authenticated,anon;
create function liveschool_internal.transfer_choices(u uuid)
returns table(item uuid,source_group uuid,target uuid,joined timestamptz,description text)
language sql stable security definer set search_path='' as $$
 select e.order_id,g.id,h.id,m.enrolled_at,
 g.name||' ← '||h.name||' · '||to_char(next_session.start_time at time zone 'Africa/Cairo','YYYY-MM-DD HH24:MI')
 from finance.entitlements e join finance.issued_seats seat using(order_id)
 join finance.group_allocations a using(order_id)
 join public.group_members m on m.group_id=e.group_id and m.student_id=e.student
 join public.learning_groups g on g.id=e.group_id and g.course_id=e.course
 join public.courses c on c.id=e.course
 join public.learning_groups h on h.course_id=g.course_id and h.id<>g.id and h.active
 and h.teacher_id=g.teacher_id and h.fee_minor=g.fee_minor and h.timezone=g.timezone
 cross join lateral (select min(s.starts_at) start_time from public.class_sessions s where s.group_id=h.id
 and s.status='scheduled' and s.starts_at>clock_timestamp() and s.starts_at<e.grace_ends_at) next_session
 where e.student=u and liveschool_internal.messaging_active(u,array['student'])
 and next_session.start_time is not null and liveschool_internal.qualified(h.teacher_id,c.grade_id,c.subject_id)
 and liveschool_internal.messaging_active(h.teacher_id,array['teacher'])
 and ((a.group_id=g.id and seat.enrolled_at=m.enrolled_at) or exists(select from liveschool_internal.transfers t
 where t.item=e.order_id and t.destination=g.id and t.moved=m.enrolled_at))
 and e.revoked_at is null and e.suspended_at is null and clock_timestamp() between e.starts_at and e.grace_ends_at
 and not exists(select from finance.entitlements z where z.student=u and z.order_id<>e.order_id and z.group_id in(g.id,h.id)
 and z.revoked_at is null and z.grace_ends_at>now())
 and not exists(select from finance.refunds r join finance.claims cl on cl.id=r.claim where cl.order_id=e.order_id and r.rejected_at is null and r.settled_at is null)
 and not exists(select from public.group_members where group_id=h.id and student_id=u)
 and not exists(select from public.group_join_requests where student_id=u and group_id=h.id and
 (status='paid' or (status='reserved' and expires_at>now())))
 and liveschool_internal.learning_group_seats_used(h.id)<h.capacity
 and not exists(select from public.class_sessions s where s.group_id in(g.id,h.id) and s.starts_at<=now() and s.ends_at>now() and s.status not in ('cancelled','completed'))
 and not exists(select from public.class_sessions x join public.class_sessions y on x.starts_at<y.ends_at and y.starts_at<x.ends_at
 where x.group_id=h.id and x.status='scheduled' and x.ends_at>now() and y.status='scheduled' and y.ends_at>now()
 and (exists(select from public.group_members where student_id=u and group_id=y.group_id and group_id<>g.id)
 or exists(select from public.group_join_requests where student_id=u and group_id=y.group_id and group_id<>g.id
 and (status='paid' or (status='reserved' and expires_at>now())))
 or exists(select from public.remedial_memberships where student_id=u and class_id=y.remedial_class_id and removed_at is null)))
$$;
revoke all on function liveschool_internal.transfer_choices(uuid) from public,anon,authenticated;

create function public.student_group_choices() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(c)-'joined'-'source_group'),'[]') from liveschool_internal.transfer_choices(auth.uid()) c
$$;
create function public.request_group_change(p_item uuid,p_target uuid,p_token uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k uuid; c record;
begin
 if not coalesce(liveschool_internal.messaging_active(u,array['student']),false) or nullif(trim(p_reason),'') is null then return false;end if;
 select * into c from liveschool_internal.transfer_choices(u) where item=p_item and target=p_target;
 if not found then return false;end if;
 insert into liveschool_internal.operational_requests(actor,student,resource,kind,body,token)
 values(u,u,p_item,'transfer',c.description||E'\n'||trim(p_reason),p_token) on conflict do nothing returning id into k;
 if not found then return false;end if;
 insert into liveschool_internal.transfers values(k,p_item,c.source_group,p_target,c.joined,null);
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
 and liveschool_internal.messaging_active(user_id,array['admin']) on conflict do nothing;
 return true;
end $$;

create function liveschool_internal.execute_transfer(k uuid,u uuid) returns void language plpgsql security definer set search_path='' as $$
declare t liveschool_internal.transfers; stamp timestamptz; teacher uuid;
begin
 select * into strict t from liveschool_internal.transfers where request=k and moved is null for update;
 perform 1 from public.profiles where user_id=u for update;
 perform 1 from finance.entitlements where order_id=t.item and student=u for update;
 perform 1 from public.learning_groups where id in(t.previous_group,t.destination) order by id for update;
 perform pg_advisory_xact_lock(hashtextextended(u::text||':'||t.destination::text,0));
 if not exists(select from liveschool_internal.transfer_choices(u) where item=t.item and target=t.destination
 and source_group=t.previous_group and joined=t.joined) then raise exception 'transfer_unavailable';end if;
 stamp:=clock_timestamp();
 delete from public.group_members where student_id=u and group_id=t.previous_group and enrolled_at=t.joined;
 if not found then raise exception 'membership_changed';end if;
 update finance.entitlements set group_id=t.destination where order_id=t.item and group_id=t.previous_group and student=u;
 if not found then raise exception 'entitlement_changed';end if;
 insert into public.group_members(group_id,student_id,enrolled_at) values(t.destination,u,stamp);
 insert into public.chat_threads(kind,group_id) values('group',t.destination) on conflict(group_id) do nothing;
 update liveschool_internal.transfers set moved=stamp where request=k;
 select teacher_id into teacher from public.learning_groups where id=t.destination;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select recipient,'group_allocated',k::text,t.destination from unnest(array[u,teacher]) recipient on conflict do nothing;
end $$;
revoke all on function liveschool_internal.execute_transfer(uuid,uuid) from public,anon,authenticated;

create table liveschool_internal.mark_disputes(
 request uuid primary key references liveschool_internal.operational_requests, original text not null,
 desired text not null check(desired in ('late','absent','present')), observed timestamptz not null, escalated timestamptz,
 check(desired<>original));
alter table liveschool_internal.mark_disputes enable row level security;
revoke all on liveschool_internal.mark_disputes from public,anon,authenticated;
create function public.object_to_mark(p_session uuid,p_desired text,p_body text,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k uuid; teacher uuid; m public.session_attendance;
begin
 if not coalesce(liveschool_internal.messaging_active(u,array['student']),false) then return false;end if;
 select * into m from public.session_attendance where student_id=u and session_id=p_session and teacher_reviewed_at is not null
 and status in ('present','late','absent') and status<>p_desired for share;
 if not found then return false;end if;
 select liveschool_internal.executor_for(s.id,s.teacher_id) into teacher from public.class_sessions s
 where s.id=p_session and s.status='completed' and liveschool_internal.teaches_member(liveschool_internal.executor_for(s.id,s.teacher_id),coalesce(s.group_id,s.remedial_class_id),u);
 if teacher is null then return false;end if;
 insert into liveschool_internal.operational_requests(actor,kind,resource,student,body,token)
 values(u,'attendance_review',p_session,u,trim(p_body),p_token) on conflict do nothing returning id into k;
 if not found then return false;end if;
 insert into liveschool_internal.mark_disputes values(k,m.status,p_desired,m.marked_at,null);
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(teacher,'attendance_changed',k::text,p_session);
 return true;
end $$;
create function public.review_mark_dispute(p_id uuid,p_action text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare o liveschool_internal.operational_requests; d liveschool_internal.mark_disputes; a uuid:=auth.uid();
begin
 select * into o from liveschool_internal.operational_requests where id=p_id and kind='attendance_review' and decision is null for update;
 if not found then return false;end if;
 select * into strict d from liveschool_internal.mark_disputes where request=p_id and escalated is null for update;
 if p_action='escalate' and o.student=a and liveschool_internal.messaging_active(a,array['student']) and o.teacher_note is not null then
 update liveschool_internal.mark_disputes set escalated=clock_timestamp() where request=p_id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',o.id::text,o.id from public.account_roles where role_code='admin'
 and liveschool_internal.messaging_active(user_id,array['admin']) on conflict do nothing;
 return true;
 end if;
 if o.teacher_note is not null or p_reason is null or length(trim(p_reason)) not between 1 and 500 or p_action is null or p_action not in('correct','reject')
 or not exists(select from public.class_sessions s where s.id=o.resource and liveschool_internal.executor_for(s.id,s.teacher_id)=a
 and liveschool_internal.teaches_member(a,coalesce(s.group_id,s.remedial_class_id),o.student)) then return false;end if;
 if p_action='correct' then
 if not exists(select from public.session_attendance where session_id=o.resource and student_id=o.student and marked_at=d.observed)
 or not coalesce(public.teacher_review_mark(o.resource,o.student,d.desired,d.original,p_reason),false) then return false;end if;
 update liveschool_internal.operational_requests set reviewer=a,reply=trim(p_reason),decision=true,reviewed=clock_timestamp() where id=o.id;
 else
 update liveschool_internal.operational_requests set recommended_by=a,teacher_note=trim(p_reason),recommended_at=clock_timestamp() where id=o.id;
 end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(o.student,'attendance_changed',o.id::text,o.resource);
 return true;
end $$;

create table liveschool_internal.recommendation_actions(
 id bigint generated always as identity primary key,request uuid references liveschool_internal.operational_requests not null,
 choice text not null, at timestamptz not null default clock_timestamp());
alter table liveschool_internal.recommendation_actions enable row level security;
revoke all on liveschool_internal.recommendation_actions from public,anon,authenticated;

create function liveschool_internal.apply_mark_decision(o liveschool_internal.operational_requests) returns void
language plpgsql security definer set search_path='' as $$
declare d liveschool_internal.mark_disputes;
begin
 select * into strict d from liveschool_internal.mark_disputes where request=o.id and escalated is not null for update;
 perform 1 from public.class_sessions where id=o.resource and status='completed' for update;
 if not found then raise exception 'session_changed'; end if;
 update public.session_attendance set status=d.desired,marked_by=auth.uid(),marked_at=clock_timestamp(),teacher_reviewed_at=clock_timestamp()
 where session_id=o.resource and student_id=o.student and marked_at=d.observed and status=d.original;
 if not found then raise exception 'mark_changed';end if;
 insert into public.session_attendance_events(session_id,student_id,previous_status,new_status,marked_by,marked_at,correction_reason)
 values(o.resource,o.student,d.original,d.desired,auth.uid(),clock_timestamp(),'Review '||o.id::text);
end $$;
revoke all on function liveschool_internal.apply_mark_decision(liveschool_internal.operational_requests) from public,anon,authenticated;

create function public.recommendation_choice(p_id uuid,p_action text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_action is null or p_action not in ('saved','declined','interested') or not coalesce(liveschool_internal.messaging_active(auth.uid(),array['student']),false)
 then return false;end if;
 perform 1 from liveschool_internal.operational_requests o where id=p_id and student=auth.uid() and decision and kind='recommend'
 and liveschool_internal.teaches_member(o.actor,o.resource,o.student) for update;
 if not found then return false;end if;
 insert into liveschool_internal.recommendation_actions(request,choice) values(p_id,p_action);
 return true;
end $$;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='submit_operation') is distinct from 'bbcf8c0457556c2ec9da3e202232f493' then raise exception 'definition drift';end if;end $$;
create table liveschool_internal.learner_changes(
 request uuid primary key,
 student uuid not null references public.profiles(user_id), prior_name text, new_name text not null,
 grade text not null references public.grades(id), school_year int not null check(school_year between 2000 and 2200),
 prior_version uuid references liveschool_internal.learner_changes, applied_at timestamptz, executed_by uuid references public.profiles(user_id));
alter table liveschool_internal.learner_changes enable row level security;
revoke all on liveschool_internal.learner_changes from public,anon,authenticated;

create function public.request_student_record(p_grade text,p_year int,p_name text,p_reason text,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); k uuid; previous liveschool_internal.learner_changes; label text; old_name text;
begin
 if not coalesce(liveschool_internal.messaging_active(a,array['student']),false) or p_name is null or length(trim(p_name)) not between 2 and 80
 or p_name~'[[:cntrl:]]' or nullif(trim(p_reason),'') is null or length(p_reason)>300
 or p_year is distinct from extract(year from now() at time zone 'Africa/Cairo')::int and p_year is distinct from extract(year from now() at time zone 'Africa/Cairo')::int-1 then return false;end if;
 select display_name into old_name from public.profiles where user_id=a for update;
 select * into previous from liveschool_internal.learner_changes where student=a and applied_at is not null order by applied_at desc limit 1;
 if previous.school_year is not null then p_year:=previous.school_year;end if;
 select name into label from public.grades where id=p_grade;
 if label is null then return false;end if;
 insert into liveschool_internal.operational_requests(actor,student,resource,kind,body,token)
 values(a,a,a,'learner_record',coalesce(old_name,'')||' ← '||trim(p_name)||' · '||coalesce((select name from public.grades where id=previous.grade),'—')||' ← '||label||' · '||p_year||E'\n'||trim(p_reason),p_token)
 on conflict do nothing returning id into k;
 if k is null then return false;end if;
 insert into liveschool_internal.learner_changes values(k,a,old_name,trim(p_name),p_grade,p_year,previous.request,null,null);
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
 and liveschool_internal.messaging_active(user_id,array['admin']) on conflict do nothing;
 return true;
end $$;
create function public.learner_record_options() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('grades',(select jsonb_agg(jsonb_build_object('id',id,'name',name) order by position) from public.grades),
 'current',(select jsonb_agg(jsonb_build_object('id',c.request,'name',p.display_name,'grade',c.grade,'year',c.school_year))
 from liveschool_internal.learner_changes c join public.profiles p on p.user_id=c.student
 where (c.student=auth.uid() or liveschool_internal.messaging_active(auth.uid(),array['admin']))
 and c.applied_at is not null and liveschool_internal.messaging_active(c.student,array['student'])
 and not exists(select from liveschool_internal.learner_changes newer where newer.prior_version=c.request and newer.applied_at is not null)))
 where liveschool_internal.messaging_active(auth.uid(),array['admin','student'])
$$;
create function public.progress_learner(p_current uuid,p_grade text,p_year int) returns boolean
language plpgsql security definer set search_path='' as $$
declare x liveschool_internal.learner_changes; k uuid; nm text;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then return false;end if;
 select * into x from liveschool_internal.learner_changes where request=p_current and applied_at is not null for update;
 if not found or x.school_year+1<>p_year or p_year>extract(year from now() at time zone 'Africa/Cairo')+1
 or not coalesce(liveschool_internal.messaging_active(x.student,array['student']),false) then return false;end if;
 select display_name into nm from public.profiles where user_id=x.student for update;
 if exists(select from liveschool_internal.learner_changes where prior_version=x.request and applied_at is not null) then
 return exists(select from liveschool_internal.learner_changes where prior_version=x.request and applied_at is not null and grade=p_grade and school_year=p_year);end if;
 if nm is distinct from x.new_name or not exists(select from public.grades where id=p_grade) then return false;end if;
 if exists(select from liveschool_internal.operational_requests where student=x.student and kind='learner_record' and reviewed is null) then return false;end if;
 k:=gen_random_uuid();
 insert into liveschool_internal.learner_changes values(k,x.student,nm,nm,p_grade,p_year,x.request,clock_timestamp(),auth.uid());
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id) values(x.student,'academic_update',k::text,x.student);
 return true;
end $$;

create function liveschool_internal.apply_student_record(o liveschool_internal.operational_requests) returns void
language plpgsql security definer set search_path='' as $$
declare x liveschool_internal.learner_changes; old_name text;
begin
 select display_name into strict old_name from public.profiles where user_id=o.student for update;
 select * into strict x from liveschool_internal.learner_changes where request=o.id and student=o.student and applied_at is null for update;
 if old_name is distinct from x.prior_name or not coalesce(liveschool_internal.messaging_active(o.student,array['student']),false)
 or exists(select from public.account_roles where user_id=o.student and role_code<>'student')
 or (select request from liveschool_internal.learner_changes where student=o.student and applied_at is not null order by applied_at desc limit 1) is distinct from x.prior_version
 then raise exception 'student_record_changed';end if;
 update public.profiles set display_name=x.new_name where user_id=o.student;
 update liveschool_internal.learner_changes set applied_at=clock_timestamp(),executed_by=auth.uid() where request=o.id;
end $$;
revoke all on function liveschool_internal.apply_student_record(liveschool_internal.operational_requests) from public,anon,authenticated;
revoke all on function public.learner_record_options(),public.request_student_record(text,int,text,text,uuid),public.progress_learner(uuid,text,int) from public,anon;
grant execute on function public.learner_record_options(),public.request_student_record(text,int,text,text,uuid),public.progress_learner(uuid,text,int) to authenticated;
create or replace function public.submit_operation(p_kind text,p_resource uuid,p_student uuid,p_body text,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); k uuid; excluded uuid[]:='{}';
begin
 if p_kind is null or p_resource is null or p_token is null or p_body is null or length(trim(p_body)) not between 1 and 1000 then return false; end if;
 if p_kind='parent_review' then
   if p_student is null or p_resource<>p_student or actor_id=p_student or not coalesce(
     liveschool_internal.messaging_active(actor_id,array['parent']) and liveschool_internal.family_scope(actor_id,p_student),false) then return false; end if;
 elsif p_kind='excuse' then
   if not coalesce(liveschool_internal.family_scope(actor_id,p_student),false)
    or not exists(select from public.session_attendance m join public.class_sessions s on s.id=m.session_id
      join public.session_roster_entries r using(session_id,student_id)
      where m.session_id=p_resource and m.student_id=p_student and m.status='absent' and s.status='completed'
       and (r.enrolled_at is null or r.enrolled_at<=s.starts_at)) then return false; end if;
 elsif not (p_kind='inquiry' and liveschool_internal.final_account()) and not coalesce(liveschool_internal.messaging_active(actor_id,array['teacher']),false) then return false;
 elsif p_kind='complaint' then
   select array_remove(array[assigned_staff_id,escalated_manager_id],null) into excluded
   from public.support_requests where id=p_resource and requester_id=actor_id and assigned_staff_id is not null for share;
   if not found or p_student is not null then return false; end if;
 elsif p_kind='termination' then
   if p_resource<>actor_id or p_student is not null then return false; end if;
 elsif p_kind='inquiry' then
   if p_student is not null or not exists(select from finance.earnings where id=p_resource and teacher=actor_id) then return false; end if;
 elsif p_kind in ('internal','shared','report','recommend') then
   if not coalesce(liveschool_internal.teaches_member(actor_id,p_resource,p_student),false) then return false; end if;
 else return false; end if;
 insert into liveschool_internal.operational_requests(actor,kind,resource,student,body,token,excluded_staff)
 values(actor_id,p_kind,p_resource,p_student,trim(p_body),p_token,excluded) on conflict do nothing returning id into k;
 if not found then return exists(select from liveschool_internal.operational_requests where actor=actor_id and token=p_token
 and kind=p_kind and resource=p_resource and student is not distinct from p_student and body=trim(p_body)); end if;
 if p_kind<>'internal' then
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
   select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
   and user_id<>actor_id and not (user_id=any(excluded)) and liveschool_internal.has_active_role(user_id,array['admin']) on conflict do nothing;
 end if;
 return true;
end $$;
do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='decide_operation') is distinct from 'd812d825b81749b4aa3fd4f947f772be' then raise exception 'definition drift';end if;end $$;
create or replace function public.decide_operation(p_id uuid,p_accept boolean,p_reply text) returns boolean
language plpgsql security definer set search_path='' as $$
declare o liveschool_internal.operational_requests; a uuid:=auth.uid(); stamp timestamptz:=clock_timestamp();
begin
 if not coalesce(liveschool_internal.has_active_role(a,array['admin']),false) or p_accept is null
 or p_reply is null or length(trim(p_reply)) not between 1 and 500 then return false; end if;
 select * into o from liveschool_internal.operational_requests where id=p_id and actor<>a and reviewed is null
 and kind<>'internal' and not (a=any(excluded_staff)) for update;
 if not found then return false; end if;
 if o.kind='excuse' and (o.teacher_note is null or o.recommended_by=a) then return false; end if;
 if o.kind='parent_review' and not coalesce(liveschool_internal.family_scope(o.actor,o.student),false) then return false; end if;
 if p_accept and o.kind='learner_record' then
   perform liveschool_internal.apply_student_record(o);
 elsif o.kind='attendance_review' then
   if a=o.recommended_by or not exists(select from liveschool_internal.mark_disputes where request=o.id and escalated is not null) then return false;end if;
   if p_accept then perform liveschool_internal.apply_mark_decision(o); end if;
 elsif p_accept and o.kind='transfer' then
   perform liveschool_internal.execute_transfer(o.id,o.student);
 elsif p_accept and o.kind='excuse' then
   perform 1 from public.class_sessions where id=o.resource and status='completed' for update;
   if not found or not coalesce(liveschool_internal.family_scope(o.actor,o.student),false) then return false; end if;
   update public.session_attendance set status='excused',marked_by=a,marked_at=stamp,teacher_reviewed_at=stamp
    where session_id=o.resource and student_id=o.student and status='absent';
   if not found then return false; end if;
   insert into public.session_attendance_events(session_id,student_id,previous_status,new_status,marked_by,marked_at,correction_reason)
    values(o.resource,o.student,'absent','excused',a,stamp,'Approved excuse '||o.id::text);
 elsif p_accept and o.kind='termination' then
   perform 1 from public.profiles where user_id=o.actor for update;
   if exists(select from jsonb_each_text(liveschool_internal.teacher_obligations(o.actor)) where key<>'unpaid' and value::bigint>0)
    or exists(select from public.courses c where c.teacher_id=o.actor)
    or exists(select from public.account_roles where user_id=o.actor and role_code<>'teacher')
    or not liveschool_internal.messaging_active(o.actor,array['teacher']) then return false; end if;
   insert into liveschool_internal.teacher_departures(teacher,request_id) values(o.actor,o.id);
   delete from public.account_roles where user_id=o.actor and role_code='teacher';
   if not found then raise exception 'Concurrent role change'; end if;
 elsif p_accept and o.kind in ('shared','report','recommend') then
   if not coalesce(liveschool_internal.teaches_member(o.actor,o.resource,o.student),false) then return false; end if;
 end if;
 update liveschool_internal.operational_requests set reviewer=a,reply=trim(p_reply),decision=p_accept,reviewed=stamp where id=o.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(o.actor,case when o.kind='attendance_review' then 'attendance_changed' when o.kind='shared' then 'operation_report' else 'operation_'||o.kind end,o.id::text,o.resource) on conflict do nothing;
 if p_accept and o.kind in ('shared','report','recommend','excuse') then
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
   select recipient,case when o.kind='excuse' then 'attendance_changed' else 'academic_update' end,o.id::text,o.student
    from (select o.student recipient union select guardian_id from public.guardian_links where student_id=o.student) q
    where recipient<>o.actor and liveschool_internal.family_scope(recipient,o.student) on conflict do nothing;
 end if;
 return true;
end $$;
do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='operation_history') is distinct from 'c7bdcf7c97f762636f719472fcec8c65' then raise exception 'definition drift';end if;end $$;
create or replace function public.operation_history(p_view text,p_student uuid default null,p_resource uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'kind',o.kind,'at',o.submitted,'body',o.body,
 'decision',o.decision,'reply',case when p_view<>'family' or o.kind in ('excuse','parent_review') then o.reply end,
 'recommendation',case when p_view in ('admin','executor','self') then o.teacher_note end,
 'actor',p.display_name,'learner',l.display_name,'reviewed',o.reviewed,
 'obligations',case when o.kind='termination' then liveschool_internal.teacher_obligations(o.actor) end,
 'original',d.original,'desired',d.desired,'escalated',d.escalated,
 'canChoose',o.kind='recommend' and o.student=auth.uid(),'choice',case when o.kind='recommend' and o.student=auth.uid() then
 (select choice from liveschool_internal.recommendation_actions where request=o.id order by id desc limit 1) end,
 'title',case when o.kind in ('excuse','attendance_review') then (select title from public.class_sessions where id=o.resource)
 when o.kind='complaint' then (select title from public.support_requests where id=o.resource)
 when o.kind='inquiry' then (select coalesce(s.title,c.title) from finance.earnings e join finance.agreements a on a.id=e.agreement
 join public.courses c on a.course=c.id left join public.class_sessions s on s.id=e.session_id where e.id=o.resource)
 else coalesce((select name from public.learning_groups where id=o.resource),(select name from public.remedial_classes where id=o.resource)) end)
 order by o.submitted desc,o.id),'[]'::jsonb)
 from liveschool_internal.operational_requests o join public.profiles p on p.user_id=o.actor
 left join public.profiles l on l.user_id=o.student
 left join liveschool_internal.mark_disputes d on d.request=o.id
 where case p_view
 when 'admin' then liveschool_internal.has_active_role(auth.uid(),array['admin']) and o.kind<>'internal' and (o.kind<>'attendance_review' or d.escalated is not null)
 and not (auth.uid()=any(o.excluded_staff))
 when 'self' then o.actor=auth.uid() and o.kind in ('transfer','attendance_review','learner_record') and liveschool_internal.messaging_active(auth.uid(),array['student'])
 when 'executor' then o.kind in ('excuse','attendance_review') and o.resource=p_resource and liveschool_internal.messaging_active(auth.uid(),array['teacher'])
 and exists(select from public.class_sessions s where s.id=o.resource and liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid()
 and liveschool_internal.teaches_member(auth.uid(),coalesce(s.group_id,s.remedial_class_id),o.student))
 when 'teacher' then o.actor=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']) and
 ((o.kind in ('termination','inquiry','complaint') and p_resource is null) or
 (o.kind in ('internal','shared','report','recommend') and o.resource=p_resource and liveschool_internal.teaches_member(o.actor,o.resource,o.student)))
 when 'family' then o.student=p_student and liveschool_internal.family_scope(auth.uid(),p_student) and
 ((o.kind='parent_review' and o.actor=auth.uid()) or o.kind='excuse' or ((o.kind in ('shared','report','recommend') and o.decision is true)
 and liveschool_internal.teaches_member(o.actor,o.resource,o.student)))
 else false end
$$;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='finance'::regnamespace and proname='release_refunded_seat') is distinct from '36956837fd219c237dd166acf8339e2a' then raise exception 'definition drift'; end if;end $$;
create or replace function finance.release_refunded_seat() returns trigger
language plpgsql security definer set search_path='' as $$
<<release_refunded_seat>>
declare joined timestamptz;
begin
 if new.group_id is null or not exists(select from finance.orders o where o.id=new.order_id and o.payable_minor>0
 and o.payable_minor=(select -sum(amount_minor) from finance.postings where order_id=o.id and kind='refund'))
 then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.student::text||':'||new.group_id::text,0));
 select m.enrolled_at into joined from public.group_members m where m.student_id=new.student and m.group_id=new.group_id for update;
 if not found then return new; end if;
 if not exists(select from finance.issued_seats i join finance.group_allocations a using(order_id)
 join finance.orders o on o.id=i.order_id where o.student=new.student and a.group_id=new.group_id and i.enrolled_at=joined) and not exists(select from liveschool_internal.transfers where item=new.order_id and destination=new.group_id and moved=release_refunded_seat.joined)
 then
   perform finance.log('refund_membership_review',new.order_id,null,to_jsonb(new.group_id),'Independent or historic membership');
   return new;
 end if;
 if exists(select from finance.entitlements e where e.student=new.student and e.group_id=new.group_id
 and e.order_id<>new.order_id and e.revoked_at is null and e.grace_ends_at>clock_timestamp()) then return new; end if;
 delete from public.group_members where student_id=new.student and group_id=new.group_id and enrolled_at=joined;
 perform finance.log('refunded_seat_released',new.order_id,to_jsonb(new.group_id),null,'Confirmed full refund');
 return new;
end $$;
revoke all on function public.student_group_choices(),public.request_group_change(uuid,uuid,uuid,text),public.object_to_mark(uuid,text,text,uuid),public.review_mark_dispute(uuid,text,text),public.recommendation_choice(uuid,text) from public,anon;
grant execute on function public.student_group_choices(),public.request_group_change(uuid,uuid,uuid,text),public.object_to_mark(uuid,text,text,uuid),public.review_mark_dispute(uuid,text,text),public.recommendation_choice(uuid,text) to authenticated;
create function public.learner_periods(p_student uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.period desc,q.title),'[]'::jsonb)
 from (
 select to_char(s.starts_at at time zone 'Africa/Cairo','YYYY-MM') period,
 coalesce(g.id,r.id) service,coalesce(g.name,r.name) title,
 count(*) filter(where m.teacher_reviewed_at is not null and m.status='present') present,
 count(*) filter(where m.teacher_reviewed_at is not null and m.status='late') late,
 count(*) filter(where m.teacher_reviewed_at is not null and m.status='absent') absent,
 count(*) filter(where m.status='excused') excused,
 count(*) filter(where m.teacher_reviewed_at is null and m.status is distinct from 'excused') pending
 from public.session_roster_entries e join public.class_sessions s on s.id=e.session_id
 left join public.learning_groups g on g.id=s.group_id
 left join public.remedial_classes r on r.id=s.remedial_class_id
 left join public.session_attendance m on m.session_id=e.session_id and m.student_id=e.student_id
 where e.student_id=p_student and liveschool_internal.family_scope(auth.uid(),p_student)
 and s.status='completed' and (e.enrolled_at is null or e.enrolled_at<=s.starts_at)
 and coalesce(g.id,r.id) is not null group by 1,2,3) q
$$;
revoke all on function public.learner_periods(uuid) from public,anon;
grant execute on function public.learner_periods(uuid) to authenticated;
commit;
