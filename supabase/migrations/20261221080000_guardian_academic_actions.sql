begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- Use the original request queue and decision handlers. Keep the actor distinct from the learner.
create function liveschool_internal.guardian_can_request(s uuid,k text,a uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select coalesce(a<>s and liveschool_internal.scoped_family(
   case when k in ('excuse','attendance_review') then 'requests,attendance' else 'requests,academic' end,a,s),false)
$$;
revoke all on function liveschool_internal.guardian_can_request(uuid,text,uuid) from public,anon,authenticated,service_role;

create table liveschool_internal.guardian_action_holds(
 request uuid primary key references liveschool_internal.operational_requests(id),
 invalidated_at timestamptz not null default clock_timestamp()
);
alter table liveschool_internal.guardian_action_holds enable row level security;
revoke all on liveschool_internal.guardian_action_holds from public,anon,authenticated,service_role;
create function liveschool_internal.hold_guardian_actions() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into liveschool_internal.guardian_action_holds(request)
 select o.id from liveschool_internal.operational_requests o where o.actor=old.guardian_id and o.student=old.student_id
 and o.decision is null and o.kind in ('transfer','learner_record','attendance_review','excuse')
 and (tg_op='DELETE' or not liveschool_internal.guardian_can_request(o.student,o.kind,o.actor))
 on conflict do nothing;
 return null;
end $$;
revoke all on function liveschool_internal.hold_guardian_actions() from public,anon,authenticated,service_role;
create trigger hold_guardian_actions after delete or update of guardian_access on public.guardian_links
 for each row execute function liveschool_internal.hold_guardian_actions();

create function liveschool_internal.verify_guardian_action() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.kind in ('excuse','attendance_review','transfer','learner_record') and new.actor<>new.student then
   if new.decision is distinct from false then
     perform 1 from public.guardian_links where guardian_id=new.actor and student_id=new.student for share;
     if not found or exists(select from liveschool_internal.guardian_action_holds where request=new.id) or not liveschool_internal.guardian_can_request(new.student,new.kind,new.actor)
     then raise exception 'guardian_permission_required' using errcode='42501'; end if;
   end if;
   if tg_op='UPDATE' and new.kind='attendance_review' and
     (new.teacher_note is distinct from old.teacher_note or new.decision is distinct from old.decision) then
     insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id,learner_id)
     select new.actor,'attendance_changed',new.id::text||case when new.decision is null then ':review' else ':decision' end,
       new.resource,new.student where liveschool_internal.guardian_can_request(new.student,new.kind,new.actor)
       and (new.recommended_by is not null and new.decision is null or new.reviewer is not distinct from new.recommended_by
         or new.decision is true and new.teacher_note is null)
     on conflict do nothing;
   end if;
 end if;
 return new;
end $$;
revoke all on function liveschool_internal.verify_guardian_action() from public,anon,authenticated,service_role;
create trigger check_guardian_action before insert or update on liveschool_internal.operational_requests
 for each row execute function liveschool_internal.verify_guardian_action();

create function public.guardian_academic_options(p_student uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when a<>p_student and liveschool_internal.scoped_family('requests',a,p_student) then jsonb_build_object(
 'grades',case when liveschool_internal.guardian_can_request(p_student,'learner_record',a) then
   (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id),'[]') from public.grades where name is not null) end,
 'moves',case when liveschool_internal.guardian_can_request(p_student,'transfer',a) then
   (select coalesce(jsonb_agg(jsonb_build_object('item',item,'target',target,'description',description) order by description,item,target),'[]')
    from liveschool_internal.transfer_choices(p_student)) end,
 'marks',case when liveschool_internal.guardian_can_request(p_student,'attendance_review',a) then
   (select coalesce(jsonb_agg(jsonb_build_object('session',h.id,'date',h.starts_at,'title',h.title,'status',t.status)
      order by h.starts_at desc,h.id),'[]') from public.session_attendance t join public.class_sessions h on h.id=t.session_id
     join public.session_roster_entries r on r.student_id=t.student_id and r.session_id=t.session_id
     where t.student_id=p_student and (r.enrolled_at is null or r.enrolled_at<=h.starts_at) and h.status='completed'
     and t.teacher_reviewed_at is not null and t.status in ('absent','present','late')) end,
 'history',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'kind',o.kind,'date',o.submitted,'body',o.body,
   'decision',o.decision,'reply',o.reply,'note',case when o.kind='attendance_review' then o.teacher_note end,'escalated',d.escalated) order by o.submitted desc),'[]')
   from liveschool_internal.operational_requests o left join liveschool_internal.mark_disputes d on d.request=o.id
   where o.student=p_student and o.actor=a and o.kind in ('transfer','attendance_review','excuse','learner_record')
    and liveschool_internal.guardian_can_request(p_student,o.kind,a))) end
 from (select auth.uid() a) actor
$$;

create function public.guardian_academic_request(p_student uuid,p_kind text,p_details jsonb,p_reason text,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); k uuid; s uuid:=p_student; src uuid; teacher uuid; mark public.session_attendance;
 choice record; previous liveschool_internal.learner_changes; old_name text; new_name text; grade_name text;
 yr int; note text:=trim(p_reason); seen liveschool_internal.operational_requests; sessions uuid[]; batch_session uuid;
begin
 if p_kind is null or p_kind not in ('transfer','attendance_review','learner_record','excuse','escalate')
   or p_token is null or not liveschool_internal.guardian_can_request(s,case when p_kind='escalate' then 'attendance_review' else p_kind end,a)
   or jsonb_typeof(p_details) is distinct from 'object' then return false;end if;
 perform 1 from public.guardian_links where guardian_id=a and student_id=s for share;
 if not found then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended(a::text||':'||p_token::text,0));
 if p_kind='escalate' then
   select * into seen from liveschool_internal.operational_requests where id=(p_details->>'id')::uuid
    and actor=a and student=s and kind='attendance_review' and teacher_note is not null and decision is null for update;
   if not found then return false;end if;
   update liveschool_internal.mark_disputes set escalated=clock_timestamp() where request=seen.id and escalated is null;
   if not found then return false;end if;
   k:=seen.id;
 else
   if coalesce(length(note),0) not between 3 and 300 then return false;end if;
   if p_kind='excuse' then
     sessions:=array(select distinct x::uuid from jsonb_array_elements_text(p_details->'sessions') x order by 1);
     if cardinality(sessions)=0 then return false;end if;
     foreach batch_session in array sessions loop
       if public.submit_operation('excuse',batch_session,s,note,md5(p_token::text||batch_session::text)::uuid) is not true then
         raise exception 'invalid_excuse';
       end if;
     end loop;
     return true;
   elsif p_kind='learner_record' then
     select display_name into old_name from public.profiles where user_id=s for update;
     select * into previous from liveschool_internal.learner_changes where student=s and applied_at is not null order by applied_at desc limit 1;
     new_name:=trim(p_details->>'name');
     select name into grade_name from public.grades where id=p_details->>'grade';
     yr:=coalesce(previous.school_year,(p_details->>'year')::int);
     if grade_name is null or coalesce(length(new_name),0) not between 2 and 80 or new_name~'[[:cntrl:]]'
       or yr is null or (previous.school_year is null and extract(year from now() at time zone 'Africa/Cairo')::int-yr not between 0 and 1)
       then return false;end if;
     src:=s;
     note:=coalesce(old_name,'')||' ← '||new_name||' · '||grade_name||' · '||yr||E'\n'||note;
   elsif p_kind='transfer' then
     select * into choice from liveschool_internal.transfer_choices(s)
       where item=(p_details->>'item')::uuid and target=(p_details->>'target')::uuid;
     if not found then return false;end if;
     src:=choice.item;
     note:=choice.description||E'\n'||note;
   else
     src:=(p_details->>'session')::uuid;
     select * into mark from public.session_attendance where student_id=s and session_id=src and teacher_reviewed_at is not null
       and status in ('present','late','absent') and status<>p_details->>'desired' for share;
     if not found or p_details->>'desired' not in ('present','late','absent') then return false;end if;
     select liveschool_internal.executor_for(h.id,h.teacher_id) into teacher from public.class_sessions h
       where h.id=src and h.status='completed' and liveschool_internal.teaches_member(liveschool_internal.executor_for(h.id,h.teacher_id),coalesce(h.group_id,h.remedial_class_id),s);
     if teacher is null then return false;end if;
   end if;
   insert into liveschool_internal.operational_requests(actor,student,resource,kind,body,token)
     values(a,s,src,p_kind,note,p_token) on conflict do nothing returning id into k;
   if k is null then return false;end if;
   if p_kind='learner_record' then
     insert into liveschool_internal.learner_changes values(k,s,old_name,new_name,p_details->>'grade',yr,previous.request,null,null);
   elsif p_kind='transfer' then
     insert into liveschool_internal.transfers values(k,src,choice.source_group,choice.target,choice.joined,null);
   else
     insert into liveschool_internal.mark_disputes values(k,mark.status,p_details->>'desired',mark.marked_at,null);
     insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
       values(teacher,'attendance_changed',k::text,src);
     return true;
   end if;
 end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
 and liveschool_internal.messaging_active(user_id,array['admin']) on conflict do nothing;
 return true;
exception when invalid_text_representation or invalid_parameter_value or check_violation or raise_exception then return false;
end $$;
revoke all on function public.guardian_academic_options(uuid),public.guardian_academic_request(uuid,text,jsonb,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_academic_options(uuid),public.guardian_academic_request(uuid,text,jsonb,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
