begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- List only published question numbers or eligible submitted incidents, never answers.
create function public.guardian_exam_petitions(p_student uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when auth.uid()<>p_student and liveschool_internal.scoped_family('requests,assessments',auth.uid(),p_student)
 then jsonb_build_object(
 'options',(select coalesce(jsonb_agg(jsonb_build_object('attempt',a.id,'title',v.title,'at',a.started_at,
 'ordinal',coalesce((d->>'ordinal')::int,0),'revision',coalesce(r.revision,0)) order by a.started_at desc,(d->>'ordinal')::int),'[]')
 from academic.attempts a join academic.versions v on v.id=a.version join academic.exams x on x.id=a.exam
 left join lateral (select revision,details from academic.releases where attempt=a.id order by revision desc limit 1) r on true
 left join lateral jsonb_array_elements(r.details) d on true
 where a.student=p_student
 and liveschool_internal.messaging_active(x.created_by,array['teacher'])
 and ((r.revision is not null and (d->>'ordinal')::int>0)
 or (r.revision is null and a.submitted_at is not null and v.state='published' and v.closes_at>statement_timestamp()
 and not exists(select from academic.attempts later where later.student=a.student and later.exam=a.exam and later.started_at>a.started_at)))
 and not exists(select from academic.objections where attempt=a.id and revision=coalesce(r.revision,0))),
 'history',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'title',v.title,'ordinal',b.ordinal,'decision',o.decision,
 'note',o.teacher_note,'reply',o.reply,'escalate',b.endorsed is false and b.escalated is null and o.reviewed is null
 and not exists(select from liveschool_internal.guardian_action_holds h where h.request=o.id)) order by o.submitted desc),'[]')
 from academic.objections b join liveschool_internal.operational_requests o on o.id=b.request
 join academic.attempts a on a.id=b.attempt join academic.versions v on v.id=a.version
 where o.actor=auth.uid() and o.student=p_student and a.student=p_student)) end
$$;

create function public.submit_guardian_exam_petition(p_student uuid,p_attempt uuid,p_revision int,p_ordinal int,p_body text,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); teacher uuid; k uuid;
begin
 if who=p_student or p_token is null or coalesce(length(trim(p_body)),0) not between 3 and 1000 then return false;end if;
 perform 1 from public.guardian_links where guardian_id=who and student_id=p_student for share;
 if not found or liveschool_internal.scoped_family('requests,assessments',who,p_student) is not true then return false;end if;
 select x.created_by into teacher from academic.attempts a join academic.exams x on x.id=a.exam
 where a.id=p_attempt and a.student=p_student for update of a;
 if teacher is null or teacher=who or not exists(select from jsonb_array_elements(public.guardian_exam_petitions(p_student)->'options') z
 where z->>'attempt'=p_attempt::text and (z->>'revision')::int=p_revision and (z->>'ordinal')::int=p_ordinal) then return false;end if;
 insert into liveschool_internal.operational_requests(actor,kind,resource,student,body,token)
 values(who,'assessment_review',p_attempt,p_student,trim(p_body),p_token) on conflict do nothing returning id into k;
 if k is null then return false;end if;
 insert into academic.objections(request,attempt,revision,ordinal) values(k,p_attempt,p_revision,p_ordinal);
 perform liveschool_internal.notify_event(teacher,'operation_pending',k::text,k);
 return true;
end $$;

create function public.escalate_guardian_exam_petition(p_student uuid,p_request uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); attempt_id uuid;
begin
 perform 1 from public.guardian_links where guardian_id=who and student_id=p_student for share;
 if not found or who=p_student or liveschool_internal.scoped_family('requests,assessments',who,p_student) is not true then return false;end if;
 select resource into attempt_id from liveschool_internal.operational_requests where id=p_request and actor=who and student=p_student
 and kind='assessment_review' and reviewed is null and not exists(select from liveschool_internal.guardian_action_holds where request=p_request) for update;
 if not found then return false;end if;
 update academic.objections set escalated=clock_timestamp() where request=p_request and endorsed is false and escalated is null;
 if not found then return false;end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select ar.user_id,'operation_pending',p_request::text,p_request from public.account_roles ar where ar.role_code='admin'
 and ar.user_id<>who and liveschool_internal.messaging_active(ar.user_id,array['admin'])
 and exists(select from academic.attempts a join academic.exams x on x.id=a.exam where a.id=attempt_id and
 ((x.remedial is null and exists(select from academic.scopes s where s.course=x.course and s.actor=ar.user_id and s.permission='admin'))
 or (x.remedial is not null and exists(select from public.remedial_permissions h where h.user_id=ar.user_id and h.capability='edit')))) on conflict do nothing;
 return true;
end $$;

create function liveschool_internal.guard_petition_review() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='guardian_links' then
   insert into liveschool_internal.guardian_action_holds(request)
   select id from liveschool_internal.operational_requests where kind='assessment_review' and decision is null and
    actor=old.guardian_id and student=old.student_id and
    (tg_op='DELETE' or liveschool_internal.scoped_family('requests,assessments',old.guardian_id,old.student_id) is not true)
   on conflict do nothing;
 elsif new.actor<>new.student and new.kind='assessment_review' and new.decision is distinct from false then
   perform 1 from public.guardian_links where guardian_id=new.actor and student_id=new.student for share;
   if not found or liveschool_internal.scoped_family('requests,assessments',new.actor,new.student) is not true
      or exists(select from liveschool_internal.guardian_action_holds where request=new.id) then raise insufficient_privilege;end if;
   if new.teacher_note is distinct from old.teacher_note then
     perform liveschool_internal.notify_event(new.actor,'academic_update',new.id::text||':review',new.student);
   end if;
 end if;
 return null;
end $$;
create trigger hold_guardian_petitions after delete or update of guardian_access on public.guardian_links
 for each row execute function liveschool_internal.guard_petition_review();
create trigger check_guardian_petitions after update of teacher_note,decision on liveschool_internal.operational_requests
 for each row when (new.kind='assessment_review' and new.actor<>new.student) execute function liveschool_internal.guard_petition_review();

revoke all on function liveschool_internal.guard_petition_review(),public.guardian_exam_petitions(uuid),
 public.submit_guardian_exam_petition(uuid,uuid,int,int,text,uuid),public.escalate_guardian_exam_petition(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_exam_petitions(uuid),public.submit_guardian_exam_petition(uuid,uuid,int,int,text,uuid),
 public.escalate_guardian_exam_petition(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
