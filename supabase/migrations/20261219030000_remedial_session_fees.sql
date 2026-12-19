begin;
set local lock_timeout='4s';
alter table finance.agreements add column remedial uuid references public.remedial_classes,
 add check(remedial is null or (group_id is null and production is null and mode='fixed' and requires_acceptance));

create function public.remedial_fee_options() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(distinct jsonb_build_object('id',r.id,'label',r.name||' · '||p.display_name||' · '||c.title,'teacher',r.teacher_id)),'[]')
 from public.remedial_classes r join finance.offers f on f.remedial_id=r.id and f.published_at is not null
 join public.courses c on c.id=f.course join public.profiles p on p.user_id=r.teacher_id
 where liveschool_internal.messaging_active(auth.uid(),array['admin']) and finance.allowed(auth.uid(),f.course,'compensation')
 and r.status in ('active','scheduled') and liveschool_internal.messaging_active(r.teacher_id,array['teacher'])
$$;

create function public.issue_remedial_fee(p_class uuid,p_teacher uuid,p_minor bigint,p_start timestamptz,p_end timestamptz,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid; k uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) or p_teacher=auth.uid()
 or not coalesce(liveschool_internal.messaging_active(p_teacher,array['teacher']),false)
 or nullif(trim(p_reason),'') is null or p_minor is null or p_minor<=0 or p_start is null or not isfinite(p_start)
 or p_start<statement_timestamp() or (p_end is not null and (not isfinite(p_end) or p_end<=p_start)) then return null; end if;
 perform 1 from public.remedial_classes where id=p_class and teacher_id=p_teacher and status in ('active','scheduled') for update;
 if not found then return null; end if;
 select (array_agg(distinct course))[1] into c from finance.offers where remedial_id=p_class and published_at is not null having count(distinct course)=1;
 if c is null or not coalesce(finance.allowed(auth.uid(),c,'compensation'),false) or exists(
 select from finance.agreements where remedial=p_class and teacher=p_teacher
 and tstzrange(starts_at,ends_at,'[)') && tstzrange(p_start,p_end,'[)')) then return null; end if;
 insert into finance.agreements(teacher,course,remedial,mode,fixed_minor,starts_at,ends_at,created_by,requires_acceptance)
 values(p_teacher,c,p_class,'fixed',p_minor,p_start,p_end,auth.uid(),true) returning id into k;
 perform finance.log('remedial_agreement',k,null,jsonb_build_object('class',p_class,'fee',p_minor,'teacher',p_teacher),trim(p_reason));
 return k;
end $$;
revoke all on function public.remedial_fee_options(), public.issue_remedial_fee(uuid,uuid,bigint,timestamptz,timestamptz,text) from public,anon;
grant execute on function public.remedial_fee_options(), public.issue_remedial_fee(uuid,uuid,bigint,timestamptz,timestamptz,text) to authenticated;

create or replace function public.teacher_fixed_agreements() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',c.title,'service',coalesce(g.name,(select 'تقوية · '||name from public.remedial_classes where id=a.remedial)),'fee',a.fixed_minor::text,
 'start',a.starts_at,'end',a.ends_at,'accepted',ack.accepted_at) order by a.starts_at desc),'[]'::jsonb)
 from finance.agreements a join public.courses c on c.id=a.course left join public.learning_groups g on g.id=a.group_id
 left join finance.agreement_acceptances ack on ack.agreement=a.id and ack.teacher=a.teacher
 where a.teacher=auth.uid() and a.requires_acceptance and liveschool_internal.has_active_role(auth.uid(),array['teacher']);
$$;

create or replace function public.finance_agreement(p_teacher uuid,p_course uuid,p_group uuid,p_mode text,p_fixed bigint,p_rate integer,p_start timestamptz,p_end timestamptz,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare key uuid;
begin
 if not finance.allowed(auth.uid(),p_course,'compensation') or not liveschool_internal.messaging_active(p_teacher,array['teacher'])
   or nullif(trim(p_reason),'') is null
   or (p_group is not null and not exists(select 1 from public.learning_groups
       where id=p_group and course_id=p_course and teacher_id=p_teacher))
   or (p_group is null and not exists(select 1 from public.courses where id=p_course and teacher_id=p_teacher))
 then raise exception 'finance_denied' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_teacher::text||':'||p_course::text||':'||coalesce(p_group::text,''),0));
 if exists(select 1 from finance.agreements a where a.production is null and a.remedial is null and a.teacher=p_teacher and a.course=p_course
   and a.group_id is not distinct from p_group and tstzrange(a.starts_at,a.ends_at,'[)') && tstzrange(p_start,p_end,'[)'))
 then raise exception 'finance_agreement_overlap' using errcode='22023'; end if;
 insert into finance.agreements(teacher,course,group_id,mode,fixed_minor,share_bps,starts_at,ends_at,created_by)
 values(p_teacher,p_course,p_group,p_mode,p_fixed,p_rate,p_start,p_end,auth.uid()) returning id into key;
 perform finance.log('teacher_agreement',key,null,jsonb_build_object('mode',p_mode,'fixed_minor',p_fixed,'share_bps',p_rate),trim(p_reason));
 return key;
end;
$$;
create or replace function public.confirm_execution(p_session uuid) returns text language plpgsql security definer set search_path='' as $$
declare s public.class_sessions; a finance.agreements; c uuid; key uuid; result text; eligible boolean; actor uuid:=auth.uid();
begin
 perform 1 from public.profiles where user_id=actor and status='active' for update;
 if not found or not coalesce(liveschool_internal.has_active_role(actor,array['teacher']),false) then return null; end if;
 select * into s from public.class_sessions where id=p_session and liveschool_internal.executor_for(id,teacher_id)=actor and status='completed'
 and ends_at<=now() and starts_at<ends_at and num_nonnulls(group_id,remedial_class_id)=1 for update;
 if not found then return null; end if;
 select outcome into result from finance.execution_confirmations where session_id=s.id and teacher=actor;
 if found then return result; end if;
 if public.teacher_session_marks(s.id) is null or exists(select from public.teacher_earnings where session_id=s.id)
 or exists(select from finance.earnings where session_id=s.id) then return null; end if;
 select bool_and(m.teacher_reviewed_at is not null) and bool_or(m.status in ('late','present')) into eligible
 from public.session_roster_entries r left join public.session_attendance m using(session_id,student_id)
 where r.session_id=s.id and (r.enrolled_at is null or r.enrolled_at<=s.starts_at);
 if exists(select from jsonb_array_elements(public.teacher_session_marks(s.id)) row_data where row_data->>'reviewed' is null) then return 'incomplete'; end if;
 if exists(select from liveschool_internal.session_sync where session_id=s.id and remote_id is not null)
 and not exists(select from liveschool_internal.presence where session_id=s.id and participant=actor and arrival<s.ends_at and departure>s.starts_at)
 then eligible:=false; end if;
 if s.group_id is not null then
 select course_id into strict c from public.learning_groups where id=s.group_id;
 else
 select (array_agg(distinct course))[1] into c from finance.offers where remedial_id=s.remedial_class_id and published_at is not null having count(distinct course)=1;
 if c is null then return 'agreement'; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||c::text||':'||coalesce(s.group_id,s.remedial_class_id)::text,0));
 select * into a from finance.agreements where production is null and remedial is not distinct from s.remedial_class_id and teacher=actor and course=c and (group_id=s.group_id or group_id is null)
 and starts_at<=s.starts_at and (ends_at is null or ends_at>s.starts_at)
 order by (group_id is not null) desc,starts_at desc,id limit 1 for share;
 result:='agreement';
 if a.requires_acceptance and a.mode='fixed' and a.created_by<>actor and (a.ends_at is null or a.ends_at>s.ends_at)
 and exists(select from finance.agreement_acceptances where agreement=a.id and teacher=actor and accepted_at<=s.starts_at) then
 result:=case when eligible then 'approved' else 'review' end;
 insert into finance.earnings(agreement,teacher,session_id,amount_minor,requested_by,approved_at)
 values(a.id,actor,s.id,a.fixed_minor,actor,case when eligible then clock_timestamp() end) returning id into key;
 if eligible then
 insert into finance.postings(course,group_id,currency,kind,amount_minor,source,actor)
 values(c,s.group_id,'EGP','earning',a.fixed_minor,key,actor);
 end if;
 end if;
 insert into finance.execution_confirmations(session_id,teacher,earning,outcome) values(s.id,actor,key,result);
 perform finance.log('execution_confirmed',s.id,null,jsonb_build_object('outcome',result,'earning',key),'Teacher confirmed execution');
 return result;
end $$;
create or replace function liveschool_internal.require_fixed_session() returns trigger language plpgsql security definer set search_path='' as $$
declare a finance.agreements; accepted timestamptz;
begin
 select * into strict a from finance.agreements where id=new.agreement for share;
 select accepted_at into accepted from finance.agreement_acceptances where agreement=a.id and teacher=a.teacher;
 if new.production is distinct from a.production or (a.production is not null and
 (a.teacher<>new.teacher or a.fixed_minor<>new.amount_minor or not exists(select from finance.production_reviews where id=a.production and approved and teacher=a.teacher and amount=a.fixed_minor)))
 then raise exception 'invalid content entitlement'; end if;
 if a.requires_acceptance and (accepted is null or new.session_id is null or new.teacher<>a.teacher or new.amount_minor<>a.fixed_minor
   or not exists(select from public.class_sessions s left join public.learning_groups g on g.id=s.group_id
    where s.id=new.session_id and liveschool_internal.executor_for(s.id,s.teacher_id)=a.teacher and s.status='completed' and s.ends_at<=clock_timestamp()
    and num_nonnulls(s.group_id,s.remedial_class_id)=1 and a.remedial is not distinct from s.remedial_class_id
    and ((g.course_id=a.course and (a.group_id is null or a.group_id=g.id)) or
         (a.remedial is not null and exists(select from finance.offers f where f.course=a.course and f.remedial_id=a.remedial and f.published_at is not null))) and s.starts_at>=greatest(accepted,a.starts_at)
    and (a.ends_at is null or s.starts_at<a.ends_at))) then raise exception 'agreement not effective' using errcode='23514'; end if;
 return new;
end $$;
create or replace function public.teacher_earning_entries() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'amount',e.amount_minor::text,'course',c.title,'group',coalesce(g.name,(select 'تقوية · '||name from public.remedial_classes where id=a.remedial)),'session',case when e.production is not null then 'إنتاج محتوى' else s.title end,
    'approved',e.approved_at,'reserved',p.approved_at,'paid',p.settled_at,'payout',p.amount_minor::text,
    'adjustments',(select jsonb_agg(jsonb_build_object('at',h.recorded_at,'before',h.prior::text,'after',h.current_value::text)
      order by h.recorded_at,h.id) from finance.audit h where h.target=e.id and h.action='earning_refund_adjustment'
      and jsonb_typeof(h.prior)='number' and jsonb_typeof(h.current_value)='number')
  ) order by e.approved_at desc nulls first,e.id),'[]'::jsonb)
  from finance.earnings e join finance.agreements a on a.id=e.agreement and a.teacher=e.teacher
    join public.courses c on c.id=a.course left join public.learning_groups g on g.id=a.group_id
    left join public.class_sessions s on s.id=e.session_id and liveschool_internal.executor_for(s.id,s.teacher_id)=e.teacher
    left join finance.payouts p on p.earning=e.id
  where e.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']);
$$;

commit;
