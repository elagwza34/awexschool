begin;
set local lock_timeout='5s';
create table finance.production_reviews(
 id uuid primary key default gen_random_uuid(), edition uuid not null references public.course_editions(id),
 teacher uuid not null references public.profiles(user_id), actor uuid not null, submitted timestamptz not null default clock_timestamp(),
 description text not null, reviewer uuid, reviewed timestamptz, approved boolean, reason text, amount bigint,
 check(reviewer<>teacher and reviewer<>actor));
create unique index production_once on finance.production_reviews(edition) where approved is not false;
alter table finance.production_reviews enable row level security;
revoke all on finance.production_reviews from public,anon,authenticated;
alter table finance.agreements add column production uuid unique references finance.production_reviews(id),
 drop constraint agreements_mode_check,drop constraint agreements_check,
 add constraint agreement_terms check(
 (production is null and ((mode='fixed' and fixed_minor is not null and share_bps is null)
 or (mode='share' and fixed_minor is null and share_bps is not null)))
 or (production is not null and mode='content' and not requires_acceptance and fixed_minor is not null and share_bps is null and group_id is null));
alter table finance.earnings add column production uuid unique references finance.production_reviews(id),
 drop constraint earnings_check,drop constraint earnings_teacher_order_id_session_id_key,
 add constraint earning_origin check(num_nonnulls(session_id,order_id,production)=1),
 add constraint earning_once unique nulls not distinct(teacher,order_id,session_id,production);

create function public.request_production(p_edition uuid,p_work text) returns boolean language plpgsql security definer set search_path='' as $$
declare item public.course_editions; k uuid;
begin
 select * into item from public.course_editions where id=p_edition and state='published' for share;
 if not found or coalesce(length(trim(p_work)),0) not between 3 and 1000 or
 not ((item.author_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
 or (liveschool_internal.messaging_active(auth.uid(),array['admin']) and finance.allowed(auth.uid(),item.course_id,'compensation'))) then return false; end if;
 insert into finance.production_reviews(edition,teacher,actor,description)
 values(item.id,item.author_id,auth.uid(),trim(p_work)) on conflict do nothing returning id into k;
 if k is null then return false; end if;
 perform finance.log('production_request',k,null,to_jsonb(item.id),'Content review');
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
 and user_id not in (auth.uid(),item.author_id) and finance.allowed(user_id,item.course_id,'compensation') on conflict do nothing;
 return true;
end $$;

create function public.review_production(p_id uuid,p_accept boolean,p_reason text,p_minor bigint) returns boolean
language plpgsql security definer set search_path='' as $$
declare r finance.production_reviews; c uuid; k uuid; a uuid; stamp timestamptz:=clock_timestamp();
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['admin']) or p_accept is null or
 coalesce(length(trim(p_reason)),0) not between 1 and 500 or (p_accept and coalesce(p_minor,0) not between 1 and 999999999999) then return false; end if;
 select * into r from finance.production_reviews where id=p_id and approved is null and auth.uid() not in (actor,teacher) for update;
 if not found then return false; end if;
 select course_id into c from public.course_editions where id=r.edition and author_id=r.teacher;
 if not found or not finance.allowed(auth.uid(),c,'compensation') then return false; end if;
 update finance.production_reviews set approved=p_accept,reviewer=auth.uid(),reviewed=stamp,reason=trim(p_reason),
 amount=case when p_accept then p_minor end where id=p_id;
 if p_accept then
 insert into finance.agreements(teacher,course,mode,fixed_minor,starts_at,created_by,production,requires_acceptance)
 values(r.teacher,c,'content',p_minor,stamp,auth.uid(),r.id,false) returning id into a;
 insert into finance.earnings(teacher,agreement,production,amount_minor,requested_by,approved_by,approved_at)
 values(r.teacher,a,r.id,p_minor,r.actor,auth.uid(),stamp) returning id into k;
 insert into finance.postings(course,currency,kind,amount_minor,source,actor) values(c,'EGP','earning',p_minor,k,auth.uid());
 end if;
 perform finance.log('production_review',p_id,null,jsonb_build_object('approved',p_accept,'earning',k),trim(p_reason));
 perform liveschool_internal.notify_event(r.teacher,'production_review',r.id::text,r.id);
 return true;
end $$;
create function public.production_history(p_admin boolean) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('title',e.title,'revision',e.revision,'name',p.display_name)
 order by r.submitted desc),'[]'::jsonb)
 from finance.production_reviews r join public.course_editions e on e.id=r.edition join public.profiles p on p.user_id=r.teacher
 where case when p_admin then liveschool_internal.messaging_active(auth.uid(),array['admin']) and finance.allowed(auth.uid(),e.course_id,'compensation')
 else r.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']) end;
$$;
revoke all on function public.request_production(uuid,text),public.review_production(uuid,boolean,text,bigint),public.production_history(boolean) from public,anon;
grant execute on function public.request_production(uuid,text),public.review_production(uuid,boolean,text,bigint),public.production_history(boolean) to authenticated;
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
 if exists(select 1 from finance.agreements a where a.production is null and a.teacher=p_teacher and a.course=p_course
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
 and ends_at<=now() and starts_at<ends_at and group_id is not null for update;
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
 select course_id into strict c from public.learning_groups where id=s.group_id;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||c::text||':'||s.group_id::text,0));
 select * into a from finance.agreements where production is null and teacher=actor and course=c and (group_id=s.group_id or group_id is null)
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
   or not exists(select from public.class_sessions s join public.learning_groups g on g.id=s.group_id
    where s.id=new.session_id and liveschool_internal.executor_for(s.id,s.teacher_id)=a.teacher and s.status='completed' and s.ends_at<=clock_timestamp()
    and g.course_id=a.course and (a.group_id is null or a.group_id=g.id) and s.starts_at>=greatest(accepted,a.starts_at)
    and (a.ends_at is null or s.starts_at<a.ends_at))) then raise exception 'agreement not effective' using errcode='23514'; end if;
 return new;
end $$;
create or replace function public.teacher_earning_entries() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'amount',e.amount_minor::text,'course',c.title,'group',g.name,'session',case when e.production is not null then 'إنتاج محتوى' else s.title end,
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
create or replace function public.finance_set_cycle(p_course uuid,p_teacher uuid,p_anchor timestamptz,p_days int,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare prev finance.cycles;
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['admin']) or not finance.allowed(auth.uid(),p_course,'payouts')
 or not exists(select from finance.agreements where course=p_course and teacher=p_teacher and mode in ('fixed','content')) or p_anchor is null or not isfinite(p_anchor) or p_days is null or p_days<1 or nullif(trim(p_reason),'') is null then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_course::text,521));
 select * into prev from finance.cycles where course=p_course and teacher=p_teacher order by id desc limit 1;
 if prev.days=p_days and prev.anchor=p_anchor then return false; end if;
 insert into finance.cycles(course,teacher,days,anchor,actor) values(p_course,p_teacher,p_days,p_anchor,auth.uid());
 perform finance.log('settlement_cycle',p_course,to_jsonb(prev),jsonb_build_object('teacher',p_teacher,'days',p_days,'anchor',p_anchor),p_reason);
 return true;
end $$;
create or replace function public.finance_prepare_settlement(p_earning uuid,p_reason text) returns uuid
language plpgsql security definer set search_path='' as $$
declare e finance.earnings; c uuid; pol finance.cycles; k uuid; cutoff timestamp;
begin
 select * into e from finance.earnings where id=p_earning for update;
 select course into c from finance.agreements where id=e.agreement and teacher=e.teacher and mode in ('fixed','content');
 if c is null or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or not finance.allowed(auth.uid(),c,'payouts')
 or auth.uid()=e.teacher or (e.session_id is null and e.production is null) or e.approved_at is null or e.amount_minor<=0 or nullif(trim(p_reason),'') is null
 then raise exception 'finance_denied' using errcode='42501'; end if;
 select id into k from finance.settlements where earning=e.id;
 if found then return k; end if;
 perform pg_advisory_xact_lock(hashtextextended(c::text,521));
 select * into pol from finance.cycles where course=c and teacher=e.teacher order by id desc limit 1;
 if not found or pol.anchor>now() or exists(select from finance.payouts where earning=e.id)
 then raise exception 'cycle_unavailable'; end if;
 cutoff:=date_bin(make_interval(days=>pol.days),now() at time zone 'Africa/Cairo',pol.anchor at time zone 'Africa/Cairo');
 if e.approved_at at time zone 'Africa/Cairo'>=cutoff then raise exception 'cycle_open'; end if;
 insert into finance.settlements(earning,cycle,amount_minor,actor,starts_at,ends_at) values(e.id,pol.id,e.amount_minor,auth.uid(),date_bin(make_interval(days=>pol.days),e.approved_at at time zone 'Africa/Cairo',pol.anchor at time zone 'Africa/Cairo') at time zone 'Africa/Cairo',(date_bin(make_interval(days=>pol.days),e.approved_at at time zone 'Africa/Cairo',pol.anchor at time zone 'Africa/Cairo')+make_interval(days=>pol.days)) at time zone 'Africa/Cairo') returning id into k;
 perform finance.log('settlement_created',k,null,jsonb_build_object('earning',e.id,'cycle',pol.id,'amount',e.amount_minor),p_reason);
 return k;
end $$;
create or replace function finance.check_settlement() returns trigger language plpgsql security definer set search_path='' as $$
declare e finance.earnings;
begin
 if tg_op='DELETE' or (tg_op='UPDATE' and old.settled_at is not null)
 or not liveschool_internal.messaging_active(auth.uid(),array['admin']) then raise exception 'finance_denied' using errcode='42501'; end if;
 select * into strict e from finance.earnings where id=new.earning for update;
 if new.amount_minor<>e.amount_minor or e.approved_at is null or auth.uid()=e.teacher
 then raise exception 'invalid_amount'; end if;
 if (e.session_id is not null or e.production is not null) and tg_op='INSERT' and not exists(select from finance.payouts where earning=e.id)
 and not exists(select from finance.settlements s where s.earning=e.id and s.amount_minor=e.amount_minor and s.actor<>auth.uid())
 then raise exception 'independent_settlement_required'; end if;
 return new;
end $$;
create or replace function public.finance_session_queue() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.starts_at,q.earning),'[]'::jsonb) from (
 select e.id earning,e.teacher,a.course,c.title course_title,t.display_name,coalesce(s.title,'إنتاج محتوى') title,coalesce(s.starts_at,e.approved_at) starts_at,
 e.amount_minor::text amount,e.approved_at,b.id settlement,b.ends_at,p.id payout,pol.days,
 exists(select from finance.settlements where earning=e.id and actor=auth.uid()) as prepared_by_me
 from finance.earnings e join finance.agreements a on a.id=e.agreement and a.mode in ('fixed','content') and a.teacher=e.teacher
 join public.profiles t on t.user_id=e.teacher join public.courses c on c.id=a.course
 left join public.class_sessions s on s.id=e.session_id
 left join finance.settlements b on b.earning=e.id left join finance.payouts p on p.earning=e.id
 left join lateral (select days from finance.cycles where course=a.course and teacher=e.teacher order by id desc limit 1) pol on true
 where (e.session_id is not null or e.production is not null) and p.settled_at is null and e.amount_minor>0 and auth.uid()<>e.teacher
 and liveschool_internal.messaging_active(auth.uid(),array['admin'])
 and finance.allowed(auth.uid(),a.course,case when e.approved_at is null then 'compensation' else 'payouts' end)
 ) q;
$$;
commit;
