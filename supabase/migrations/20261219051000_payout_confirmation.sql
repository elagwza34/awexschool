begin;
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
commit;
