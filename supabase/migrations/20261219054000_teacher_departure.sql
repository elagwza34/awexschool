begin;
set local lock_timeout='4s';
create table liveschool_internal.teacher_departures(
 teacher uuid primary key references public.profiles(user_id),
 request_id uuid unique not null references liveschool_internal.operational_requests(id),
 effective_at timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.teacher_departures enable row level security;
revoke all on liveschool_internal.teacher_departures from public,anon,authenticated;
create function liveschool_internal.require_reappointment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.profiles where user_id=new.user_id for update;
 if exists(select from liveschool_internal.teacher_departures where teacher=new.user_id) then
   raise exception 'Reappointment review required';
 end if;
 return new;
end $$;
revoke all on function liveschool_internal.require_reappointment() from public,anon,authenticated;
create trigger require_reappointment before insert or update on public.account_roles
 for each row execute function liveschool_internal.require_reappointment();

create function liveschool_internal.final_account() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from liveschool_internal.teacher_departures d join public.profiles p on p.user_id=d.teacher
 join auth.users u on u.id=d.teacher where d.teacher=auth.uid() and p.status='active' and u.email_confirmed_at is not null
 and not exists(select from public.account_roles where user_id=d.teacher))
$$;
revoke all on function liveschool_internal.final_account() from public,anon,authenticated;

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
   if exists(select from jsonb_each_text(liveschool_internal.teacher_obligations(o.actor)) where key<>'unpaid' and value::bigint>0)
    or exists(select from public.courses c where c.teacher_id=o.actor)
    or exists(select from public.account_roles where user_id=o.actor and role_code<>'teacher')
    or not liveschool_internal.messaging_active(o.actor,array['teacher']) then return false; end if;
   insert into liveschool_internal.teacher_departures(teacher,request_id) values(o.actor,o.id);
   delete from public.account_roles where user_id=o.actor and role_code='teacher';
   if not found then raise exception 'Concurrent role change'; end if;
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

create function public.final_teacher_statement() returns jsonb
language sql stable security definer set search_path='' as $$
 select case when liveschool_internal.final_account() then jsonb_build_object(
 'items',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'gross',e.amount_minor::text,
 'paid',p.settled_at,'approved',e.approved_at,'replies',coalesce((select jsonb_agg(o.reply order by o.reviewed)
 from liveschool_internal.operational_requests o where o.actor=auth.uid() and o.kind='inquiry'
 and o.resource=e.id and o.reviewed is not null),'[]'::jsonb)) order by e.id)
 from finance.earnings e left join finance.payouts p on p.earning=e.id where e.teacher=auth.uid()),'[]'::jsonb)) end
$$;
revoke all on function public.final_teacher_statement() from public,anon;
grant execute on function public.final_teacher_statement() to authenticated;
commit;
