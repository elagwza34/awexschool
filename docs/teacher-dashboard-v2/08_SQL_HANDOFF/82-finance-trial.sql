begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('teacher_accept_agreement','teacher_fixed_agreements','production_history','review_production','request_production','remedial_fee_options','issue_remedial_fee','confirm_execution')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
alter table finance.agreements add column requires_acceptance boolean not null default false;
create table finance.agreement_acceptances(
 agreement uuid primary key references finance.agreements(id),
 teacher uuid not null references public.profiles(user_id),
 accepted_at timestamptz not null default clock_timestamp()
);
alter table finance.agreement_acceptances enable row level security;
revoke all on finance.agreement_acceptances from public,anon,authenticated;
create trigger immutable_acceptance before update or delete on finance.agreement_acceptances
 for each row execute function finance.immutable();
alter table finance.agreements alter column requires_acceptance set default true;
alter table finance.agreements add constraint teacher_fixed_fee check(not requires_acceptance or mode='fixed');

create function public.teacher_accept_agreement(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['teacher']),false) then return false; end if;
 insert into finance.agreement_acceptances(agreement,teacher)
 select id,teacher from finance.agreements where id=p_id and teacher=auth.uid() and created_by<>auth.uid()
 and requires_acceptance and mode='fixed' and (ends_at is null or ends_at>clock_timestamp())
 on conflict do nothing;
 if not found then return false; end if;
 perform finance.log('agreement_accepted',p_id,null,to_jsonb(auth.uid()),'Teacher acceptance');
 return true;
end $$;

set local lock_timeout='5s';
create table finance.production_reviews(
 id uuid primary key default gen_random_uuid(), edition uuid not null references public.course_editions(id),
 teacher uuid not null references public.profiles(user_id), actor uuid not null, submitted timestamptz not null default clock_timestamp(),
 description text not null, reviewer uuid, reviewed timestamptz, approved boolean, reason text, amount bigint,
 check(reviewer<>teacher and reviewer<>actor));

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

alter table finance.production_reviews add work_reference text, add completion_evidence text;

create unique index production_work_once on finance.production_reviews(edition,lower(trim(work_reference))) where approved is not false;

create function public.request_production(p_edition uuid,p_work text,p_reference text,p_evidence text) returns boolean language plpgsql security definer set search_path='' as $$
declare item public.course_editions; k uuid;
begin
 select * into item from public.course_editions where id=p_edition and state='published' for share;
 if not found or coalesce(length(trim(p_reference)),0) not between 2 and 100 or coalesce(length(trim(p_evidence)),0) not between 3 and 1000 or coalesce(length(trim(p_work)),0) not between 3 and 1000 or
 not ((item.author_id=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
 or (liveschool_internal.messaging_active(auth.uid(),array['admin']) and finance.allowed(auth.uid(),item.course_id,'compensation'))) then return false; end if;
 insert into finance.production_reviews(edition,teacher,actor,description,work_reference,completion_evidence)
 values(item.id,item.author_id,auth.uid(),trim(p_work),trim(p_reference),trim(p_evidence)) on conflict do nothing returning id into k;
 if k is null then return false; end if;
 perform finance.log('production_request',k,null,to_jsonb(item.id),'Content review');
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',k::text,k from public.account_roles where role_code='admin'
 and user_id not in (auth.uid(),item.author_id) and finance.allowed(user_id,item.course_id,'compensation') on conflict do nothing;
 return true;
end $$;
revoke all on function public.request_production(uuid,text,text,text) from public,anon;
grant execute on function public.request_production(uuid,text,text,text) to authenticated;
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
create or replace function liveschool_internal.lock_session_earning() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.session_id is not null then
 perform 1 from public.class_sessions where id=new.session_id for update;
 if not exists(select from public.class_sessions where id=new.session_id and liveschool_internal.executor_for(id,teacher_id)=new.teacher)
 or exists(select from public.teacher_earnings where session_id=new.session_id)
 or exists(select from finance.earnings where session_id=new.session_id and teacher<>new.teacher)
 then raise exception 'session already booked' using errcode='23505'; end if;
 end if;
 return new;
end $$;


revoke all on function liveschool_internal.lock_session_earning(),liveschool_internal.require_fixed_session() from public,anon,authenticated,service_role;
create trigger enforce_fixed_session before insert on finance.earnings for each row execute function liveschool_internal.require_fixed_session();
create trigger check_session_payee before insert on finance.earnings for each row execute function liveschool_internal.lock_session_earning();
revoke all on finance.production_reviews,finance.agreement_acceptances from public,anon,authenticated,service_role;
revoke all on function public.teacher_accept_agreement(p_id uuid) from public,anon,service_role;
grant execute on function public.teacher_accept_agreement(p_id uuid) to authenticated;
revoke all on function public.teacher_fixed_agreements() from public,anon,service_role;
grant execute on function public.teacher_fixed_agreements() to authenticated;
revoke all on function public.production_history(p_admin boolean) from public,anon,service_role;
grant execute on function public.production_history(p_admin boolean) to authenticated;
revoke all on function public.review_production(p_id uuid, p_accept boolean, p_reason text, p_minor bigint) from public,anon,service_role;
grant execute on function public.review_production(p_id uuid, p_accept boolean, p_reason text, p_minor bigint) to authenticated;
revoke all on function public.request_production(p_edition uuid, p_work text, p_reference text, p_evidence text) from public,anon,service_role;
grant execute on function public.request_production(p_edition uuid, p_work text, p_reference text, p_evidence text) to authenticated;
revoke all on function public.remedial_fee_options() from public,anon,service_role;
grant execute on function public.remedial_fee_options() to authenticated;
revoke all on function public.issue_remedial_fee(p_class uuid, p_teacher uuid, p_minor bigint, p_start timestamp with time zone, p_end timestamp with time zone, p_reason text) from public,anon,service_role;
grant execute on function public.issue_remedial_fee(p_class uuid, p_teacher uuid, p_minor bigint, p_start timestamp with time zone, p_end timestamp with time zone, p_reason text) to authenticated;
revoke all on function public.confirm_execution(p_session uuid) from public,anon,service_role;
grant execute on function public.confirm_execution(p_session uuid) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('teacher_accept_agreement','public.teacher_accept_agreement(p_id uuid) -> boolean','authenticated'),
('teacher_fixed_agreements','public.teacher_fixed_agreements() -> jsonb','authenticated'),
('production_history','public.production_history(p_admin boolean) -> jsonb','authenticated'),
('review_production','public.review_production(p_id uuid, p_accept boolean, p_reason text, p_minor bigint) -> boolean','authenticated'),
('request_production','public.request_production(p_edition uuid, p_work text, p_reference text, p_evidence text) -> boolean','authenticated'),
('remedial_fee_options','public.remedial_fee_options() -> jsonb','authenticated'),
('issue_remedial_fee','public.issue_remedial_fee(p_class uuid, p_teacher uuid, p_minor bigint, p_start timestamp with time zone, p_end timestamp with time zone, p_reason text) -> uuid','authenticated'),
('confirm_execution','public.confirm_execution(p_session uuid) -> text','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['finance.production_reviews'::regclass,'finance.agreement_acceptances'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if exists(select from finance.agreements) or exists(select from finance.earnings) or exists(select from finance.payouts) or exists(select from finance.postings) or exists(select from public.teacher_earnings) then raise exception 'Nonempty financial baseline';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('teacher_accept_agreement','teacher_fixed_agreements','production_history','review_production','request_production','remedial_fee_options','issue_remedial_fee','confirm_execution')) as rolled_back;
