begin;
set local lock_timeout='5s';
alter table public.session_attendance drop constraint if exists session_attendance_status_check,
 add constraint session_attendance_status_check check(status in ('present','absent','late','excused'));
alter table public.session_attendance_events drop constraint if exists session_attendance_events_previous_status_check,
 drop constraint if exists session_attendance_events_new_status_check,
 add constraint session_attendance_events_previous_status_check check(previous_status in ('present','absent','late','excused')),
 add constraint session_attendance_events_new_status_check check(new_status in ('present','absent','late','excused'));

create table liveschool_internal.operational_requests(
 id uuid primary key default gen_random_uuid(), actor uuid not null references public.profiles(user_id),
 kind text not null check(kind in ('excuse','inquiry','termination','recommend','report','internal','shared','complaint')),
 excluded_staff uuid[] not null default '{}',
 resource uuid not null, student uuid references public.profiles(user_id), body text not null check(length(trim(body)) between 1 and 1000),
 submitted timestamptz not null default clock_timestamp(), decision boolean, reply text, reviewer uuid references public.profiles(user_id),
 reviewed timestamptz, token uuid not null, unique(actor,token),
 check(reviewer is distinct from actor),check(num_nonnulls(decision,reply,reviewer,reviewed) in (0,4)));
create unique index one_pending_operation on liveschool_internal.operational_requests(kind,resource,coalesce(student,actor))
 where reviewed is null and kind not in ('internal','shared');
create index operation_student on liveschool_internal.operational_requests(student,submitted desc);
create index operation_admin on liveschool_internal.operational_requests(submitted desc) where reviewed is null;
alter table liveschool_internal.operational_requests enable row level security;
revoke all on liveschool_internal.operational_requests from public,authenticated,anon;
create function liveschool_internal.teaches_member(p_user uuid,p_service uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select liveschool_internal.messaging_active(p_user,array['teacher']) and (
 exists(select from public.learning_groups g join public.group_members m on m.group_id=g.id
 where g.id=p_service and g.active and g.teacher_id=p_user and m.student_id=p_student)
 or exists(select from public.remedial_classes c join public.remedial_memberships m on m.class_id=c.id
 where c.id=p_service and c.status in ('scheduled','active','completed') and c.teacher_id=p_user
 and m.student_id=p_student and m.removed_at is null))
$$;
create function liveschool_internal.family_scope(p_user uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select liveschool_internal.messaging_active(p_student,array['student']) and (p_student=p_user or (
 liveschool_internal.messaging_active(p_user,array['parent']) and exists(select from public.guardian_links
 where guardian_id=p_user and student_id=p_student)))
$$;
revoke all on function liveschool_internal.teaches_member(uuid,uuid,uuid),liveschool_internal.family_scope(uuid,uuid) from public,anon,authenticated;

create function public.submit_operation(p_kind text,p_resource uuid,p_student uuid,p_body text,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); k uuid; excluded uuid[]:='{}';
begin
 if p_kind is null or p_resource is null or p_token is null or p_body is null or length(trim(p_body)) not between 1 and 1000 then return false; end if;
 if p_kind='excuse' then
   if not coalesce(liveschool_internal.family_scope(actor_id,p_student),false)
    or not exists(select from public.session_attendance m join public.class_sessions s on s.id=m.session_id
      join public.session_roster_entries r using(session_id,student_id)
      where m.session_id=p_resource and m.student_id=p_student and m.status='absent' and s.status='completed'
       and (r.enrolled_at is null or r.enrolled_at<=s.starts_at)) then return false; end if;
 elsif not coalesce(liveschool_internal.messaging_active(actor_id,array['teacher']),false) then return false;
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
 if p_kind='shared' then
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
   select recipient,'academic_update',k::text,p_student from
    (select p_student recipient union select guardian_id from public.guardian_links where student_id=p_student) q
    where liveschool_internal.family_scope(recipient,p_student) on conflict do nothing;
 elsif p_kind<>'internal' then
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
   select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
   and user_id<>actor_id and not (user_id=any(excluded)) and liveschool_internal.has_active_role(user_id,array['admin']) on conflict do nothing;
 end if;
 return true;
end $$;

create function liveschool_internal.teacher_obligations(p_teacher uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'sessions',(select count(*) from public.class_sessions s where status='scheduled' and
   liveschool_internal.executor_for(s.id,s.teacher_id)=p_teacher),
  'groups',(select count(*) from public.learning_groups where teacher_id=p_teacher and active),
  'classes',(select count(*) from public.remedial_classes where teacher_id=p_teacher and status in ('scheduled','active')),
  'unpaid',(select count(*) from finance.earnings e where e.teacher=p_teacher
    and not exists(select from finance.payouts p where p.earning=e.id and p.settled_at is not null)))
$$;
revoke all on function liveschool_internal.teacher_obligations(uuid) from public,anon,authenticated;

create function public.operation_history(p_view text,p_student uuid default null,p_resource uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'kind',o.kind,'at',o.submitted,'body',o.body,
 'decision',o.decision,'reply',case when p_view<>'family' or o.kind='excuse' then o.reply end,
 'actor',p.display_name,'learner',l.display_name,'reviewed',o.reviewed,
 'obligations',case when o.kind='termination' then liveschool_internal.teacher_obligations(o.actor) end,
 'title',case when o.kind='excuse' then (select title from public.class_sessions where id=o.resource)
 when o.kind='complaint' then (select title from public.support_requests where id=o.resource)
 when o.kind='inquiry' then (select coalesce(s.title,c.title) from finance.earnings e join finance.agreements a on a.id=e.agreement
 join public.courses c on a.course=c.id left join public.class_sessions s on s.id=e.session_id where e.id=o.resource)
 else coalesce((select name from public.learning_groups where id=o.resource),(select name from public.remedial_classes where id=o.resource)) end)
 order by o.submitted desc,o.id),'[]'::jsonb)
 from liveschool_internal.operational_requests o join public.profiles p on p.user_id=o.actor
 left join public.profiles l on l.user_id=o.student
 where case p_view
 when 'admin' then liveschool_internal.has_active_role(auth.uid(),array['admin']) and o.kind not in ('internal','shared')
 and not (auth.uid()=any(o.excluded_staff))
 when 'teacher' then o.actor=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']) and
 ((o.kind in ('termination','inquiry','complaint') and p_resource is null) or
 (o.kind in ('internal','shared','report','recommend') and o.resource=p_resource and liveschool_internal.teaches_member(o.actor,o.resource,o.student)))
 when 'family' then o.student=p_student and liveschool_internal.family_scope(auth.uid(),p_student) and
 (o.kind='excuse' or ((o.kind='shared' or (o.kind in ('report','recommend') and o.decision is true))
 and liveschool_internal.teaches_member(o.actor,o.resource,o.student)))
 else false end
$$;

create function public.decide_operation(p_id uuid,p_accept boolean,p_reply text) returns boolean
language plpgsql security definer set search_path='' as $$
declare o liveschool_internal.operational_requests; a uuid:=auth.uid(); stamp timestamptz:=clock_timestamp();
begin
 if not coalesce(liveschool_internal.has_active_role(a,array['admin']),false) or p_accept is null
 or p_reply is null or length(trim(p_reply)) not between 1 and 500 then return false; end if;
 select * into o from liveschool_internal.operational_requests where id=p_id and actor<>a and reviewed is null
 and kind not in ('internal','shared') and not (a=any(excluded_staff)) for update;
 if not found then return false; end if;
 if p_accept and o.kind='excuse' then
   perform 1 from public.class_sessions where id=o.resource and status='completed' for update;
   if not found or not coalesce(liveschool_internal.family_scope(o.actor,o.student),false) then return false; end if;
   update public.session_attendance set status='excused',marked_by=a,marked_at=stamp,teacher_reviewed_at=stamp
    where session_id=o.resource and student_id=o.student and status='absent';
   if not found then return false; end if;
   insert into public.session_attendance_events(session_id,student_id,previous_status,new_status,marked_by,marked_at,correction_reason)
    values(o.resource,o.student,'absent','excused',a,stamp,'Approved excuse '||o.id::text);
 elsif p_accept and o.kind='termination' then
   perform 1 from public.profiles where user_id=o.actor for update;
   if exists(select from jsonb_each_text(liveschool_internal.teacher_obligations(o.actor)) where value::bigint>0) then return false; end if;
 elsif p_accept and o.kind in ('report','recommend') then
   if not coalesce(liveschool_internal.teaches_member(o.actor,o.resource,o.student),false) then return false; end if;
 end if;
 update liveschool_internal.operational_requests set reviewer=a,reply=trim(p_reply),decision=p_accept,reviewed=stamp where id=o.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(o.actor,'operation_'||o.kind,o.id::text,o.resource) on conflict do nothing;
 if p_accept and o.kind in ('report','recommend','excuse') then
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
   select recipient,case when o.kind='excuse' then 'attendance_changed' else 'academic_update' end,o.id::text,o.student
    from (select o.student recipient union select guardian_id from public.guardian_links where student_id=o.student) q
    where recipient<>o.actor and liveschool_internal.family_scope(recipient,o.student) on conflict do nothing;
 end if;
 return true;
end $$;
revoke all on function public.submit_operation(text,uuid,uuid,text,uuid),public.operation_history(text,uuid,uuid),public.decide_operation(uuid,boolean,text) from public,anon;
grant execute on function public.submit_operation(text,uuid,uuid,text,uuid),public.operation_history(text,uuid,uuid),public.decide_operation(uuid,boolean,text) to authenticated;
create table liveschool_internal.followup_rules(
 id bigint generated always as identity primary key,
 attendance int check(attendance between 0 and 100), homework int check(homework between 0 and 100),
 exam int check(exam between 0 and 100), actor uuid not null, created_at timestamptz not null default clock_timestamp());
alter table liveschool_internal.followup_rules enable row level security;
revoke all on liveschool_internal.followup_rules from public,anon,authenticated;
create trigger immutable_followup_rules before update or delete on liveschool_internal.followup_rules for each row execute function finance.immutable();
create function public.followup_rules(p_save boolean default false,p_attendance int default null,p_homework int default null,p_exam int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher','admin']),false) then return null; end if;
 if p_save then
  if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']),false) then return null; end if;
  insert into liveschool_internal.followup_rules(attendance,homework,exam,actor) values(p_attendance,p_homework,p_exam,auth.uid());
 end if;
 return coalesce((select jsonb_build_object('attendance',attendance,'homework',homework,'exam',exam,'version',id)
 from liveschool_internal.followup_rules order by id desc limit 1),'{}'::jsonb);
end $$;
revoke all on function public.followup_rules(boolean,int,int,int) from public,anon;
grant execute on function public.followup_rules(boolean,int,int,int) to authenticated;
commit;
