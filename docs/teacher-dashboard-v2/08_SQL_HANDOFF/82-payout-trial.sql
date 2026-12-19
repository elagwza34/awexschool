begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('finance_set_cycle','finance_prepare_settlement','finance_session_queue','bind_destination','submit_destination','verify_destination','review_destination','destination_history','read_instruction','record_transfer_evidence','transfer_statement')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
create table finance.cycles(
 id bigint generated always as identity primary key, course uuid not null references public.courses(id),
 teacher uuid not null references public.profiles(user_id), days int not null check(days>0), anchor timestamptz not null, actor uuid not null,
 created_at timestamptz not null default clock_timestamp());
create index course_cycles on finance.cycles(course,teacher,id desc);
create table finance.settlements(
 id uuid primary key default gen_random_uuid(), earning uuid not null unique references finance.earnings(id),
 starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at), cycle bigint not null references finance.cycles(id), amount_minor bigint not null check(amount_minor>0),
 actor uuid not null, created_at timestamptz not null default clock_timestamp());
alter table finance.cycles enable row level security;
alter table finance.settlements enable row level security;
revoke all on finance.cycles,finance.settlements from public,anon,authenticated;
create trigger immutable_cycle before update or delete on finance.cycles for each row execute function finance.immutable();
create trigger immutable_settlement before update or delete on finance.settlements for each row execute function finance.immutable();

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
revoke all on function finance.check_settlement() from public,anon,authenticated,service_role;
revoke all on sequence finance.cycles_id_seq from public,anon,authenticated,service_role;
create trigger settlement_check before insert or update or delete on finance.payouts for each row execute function finance.check_settlement();
create table finance.destinations(
 id uuid primary key,teacher uuid not null references public.profiles(user_id),
 channel text not null check(channel in ('bank','wallet','instapay')), suffix text not null check(suffix ~ '^[A-Za-z0-9]{4}$'),
 sealed text not null check(length(sealed) between 48 and 512 and sealed ~ '^[A-Za-z0-9_-]+$'),submitted timestamptz not null default clock_timestamp(),
 verified timestamptz, reviewer uuid, accepted boolean, reason text, decided timestamptz,effective timestamptz,check(reviewer<>teacher));
create unique index one_destination_request on finance.destinations(teacher) where accepted is null;
create index effective_destination on finance.destinations(teacher,effective desc) where accepted;
create table finance.payout_destinations(payout uuid primary key references finance.payouts(id),destination uuid references finance.destinations(id));
alter table finance.destinations enable row level security;
alter table finance.payout_destinations enable row level security;
revoke all on finance.destinations,finance.payout_destinations from public,anon,authenticated;
create trigger retain_instruction before update or delete on finance.payout_destinations for each row execute function finance.immutable();
create function finance.freeze_instruction() returns trigger language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
 select teacher into strict t from finance.earnings where id=new.earning;
 perform pg_advisory_xact_lock(hashtextextended(t::text,617));
 insert into finance.payout_destinations(payout,destination) values(new.id,(select id from finance.destinations where teacher=t and accepted
 and effective<=clock_timestamp() order by effective desc,id limit 1));
 return new;
end $$;
create trigger freeze_destination after insert on finance.payouts for each row execute function finance.freeze_instruction();
create function finance.destination_reviewer(t uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid()<>t and liveschool_internal.messaging_active(auth.uid(),array['admin']) and exists(
 select from finance.agreements a where a.teacher=t and finance.allowed(auth.uid(),a.course,'payouts'));
$$;
-- A teacher JWT alone cannot supply an arbitrary ciphertext or select a disabled channel.
create table finance.destination_envelopes(
 id uuid primary key,teacher uuid not null,channel text not null,suffix text not null,
 digest bytea not null,expires timestamptz not null);
alter table finance.destination_envelopes enable row level security;
revoke all on finance.destination_envelopes from public,anon,authenticated;
create function public.bind_destination(p_id uuid,p_teacher uuid,p_channel text,p_suffix text,p_sealed text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not liveschool_internal.messaging_active(p_teacher,array['teacher']) then return false; end if;
 delete from finance.destination_envelopes where expires<=clock_timestamp();
 insert into finance.destination_envelopes values(p_id,p_teacher,p_channel,p_suffix,sha256(convert_to(p_sealed,'UTF8')),clock_timestamp()+interval '2 minutes')
 on conflict do nothing;
 return found;
end $$;
revoke all on function public.bind_destination(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.bind_destination(uuid,uuid,text,text,text) to service_role;
create function public.submit_destination(p_id uuid,p_channel text,p_suffix text,p_sealed text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['teacher']) or not liveschool_internal.assured() then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,617));
 delete from finance.destination_envelopes where id=p_id and teacher=auth.uid() and channel=p_channel and suffix=p_suffix
 and digest=sha256(convert_to(p_sealed,'UTF8')) and expires>clock_timestamp();
 if not found then return false; end if;
 if exists(select from finance.destinations where teacher=auth.uid() and accepted and effective>clock_timestamp()) then return false; end if;
 insert into finance.destinations(id,teacher,channel,suffix,sealed) values(p_id,auth.uid(),p_channel,p_suffix,p_sealed)
 on conflict do nothing;
 if not found then return false; end if;
 perform finance.log('destination_submitted',p_id,null,to_jsonb(p_channel),'Requires identity confirmation');
 return true;
end $$;
create function public.verify_destination(p_id uuid,p_cancel boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare r finance.destinations;
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['teacher']) or not liveschool_internal.assured() then return false; end if;
 select * into r from finance.destinations where teacher=auth.uid() and id=p_id and accepted is null for update;
 if not found then return false; end if;
 if p_cancel then
 update finance.destinations set accepted=false,reason='سحب المدرس الطلب',decided=clock_timestamp() where id=p_id;
 perform finance.log('destination_cancelled',p_id,null,null,'Withdrawn');return true;
 end if;
 if r.verified is not null or not exists(select from jsonb_array_elements(nullif(current_setting('request.jwt.claims',true),'')::jsonb->'amr') m
 where m->>'method'='totp' and to_timestamp((m->>'timestamp')::bigint)>r.submitted
 and to_timestamp((m->>'timestamp')::bigint) between now()-interval '5 minutes' and clock_timestamp()) then return false; end if;
 update finance.destinations set verified=clock_timestamp() where id=p_id;
 perform finance.log('destination_verified',p_id,null,null,'TOTP');
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',p_id::text,p_id from public.account_roles where role_code='admin' and user_id<>r.teacher and exists(select from finance.agreements a where a.teacher=r.teacher and finance.allowed(user_id,a.course,'payouts')) on conflict do nothing;
 return true;
end $$;
create function public.review_destination(p_id uuid,p_accept boolean,p_reason text,p_effective timestamptz default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare t uuid; stamp timestamptz;
begin
 if p_accept is null or not liveschool_internal.assured() or coalesce(length(trim(p_reason)),0) not between 1 and 500
 or (p_effective is not null and (not isfinite(p_effective) or p_effective<now())) then return false; end if;
 select teacher into t from finance.destinations where id=p_id and verified is not null and accepted is null;
 if not found or not finance.destination_reviewer(t) then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(t::text,617));
 stamp:=clock_timestamp();
 update finance.destinations set accepted=p_accept,decided=stamp,reviewer=auth.uid(),reason=trim(p_reason),
 effective=case when p_accept then greatest(stamp,p_effective) end where id=p_id and accepted is null;
 if not found then return false; end if;
 perform finance.log('destination_decided',p_id,null,to_jsonb(p_accept),'Review completed');
 perform liveschool_internal.notify_event(t,'destination_review',p_id::text,p_id);
 return true;
end $$;
create function public.destination_history(p_admin boolean) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',p.display_name,'submitted',d.submitted,'verified',d.verified,
 'accepted',d.accepted,'effective',d.effective,'channel',d.channel,'suffix',d.suffix,'reason',d.reason,
 'current',d.accepted and d.effective<=now() and not exists(select from finance.destinations n where n.teacher=d.teacher and n.accepted and n.effective>d.effective and n.effective<=now()))
 order by d.submitted desc),'[]'::jsonb) from finance.destinations d join public.profiles p on p.user_id=d.teacher
 where case when p_admin then d.verified is not null and finance.destination_reviewer(d.teacher)
 else auth.uid()=d.teacher and liveschool_internal.messaging_active(auth.uid(),array['teacher']) end
$$;
create function public.read_instruction(p_payout uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r finance.destinations;
begin
 if not liveschool_internal.assured() then return null; end if;
 select d.* into r from finance.payout_destinations x join finance.destinations d on d.id=x.destination join finance.payouts p on p.id=x.payout
 join finance.earnings e on e.id=p.earning and e.teacher=d.teacher join finance.agreements a on a.id=e.agreement
 where x.payout=p_payout and p.settled_at is null and p.approved_by<>auth.uid() and finance.allowed(auth.uid(),a.course,'payouts')
 and finance.destination_reviewer(d.teacher);
 if not found then return null; end if;
 perform finance.log('instruction_read',p_payout,null,to_jsonb(r.id),'Authorized transfer');
 return jsonb_build_object('id',r.id,'teacher',r.teacher,'channel',r.channel,'suffix',r.suffix,'sealed',r.sealed);
end $$;
revoke all on function finance.freeze_instruction(),finance.destination_reviewer(uuid),public.read_instruction(uuid),public.submit_destination(uuid,text,text,text),public.verify_destination(uuid,boolean),public.review_destination(uuid,boolean,text,timestamptz),public.destination_history(boolean) from public,anon,authenticated;
grant execute on function public.read_instruction(uuid),public.submit_destination(uuid,text,text,text),public.verify_destination(uuid,boolean),public.review_destination(uuid,boolean,text,timestamptz),public.destination_history(boolean) to authenticated;
set local lock_timeout='4s';

create table finance.transfer_evidence(
 payout uuid not null references finance.payouts(id),
 phase text not null check(phase in ('unknown','confirmed')),
 actor uuid not null references public.profiles(user_id),
 observed_at timestamptz not null default clock_timestamp(),
 reference text not null check(length(reference) between 2 and 100),
 proof text not null check(length(trim(proof)) between 1 and 500),
 gross bigint not null check(gross>0),
 fee bigint, bearer text, net bigint,
 primary key(payout,phase),
 check((phase='unknown' and fee is null and bearer is null and net is null) or
  (phase='confirmed' and fee is not null and fee>=0 and fee<=gross and net is not null and net>0
    and bearer is not null and bearer in ('platform','teacher') and net=gross-case when bearer='teacher' then fee else 0 end))
);
alter table finance.transfer_evidence enable row level security;
revoke all on finance.transfer_evidence from public,anon,authenticated;
create trigger immutable_transfer before update or delete on finance.transfer_evidence
 for each row execute function finance.immutable();

-- The existing recorder posts the entire liability exactly once. Only the evidence path may invoke it.
revoke execute on function public.finance_record_payout(uuid,text,text) from public,anon,authenticated;
create function public.record_transfer_evidence(p_payout uuid,p_phase text,p_reference text,p_reason text,
 p_fee bigint default null,p_bearer text default null,p_net bigint default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare p finance.payouts; e finance.earnings; a finance.agreements; ref text; actor uuid:=auth.uid();
begin
 select * into e from finance.earnings where id=(select earning from finance.payouts where id=p_payout) for update;
 select * into p from finance.payouts where id=p_payout for update;
 select * into a from finance.agreements where id=e.agreement;
 if p.id is null or actor in (e.teacher,p.approved_by) or not coalesce(
    liveschool_internal.messaging_active(actor,array['admin']) and liveschool_internal.assured()
    and finance.allowed(actor,a.course,'payouts'),false) then raise insufficient_privilege; end if;
 if p.settled_at is not null then return false;end if;
 if not exists(select from finance.payout_destinations x join finance.destinations d on x.destination=d.id
    where x.payout=p.id and d.teacher=e.teacher and d.accepted and d.verified is not null
    and d.channel in ('bank','wallet','instapay')) then raise exception 'destination_review_required';end if;
 if p.amount_minor<>e.amount_minor or e.approved_at is null or p_phase is null or p_phase not in ('unknown','confirmed')
   or coalesce(length(trim(p_reason)),0) not between 1 and 500 then raise invalid_parameter_value;end if;
 ref:=upper(regexp_replace(trim(p_reference),'[[:space:]]','','g'));
 if ref is null or ref !~ '^[A-Z0-9._/-]{2,100}$' then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(hashtextextended(ref,815));
 if exists(select from finance.transfer_evidence where reference=ref and payout<>p.id)
 or exists(select from finance.payouts where reference_code=ref and id<>p.id)
 then raise exception 'transfer_reference_taken';end if;
 if p_phase='unknown' then
   if exists(select from finance.transfer_evidence where payout=p.id) then return false;end if;
   insert into finance.transfer_evidence(payout,phase,actor,reference,proof,gross)
    values(p.id,p_phase,actor,ref,trim(p_reason),p.amount_minor);
   perform finance.log('transfer_unknown',p.id,null,to_jsonb(ref),trim(p_reason));
   return true;
 end if;
 if p_bearer='teacher' and p_fee>0 and not exists(select from finance.agreement_acceptances ac
    where ac.agreement=a.id and ac.teacher=e.teacher) then raise exception 'agreement_review_required';end if;
 insert into finance.transfer_evidence(payout,phase,actor,reference,proof,gross,fee,bearer,net)
  values(p.id,p_phase,actor,ref,trim(p_reason),p.amount_minor,p_fee,p_bearer,p_net);
 if not public.finance_record_payout(p.id,ref,p_reason) then raise exception 'payout_reconciliation_required';end if;
 return true;
end $$;

create function public.transfer_statement(p_admin boolean)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('payout',p.id,'earning',e.id,'title',c.title,'gross',p.amount_minor::text,
   'fee',v.fee::text,'net',v.net::text,'bearer',v.bearer,'channel',d.channel,'suffix',d.suffix,
   'state',case when p.settled_at is not null then 'paid' when v.phase='unknown' then 'unknown'
       when d.id is null then 'destination' else 'approved' end,
   'settled',p.settled_at,'canRecord',p_admin and p.approved_by<>auth.uid() and d.id is not null and p.settled_at is null)
   order by p.approved_at desc,p.id),'[]'::jsonb)
 from finance.payouts p join finance.earnings e on e.id=p.earning join finance.agreements a on a.id=e.agreement
 join public.courses c on c.id=a.course left join finance.payout_destinations x on x.payout=p.id
 left join finance.destinations d on d.id=x.destination and d.teacher=e.teacher
 left join lateral (select * from finance.transfer_evidence where payout=p.id order by phase='confirmed' desc limit 1) v on true
 where (p_admin and liveschool_internal.messaging_active(auth.uid(),array['admin'])
   and finance.allowed(auth.uid(),a.course,'payouts') and liveschool_internal.assured())
 or (not p_admin and e.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
$$;
revoke all on function public.record_transfer_evidence(uuid,text,text,text,bigint,text,bigint),public.transfer_statement(boolean) from public,anon;
grant execute on function public.record_transfer_evidence(uuid,text,text,text,bigint,text,bigint),public.transfer_statement(boolean) to authenticated;
create or replace function public.read_instruction(p_payout uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r finance.destinations;
begin
 if not liveschool_internal.assured() then return null; end if;
 select d.* into r from finance.payout_destinations x join finance.destinations d on d.id=x.destination join finance.payouts p on p.id=x.payout
 join finance.earnings e on e.id=p.earning and e.teacher=d.teacher join finance.agreements a on a.id=e.agreement
 where not exists(select from finance.transfer_evidence where payout=p_payout) and x.payout=p_payout and p.settled_at is null and p.approved_by<>auth.uid() and finance.allowed(auth.uid(),a.course,'payouts')
 and finance.destination_reviewer(d.teacher);
 if not found then return null; end if;
 perform finance.log('instruction_read',p_payout,null,to_jsonb(r.id),'Authorized transfer');
 return jsonb_build_object('id',r.id,'teacher',r.teacher,'channel',r.channel,'suffix',r.suffix,'sealed',r.sealed);
end $$;
revoke execute on function public.finance_record_payout(uuid,text,text),finance.freeze_instruction(),finance.destination_reviewer(uuid) from service_role;
revoke all on finance.cycles,finance.settlements,finance.destinations,finance.payout_destinations,finance.destination_envelopes,finance.transfer_evidence from public,anon,authenticated,service_role;
revoke all on function public.finance_set_cycle(p_course uuid, p_teacher uuid, p_anchor timestamp with time zone, p_days integer, p_reason text) from public,anon,service_role;
grant execute on function public.finance_set_cycle(p_course uuid, p_teacher uuid, p_anchor timestamp with time zone, p_days integer, p_reason text) to authenticated;
revoke all on function public.finance_prepare_settlement(p_earning uuid, p_reason text) from public,anon,service_role;
grant execute on function public.finance_prepare_settlement(p_earning uuid, p_reason text) to authenticated;
revoke all on function public.finance_session_queue() from public,anon,service_role;
grant execute on function public.finance_session_queue() to authenticated;
revoke all on function public.bind_destination(p_id uuid, p_teacher uuid, p_channel text, p_suffix text, p_sealed text) from public,anon,authenticated;
grant execute on function public.bind_destination(p_id uuid, p_teacher uuid, p_channel text, p_suffix text, p_sealed text) to service_role;
revoke all on function public.submit_destination(p_id uuid, p_channel text, p_suffix text, p_sealed text) from public,anon,service_role;
grant execute on function public.submit_destination(p_id uuid, p_channel text, p_suffix text, p_sealed text) to authenticated;
revoke all on function public.verify_destination(p_id uuid, p_cancel boolean) from public,anon,service_role;
grant execute on function public.verify_destination(p_id uuid, p_cancel boolean) to authenticated;
revoke all on function public.review_destination(p_id uuid, p_accept boolean, p_reason text, p_effective timestamp with time zone) from public,anon,service_role;
grant execute on function public.review_destination(p_id uuid, p_accept boolean, p_reason text, p_effective timestamp with time zone) to authenticated;
revoke all on function public.destination_history(p_admin boolean) from public,anon,service_role;
grant execute on function public.destination_history(p_admin boolean) to authenticated;
revoke all on function public.read_instruction(p_payout uuid) from public,anon,service_role;
grant execute on function public.read_instruction(p_payout uuid) to authenticated;
revoke all on function public.record_transfer_evidence(p_payout uuid, p_phase text, p_reference text, p_reason text, p_fee bigint, p_bearer text, p_net bigint) from public,anon,service_role;
grant execute on function public.record_transfer_evidence(p_payout uuid, p_phase text, p_reference text, p_reason text, p_fee bigint, p_bearer text, p_net bigint) to authenticated;
revoke all on function public.transfer_statement(p_admin boolean) from public,anon,service_role;
grant execute on function public.transfer_statement(p_admin boolean) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('finance_set_cycle','public.finance_set_cycle(p_course uuid, p_teacher uuid, p_anchor timestamp with time zone, p_days integer, p_reason text) -> boolean','authenticated'),
('finance_prepare_settlement','public.finance_prepare_settlement(p_earning uuid, p_reason text) -> uuid','authenticated'),
('finance_session_queue','public.finance_session_queue() -> jsonb','authenticated'),
('bind_destination','public.bind_destination(p_id uuid, p_teacher uuid, p_channel text, p_suffix text, p_sealed text) -> boolean','service_role'),
('submit_destination','public.submit_destination(p_id uuid, p_channel text, p_suffix text, p_sealed text) -> boolean','authenticated'),
('verify_destination','public.verify_destination(p_id uuid, p_cancel boolean) -> boolean','authenticated'),
('review_destination','public.review_destination(p_id uuid, p_accept boolean, p_reason text, p_effective timestamp with time zone) -> boolean','authenticated'),
('destination_history','public.destination_history(p_admin boolean) -> jsonb','authenticated'),
('read_instruction','public.read_instruction(p_payout uuid) -> jsonb','authenticated'),
('record_transfer_evidence','public.record_transfer_evidence(p_payout uuid, p_phase text, p_reference text, p_reason text, p_fee bigint, p_bearer text, p_net bigint) -> boolean','authenticated'),
('transfer_statement','public.transfer_statement(p_admin boolean) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['finance.cycles'::regclass,'finance.settlements'::regclass,'finance.destinations'::regclass,'finance.payout_destinations'::regclass,'finance.destination_envelopes'::regclass,'finance.transfer_evidence'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if exists(select from finance.agreements) or exists(select from finance.earnings) or exists(select from finance.payouts) or exists(select from finance.postings) or exists(select from public.teacher_earnings) then raise exception 'Nonempty financial baseline';end if; if exists(select from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,'public.finance_record_payout(uuid,text,text)','execute')) then raise exception 'Manual payout bypass';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('finance_set_cycle','finance_prepare_settlement','finance_session_queue','bind_destination','submit_destination','verify_destination','review_destination','destination_history','read_instruction','record_transfer_evidence','transfer_statement')) as rolled_back;
