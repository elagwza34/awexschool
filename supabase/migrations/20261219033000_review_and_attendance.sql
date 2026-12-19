begin;
set local lock_timeout='4s';
alter table liveschool_internal.operational_requests drop constraint operational_requests_kind_check,
 add check(kind in ('excuse','inquiry','termination','recommend','report','internal','shared','complaint','parent_review')),
 add teacher_note text,add recommended_by uuid references public.profiles(user_id),add recommended_at timestamptz;
create function public.recommend_excuse(p_id uuid,p_note text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update liveschool_internal.operational_requests o set teacher_note=trim(p_note),recommended_by=auth.uid(),recommended_at=clock_timestamp()
 from public.class_sessions s where o.id=p_id and o.kind='excuse' and o.teacher_note is null and o.reviewed is null
 and o.actor<>auth.uid() and length(trim(p_note)) between 1 and 500 and o.resource=s.id
 and liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid()
 and liveschool_internal.teaches_member(auth.uid(),coalesce(s.group_id,s.remedial_class_id),o.student);
 return found;
end $$;
revoke all on function public.recommend_excuse(uuid,text) from public,anon;
grant execute on function public.recommend_excuse(uuid,text) to authenticated;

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

create or replace function public.operation_history(p_view text,p_student uuid default null,p_resource uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'kind',o.kind,'at',o.submitted,'body',o.body,
 'decision',o.decision,'reply',case when p_view<>'family' or o.kind in ('excuse','parent_review') then o.reply end,
 'recommendation',case when p_view in ('admin','executor') then o.teacher_note end,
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
 when 'executor' then o.kind='excuse' and o.resource=p_resource and liveschool_internal.messaging_active(auth.uid(),array['teacher'])
 and exists(select from public.class_sessions s where s.id=o.resource and liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid()
 and liveschool_internal.teaches_member(auth.uid(),coalesce(s.group_id,s.remedial_class_id),o.student))
 when 'teacher' then o.actor=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']) and
 ((o.kind in ('termination','inquiry','complaint') and p_resource is null) or
 (o.kind in ('internal','shared','report','recommend') and o.resource=p_resource and liveschool_internal.teaches_member(o.actor,o.resource,o.student)))
 when 'family' then o.student=p_student and liveschool_internal.family_scope(auth.uid(),p_student) and
 ((o.kind='parent_review' and o.actor=auth.uid()) or o.kind='excuse' or ((o.kind='shared' or (o.kind in ('report','recommend') and o.decision is true))
 and liveschool_internal.teaches_member(o.actor,o.resource,o.student)))
 else false end
$$;

create or replace function public.decide_operation(p_id uuid,p_accept boolean,p_reply text) returns boolean
language plpgsql security definer set search_path='' as $$
declare o liveschool_internal.operational_requests; a uuid:=auth.uid(); stamp timestamptz:=clock_timestamp();
begin
 if not coalesce(liveschool_internal.has_active_role(a,array['admin']),false) or p_accept is null
 or p_reply is null or length(trim(p_reply)) not between 1 and 500 then return false; end if;
 select * into o from liveschool_internal.operational_requests where id=p_id and actor<>a and reviewed is null
 and kind not in ('internal','shared') and not (a=any(excluded_staff)) for update;
 if not found then return false; end if;
 if o.kind='excuse' and (o.teacher_note is null or o.recommended_by=a) then return false; end if;
 if o.kind='parent_review' and not coalesce(liveschool_internal.family_scope(o.actor,o.student),false) then return false; end if;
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

create or replace function public.run_service_deadlines() returns int language plpgsql security definer set search_path='' as $$
declare row_data record; manager uuid; n int:=0;
begin
 for row_data in select r.id,r.status,r.requester_id,r.assigned_staff_id from public.support_requests r
 join liveschool_internal.support_clock c on c.ticket=r.id
 where c.closed_at is null and ((r.status='resolved' and c.close_at<=now() and not exists(select from liveschool_internal.operational_requests o where o.kind='complaint' and o.resource=r.id)) or
 (r.status<>'resolved' and r.escalated_manager_id is null and c.escalated_at is null and c.escalate_at<=now()))
 order by coalesce(c.close_at,c.escalate_at),r.id limit 100 for update of r,c skip locked loop
 if row_data.status='resolved' then
 update liveschool_internal.support_clock set closed_at=clock_timestamp() where ticket=row_data.id;
 insert into liveschool_internal.support_log(ticket,event) values(row_data.id,'timeout');
 else
 select user_id into manager from public.account_roles where role_code='manager' and user_id<>row_data.requester_id
 and user_id is distinct from row_data.assigned_staff_id and liveschool_internal.messaging_active(user_id,array['manager'])
 order by user_id limit 1;
 if not found then continue; end if;
 update public.support_requests set escalated_manager_id=manager where id=row_data.id;
 update liveschool_internal.support_clock set escalated_at=clock_timestamp() where ticket=row_data.id;
 insert into liveschool_internal.support_log(ticket,event,info) values(row_data.id,'escalated',to_jsonb(manager));
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(manager,'support_reply','sla:'||row_data.id,row_data.id) on conflict do nothing;
 end if;
 n:=n+1;
 end loop;
 return n;
end $$;

create table liveschool_internal.required_time(
 session_id uuid primary key references public.class_sessions, educational tstzmultirange not null,
 actor uuid not null references public.profiles(user_id),reason text not null, created timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.required_time enable row level security;
revoke all on liveschool_internal.required_time from anon,public,authenticated;
create function public.document_instruction(p_session uuid,p_start timestamptz,p_end timestamptz,p_outages jsonb,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; spans tstzmultirange; exclusions tstzmultirange;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) or
 p_start is null or p_end is null or p_start>=p_end or coalesce(length(trim(p_reason)),0) not between 1 and 500 then return false; end if;
 select * into s from public.class_sessions where id=p_session and status='completed' for update;
 if not found or liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid() or p_start<s.starts_at or p_end>s.ends_at
 or exists(select from public.session_attendance where session_id=p_session and teacher_reviewed_at is not null) then return false; end if;
 if jsonb_typeof(p_outages) is distinct from 'array' then return false; end if;
 if exists(select from jsonb_to_recordset(p_outages) x(begins timestamptz,ends timestamptz)
 where x.begins is null or x.ends is null or x.begins>=x.ends or x.begins<p_start or x.ends>p_end)
 then return false; end if;
 select range_agg(tstzrange(x.begins,x.ends)) into exclusions from jsonb_to_recordset(p_outages) x(begins timestamptz,ends timestamptz);
 spans:=tstzmultirange(tstzrange(p_start,p_end))-coalesce(exclusions,'{}'::tstzmultirange);
 if isempty(spans) then return false; end if;
 insert into liveschool_internal.required_time(session_id,educational,actor,reason) values(p_session,spans,auth.uid(),trim(p_reason)) on conflict do nothing;
 return found;
end $$;
revoke all on function public.document_instruction(uuid,timestamptz,timestamptz,jsonb,text) from anon,public;
grant execute on function public.document_instruction(uuid,timestamptz,timestamptz,jsonb,text) to authenticated;

create or replace function liveschool_internal.connection(p_session uuid,p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with lesson as (
 select coalesce(t.educational,tstzmultirange(tstzrange(s.starts_at,s.ends_at))) required,a.minimum,a.grace
 from public.class_sessions s join liveschool_internal.mark_rules a on a.id=s.mark_rule
 left join liveschool_internal.required_time t on t.session_id=s.id where s.id=p_session and s.status='completed'
 ), attendance as (
 select range_agg(tstzrange(arrival,departure)) spans from liveschool_internal.presence
 where session_id=p_session and participant=p_user
 ), results as (
 select minimum,grace,lower(required) starts,(select sum(upper(w)-lower(w)) from unnest(required) w) expected,
 (select sum(upper(w)-lower(w)) from unnest(required*spans) w) duration,lower(required*spans) first_seen
 from lesson,attendance)
 select jsonb_build_object('seconds',floor(extract(epoch from duration)),'suggestion',
 case when duration is null then null when duration*100<expected*minimum then 'absent'
 when first_seen>starts+make_interval(mins=>grace) then 'late' else 'present' end,
 'reason',case when duration*100<expected*minimum then 'insufficient_duration' end) from results
$$;
commit;
