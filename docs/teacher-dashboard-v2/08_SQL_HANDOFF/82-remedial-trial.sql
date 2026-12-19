begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('close_remedial_operations','publish_session_price','book_remedial_sessions','remedial_booking_options')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
set local lock_timeout='5s';
alter table academic.exams alter column course drop not null,
 add column remedial uuid references public.remedial_classes(id),
 add column phase text check(phase in ('initial','final')),
 add column template uuid references academic.bank(id),
 add constraint exam_context check((course is not null and remedial is null and phase is null and template is null)
 or (course is null and group_id is null and remedial is not null and phase is not null and template is not null)),
 add unique(remedial,phase);

create function academic.checkpoint(c uuid,u uuid,phase_name text)
returns table(attempt uuid,submitted timestamptz,released int,score numeric,maximum numeric,template uuid,graded boolean)
language sql stable security definer set search_path='' as $$
 select a.id,a.submitted_at,r.revision,r.score,r.maximum,x.template,
 a.submitted_at is not null and not exists(select from academic.questions q where q.version=a.version
 and not exists(select from academic.grade_history h where h.attempt=a.id and h.ordinal=q.ordinal))
 from academic.exams x join academic.attempts a on a.exam=x.id and a.student=u
 left join lateral (select * from academic.releases l where l.attempt=a.id order by revision desc limit 1) r on true
 where x.remedial=c and x.phase=phase_name order by a.started_at desc limit 1;
$$;
revoke all on function academic.checkpoint(uuid,uuid,text) from public,anon,authenticated;

set local lock_timeout='4s';
create table academic.operational_closures(
 class_id uuid primary key references public.remedial_classes,
 reviewer uuid not null references public.profiles(user_id),
 reviewed_at timestamptz not null default clock_timestamp(),
 reason text not null check(length(trim(reason)) between 1 and 500)
);
alter table academic.operational_closures enable row level security;
revoke all on academic.operational_closures from public,anon,authenticated;
create trigger preserve_operational_closure before update or delete on academic.operational_closures
for each row execute function finance.immutable();

create function public.close_remedial_operations(p_class uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin'])
 and liveschool_internal.remedial_allowed('edit'),false) then raise insufficient_privilege; end if;
 perform 1 from public.remedial_classes where id=p_class and status='active' and teacher_id<>auth.uid() for update;
 if not found or coalesce(length(trim(p_reason)),0) not between 1 and 500
 or not exists(select from public.class_sessions where remedial_class_id=p_class)
 or exists(select from public.class_sessions where remedial_class_id=p_class
 and (status not in ('completed','cancelled') or (status='completed' and ends_at>clock_timestamp()))) then return false; end if;
 insert into academic.operational_closures(class_id,reviewer,reason) values(p_class,auth.uid(),trim(p_reason)) on conflict do nothing;
 return found;
end $$;
revoke all on function public.close_remedial_operations(uuid,text) from public,anon;
grant execute on function public.close_remedial_operations(uuid,text) to authenticated;

create function academic.check_operational_closure() returns trigger language plpgsql security definer set search_path='' as $$
declare k uuid; previous uuid;
begin
 if tg_table_name='class_sessions' then
   if tg_op<>'DELETE' then k:=new.remedial_class_id; end if;
   if tg_op<>'INSERT' then previous:=old.remedial_class_id; end if;
 else
   if tg_op='UPDATE' and new.removed_at is not null then return new; end if;
   k:=new.class_id;
 end if;
 if k is not null or previous is not null then
   perform 1 from public.remedial_classes where id in (k,previous) order by id for update;
   if exists(select from academic.operational_closures where class_id in (k,previous))
   then raise exception 'remedial_operations_closed';end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function academic.check_operational_closure() from public,anon,authenticated;
create trigger enforce_operational_window before insert or delete or update of starts_at,ends_at,status,remedial_class_id,teacher_id
on public.class_sessions for each row execute function academic.check_operational_closure();
create trigger enforce_operational_membership before insert or update of removed_at,class_id,student_id
on public.remedial_memberships for each row execute function academic.check_operational_closure();

set local lock_timeout='4s';
-- Session offers are explicitly priced per meeting. Prior class offers keep their meaning.
create table finance.session_prices(
 offer uuid primary key references finance.offers,
 approved_by uuid not null references public.profiles(user_id)
);
alter table finance.session_prices enable row level security;
revoke all on finance.session_prices from public,anon,authenticated;
create trigger preserve_session_price before update or delete on finance.session_prices
 for each row execute function finance.immutable();
alter table finance.bookings add column remedial_class uuid references public.remedial_classes,
 alter column package drop not null,
 add constraint single_booking_type check(num_nonnulls(package,remedial_class)=1);

create function public.publish_session_price(p_course uuid,p_class uuid,p_minor bigint,p_days integer,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege;end if;
 if p_minor is null or p_minor<=0 or exists(select from academic.operational_closures where class_id=p_class)
 then raise invalid_parameter_value;end if;
 k:=public.finance_remedial_offer(p_course,p_class,p_minor,p_days,p_reason);
 insert into finance.session_prices values(k,auth.uid());
 return k;
end $$;

create function public.remedial_booking_options(p_class uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('offer',o.id,'unit',o.price_minor::text,'sessions',coalesce((
  select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'starts',s.starts_at) order by s.starts_at,s.id)
  from public.class_sessions s where s.remedial_class_id=r.id and s.status='scheduled'
    and s.starts_at>statement_timestamp() and s.ends_at<=statement_timestamp()+make_interval(days=>o.duration_days)
    and not exists(select from finance.orders x left join finance.entitlements e on e.order_id=x.id
      where x.student=auth.uid() and x.terms->>'session'=s.id::text and x.cancelled_at is null and e.revoked_at is null
      and not exists(select from finance.postings p where p.order_id=x.id and p.kind='refund'
        group by p.order_id having -sum(p.amount_minor)>=x.payable_minor))
 ),'[]'::jsonb))
 from finance.session_prices sp join finance.offers o on o.id=sp.offer
 join public.remedial_classes r on r.id=o.remedial_id join public.courses c on c.id=o.course
 where r.id=p_class and r.status in ('scheduled','active') and c.status='published'
 and liveschool_internal.qualified(r.teacher_id,r.grade_id,r.subject_id)
 and liveschool_internal.messaging_active(r.teacher_id,array['teacher'])
 and not exists(select from academic.operational_closures where class_id=r.id)
 and o.published_at is not null and o.retired_at is null and o.available_from<=statement_timestamp()
 and (o.available_until is null or o.available_until>statement_timestamp())
 and liveschool_internal.messaging_active(auth.uid(),array['student'])
 and exists(select from public.remedial_memberships m where m.class_id=r.id and m.student_id=auth.uid() and m.removed_at is null)
$$;

create function public.book_remedial_sessions(p_class uuid,p_offer uuid,p_sessions uuid[],p_request uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); options jsonb; item finance.offers; chosen uuid[]; previous finance.bookings;
 s public.class_sessions; order_key uuid; snapshot jsonb;
begin
 if not coalesce(liveschool_internal.messaging_active(actor,array['student']),false) then raise insufficient_privilege;end if;
 select array_agg(distinct v order by v) into chosen from unnest(p_sessions) v;
 if p_request is null or chosen is null or cardinality(chosen)<>cardinality(p_sessions) or array_position(chosen,null) is not null
 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(hashtextextended('basket:'||actor::text,0));
 select * into previous from finance.bookings where id=p_request;
 if found then
   if previous.student<>actor or previous.remedial_class is distinct from p_class
   or previous.snapshot->'sessions' is distinct from to_jsonb(chosen) or previous.snapshot->>'offer' is distinct from p_offer::text
   then raise invalid_parameter_value;end if;
   return p_request;
 end if;
 perform 1 from public.remedial_classes where id=p_class for update;
 perform 1 from public.class_sessions where id=any(chosen) and remedial_class_id=p_class order by id for share;
 select * into item from finance.offers where id=p_offer and remedial_id=p_class for share;
 options:=public.remedial_booking_options(p_class);
 if options is null or options->>'offer' is distinct from p_offer::text or
    (select count(*) from jsonb_array_elements(options->'sessions') j where (j->>'id')::uuid=any(chosen))<>cardinality(chosen)
 then raise exception 'sessions_unavailable';end if;
 snapshot:=jsonb_build_object('kind','remedial','sessions',chosen,'offer',p_offer,'unit',item.price_minor::text,
   'total',(item.price_minor*cardinality(chosen))::text);
 insert into finance.bookings(id,remedial_class,student,payer,snapshot) values(p_request,p_class,actor,actor,snapshot);
 for s in select * from public.class_sessions where id=any(chosen) order by id loop
   insert into finance.orders(request_id,payer,student,offer,course,currency,price_minor,discount_minor,terms)
   values(gen_random_uuid(),actor,actor,item.id,item.course,item.currency,item.price_minor,0,
    jsonb_build_object('title',item.title||' · '||s.title,'kind',item.kind,'duration_days',item.duration_days,
     'grace_days',item.grace_days,'session',s.id,'booking',p_request,'remedial_id',p_class))
   returning id into order_key;
   insert into finance.booking_items values(p_request,s.id::text,order_key);
 end loop;
 perform finance.log('remedial_booking',p_request,null,snapshot,'Session selection');
 return p_request;
end $$;

create or replace function finance.validate_service_order() returns trigger
language plpgsql security definer set search_path='' as $order$
declare class_id_value uuid;
begin
 select remedial_id into class_id_value from finance.offers where id=new.offer;
 perform pg_advisory_xact_lock(hashtextextended('purchase:'||new.student::text||':'||
    coalesce(class_id_value,new.group_id,new.course)::text,0));
 if exists(select from finance.session_prices where offer=new.offer) and not (new.terms ? 'session')
 then raise exception 'select_sessions_first';end if;
 if exists(
    select from finance.orders prior join finance.offers f on f.id=prior.offer
    left join finance.entitlements e on e.order_id=prior.id
    where prior.student=new.student and prior.course=new.course
      and (new.renewal_of is null or prior.renewal_of=new.renewal_of)
      and prior.group_id is not distinct from new.group_id
      and f.remedial_id is not distinct from class_id_value
      and (not (new.terms ? 'session') or not (prior.terms ? 'session') or prior.terms->>'session'=new.terms->>'session')
      and ((e.order_id is null and prior.cancelled_at is null)
        or (e.order_id is not null and e.revoked_at is null and e.ends_at>clock_timestamp()))
      and not (prior.payable_minor>0 and coalesce((select -sum(p.amount_minor) from finance.postings p
        where p.order_id=prior.id and p.kind='refund'),0)>=prior.payable_minor))
 then raise exception 'existing_order_or_subscription' using errcode='22023'; end if;
 if new.renewal_of is not null and not exists(
    select from finance.orders o join finance.offers f on f.id=o.offer where o.id=new.renewal_of
      and f.remedial_id is not distinct from class_id_value)
 then raise exception 'renewal_scope' using errcode='22023'; end if;
 if class_id_value is not null then
   perform 1 from public.remedial_memberships m join public.remedial_classes c on c.id=m.class_id
     where c.id=class_id_value and c.status in ('scheduled','active') and m.student_id=new.student and m.removed_at is null for share of m;
   if not found then raise insufficient_privilege; end if;
   new.terms:=new.terms||jsonb_build_object('remedial_id',class_id_value);
 end if;
 return new;
end
$order$;

create or replace function public.finance_catalog()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'subscriptions',coalesce((select jsonb_agg(jsonb_build_object(
    'title',o.terms->>'title','kind',case when f.remedial_id is not null then 'remedial' when o.group_id is not null then 'group' else 'course' end,
    'state',finance.current_state(o,e,0,true),'starts_at',e.starts_at,'ends_at',e.ends_at)
    order by e.starts_at desc,o.id) from finance.entitlements e join finance.orders o on o.id=e.order_id
    join finance.offers f on f.id=o.offer where e.student=auth.uid()
      and liveschool_internal.messaging_active(auth.uid(),array['student'])),'[]'::jsonb),
  'students',coalesce((select jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.display_name) order by p.display_name)
    from public.profiles p where finance.student_scope(auth.uid(),p.user_id)),'[]'::jsonb),
  'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'kind',o.kind,'price_minor',o.price_minor::text,
    'currency',o.currency,'duration_days',o.duration_days,'course_title',case when o.remedial_id is not null then 'فصل تقوية مستقل' when o.group_id is not null then 'مجموعة تشمل مقرر '||c.title else c.title end) order by o.title,o.id)
    from finance.offers o join public.courses c on c.id=o.course where not exists(select from finance.session_prices sp where sp.offer=o.id) and o.published_at is not null and o.retired_at is null
      and (o.group_id is not null or o.remedial_id is not null) and c.status='published' and (o.remedial_id is null or exists(
       select from public.remedial_memberships m join public.remedial_classes rc on rc.id=m.class_id
       where rc.id=o.remedial_id and rc.status in ('scheduled','active') and m.removed_at is null and finance.student_scope(auth.uid(),m.student_id))) and o.available_from<=statement_timestamp()
      and (o.available_until is null or o.available_until>statement_timestamp())
      and liveschool_internal.messaging_active(auth.uid(),array['student','parent'])),'[]'::jsonb),
  'methods',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'label',m.label,'instructions',m.instructions)
    order by m.label) from finance.methods m where m.enabled
      and (m.kind='cash' or exists(select 1 from finance.flags where electronic_receipts))
      and liveschool_internal.messaging_active(auth.uid(),array['student','parent'])),'[]'::jsonb)
 );
$$;

create function finance.session_entitled(p_student uuid,p_class uuid,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select finance.remedial_entitled(p_student,p_class) and (
   not exists(select from finance.offers where remedial_id=p_class and published_at is not null)
   or exists(select from finance.entitlements e join finance.orders o on o.id=e.order_id
     join finance.offers f on f.id=o.offer where f.remedial_id=p_class and e.student=p_student
     and e.suspended_at is null and e.revoked_at is null and e.starts_at<=statement_timestamp() and e.grace_ends_at>statement_timestamp()
     and (not (o.terms ? 'session') or o.terms->>'session'=p_session::text))
 )
$$;
revoke all on function finance.session_entitled(uuid,uuid,uuid) from public,anon,authenticated;
create or replace function public.class_session_join_url(p_session uuid)
returns text language sql stable security definer set search_path='' as $$
  select m.join_url from public.session_meetings m
    join public.class_sessions s on s.id=m.session_id
    left join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
  where s.id=p_session and s.status='scheduled'
    and (g.id is not null or exists(select 1 from public.remedial_classes c
      where c.id=s.remedial_class_id and c.status='active' and c.teacher_id=s.teacher_id))
    and statement_timestamp() < s.ends_at
    and ((liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid() and statement_timestamp() >= s.starts_at - interval '15 minutes' and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
      or (statement_timestamp()>=s.starts_at and liveschool_internal.messaging_active(auth.uid(),array['student'])
        and (exists(select 1 from public.group_members gm where gm.group_id=g.id and gm.student_id=auth.uid() and finance.access_allowed(auth.uid(),g.course_id,g.id))
          or exists(select 1 from public.remedial_memberships rm
            where rm.class_id=s.remedial_class_id and rm.student_id=auth.uid() and rm.removed_at is null and finance.session_entitled(auth.uid(),rm.class_id,s.id) and exists(select from academic.checkpoint(rm.class_id,auth.uid(),'initial') i where i.released is not null)))
        and exists(select 1 from public.session_roster_entries r where r.session_id=s.id and r.student_id=auth.uid() and (r.enrolled_at is null or r.enrolled_at<=s.starts_at))));
$$;
create or replace function liveschool_internal.can_play(p_session uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.class_sessions s join public.session_roster_entries r on r.session_id=s.id
 left join public.learning_groups g on g.id=s.group_id and g.active
 where s.id=p_session and s.status='completed' and s.ends_at<=now() and r.student_id=auth.uid()
 and (r.enrolled_at is null or r.enrolled_at<=s.starts_at) and liveschool_internal.messaging_active(auth.uid(),array['student'])
 and (exists(select from public.group_members where group_id=g.id and student_id=auth.uid() and finance.access_allowed(auth.uid(),g.course_id,g.id))
 or exists(select from public.remedial_memberships where class_id=s.remedial_class_id and student_id=auth.uid()
 and removed_at is null and finance.session_entitled(auth.uid(),class_id,s.id))))
$$;

create function finance.check_session_collection() returns trigger language plpgsql security definer set search_path='' as $$
declare o finance.orders;
begin
 select * into o from finance.orders where id=new.order_id;
 if o.terms ? 'session' and new.state in ('pending','confirmed') then
   perform 1 from public.class_sessions s join public.remedial_classes r on r.id=s.remedial_class_id
    join public.remedial_memberships m on m.class_id=r.id and m.student_id=o.student
    where s.id=(o.terms->>'session')::uuid and r.id=(o.terms->>'remedial_id')::uuid
    and s.status='scheduled' and s.starts_at>clock_timestamp() and r.status in ('scheduled','active') and m.removed_at is null
    and s.ends_at<=clock_timestamp()+make_interval(days=>(o.terms->>'duration_days')::integer)
    and not exists(select from academic.operational_closures where class_id=r.id) for share of s,r,m;
   if not found then raise exception 'session_reconciliation_required';end if;
 end if;
 return new;
end $$;
revoke all on function finance.check_session_collection() from public,anon,authenticated;
create trigger session_collection_guard before insert or update of state on finance.claims
 for each row execute function finance.check_session_collection();
revoke all on function public.publish_session_price(uuid,uuid,bigint,integer,text),public.remedial_booking_options(uuid),
 public.book_remedial_sessions(uuid,uuid,uuid[],uuid) from public,anon;
grant execute on function public.publish_session_price(uuid,uuid,bigint,integer,text),public.remedial_booking_options(uuid),
 public.book_remedial_sessions(uuid,uuid,uuid[],uuid) to authenticated;
revoke all on function liveschool_internal.can_play(uuid),finance.session_entitled(uuid,uuid,uuid),finance.check_session_collection(),academic.checkpoint(uuid,uuid,text),academic.check_operational_closure() from public,anon,authenticated,service_role;
revoke all on academic.operational_closures,finance.session_prices from public,anon,authenticated,service_role;
revoke all on function public.close_remedial_operations(p_class uuid, p_reason text) from public,anon,service_role;
grant execute on function public.close_remedial_operations(p_class uuid, p_reason text) to authenticated;
revoke all on function public.publish_session_price(p_course uuid, p_class uuid, p_minor bigint, p_days integer, p_reason text) from public,anon,service_role;
grant execute on function public.publish_session_price(p_course uuid, p_class uuid, p_minor bigint, p_days integer, p_reason text) to authenticated;
revoke all on function public.book_remedial_sessions(p_class uuid, p_offer uuid, p_sessions uuid[], p_request uuid) from public,anon,service_role;
grant execute on function public.book_remedial_sessions(p_class uuid, p_offer uuid, p_sessions uuid[], p_request uuid) to authenticated;
revoke all on function public.remedial_booking_options(p_class uuid) from public,anon,service_role;
grant execute on function public.remedial_booking_options(p_class uuid) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('close_remedial_operations','public.close_remedial_operations(p_class uuid, p_reason text) -> boolean','authenticated'),
('publish_session_price','public.publish_session_price(p_course uuid, p_class uuid, p_minor bigint, p_days integer, p_reason text) -> uuid','authenticated'),
('book_remedial_sessions','public.book_remedial_sessions(p_class uuid, p_offer uuid, p_sessions uuid[], p_request uuid) -> uuid','authenticated'),
('remedial_booking_options','public.remedial_booking_options(p_class uuid) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['academic.operational_closures'::regclass,'finance.session_prices'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if (select md5(jsonb_agg(to_jsonb(e)-'remedial'-'phase'-'template' order by e.id)::text) from academic.exams e) is distinct from 'cae3c3a5b09ec35f0381249435ed907e' or exists(select from public.remedial_memberships) or exists(select from public.remedial_classes) then raise exception 'Exam or membership state changed';end if;if exists(select from finance.orders) or exists(select from finance.entitlements) or exists(select from finance.postings) or exists(select from finance.offers) then raise exception 'Reconcile live orders first';end if; if exists(select from finance.bookings) then raise exception 'Unexpected bookings';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('close_remedial_operations','publish_session_price','book_remedial_sessions','remedial_booking_options')) as rolled_back;
