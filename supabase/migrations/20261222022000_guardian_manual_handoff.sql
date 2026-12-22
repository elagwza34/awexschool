begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

-- Store the scope, not a public link, identity document, or reusable access credential.
create table liveschool_internal.guardian_handoffs(
 id uuid primary key default gen_random_uuid(),
 closure uuid not null references liveschool_internal.guardian_exits,
 operator_id uuid not null,
 verification_ref text not null unique,
 claims uuid[] not null,
 issued timestamptz not null default clock_timestamp(),
 delivery_ref text unique,
 delivered timestamptz,
 check((delivery_ref is null)=(delivered is null))
);
alter table liveschool_internal.guardian_handoffs enable row level security;
revoke all on liveschool_internal.guardian_handoffs from public,anon,authenticated,service_role;

create function public.guardian_handoff(p_exit uuid,p_action text,p_reference text,p_issue uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); e liveschool_internal.guardian_exits; k uuid; rows_json jsonb;
 ids uuid[]; ref text:=upper(btrim(p_reference));
begin
 if liveschool_internal.active_request_account() is not true or liveschool_internal.messaging_active(a,array['admin']) is not true
   or coalesce(ref,'') !~ '^[A-Z0-9][A-Z0-9_-]{5,79}$'
   or p_action is null or p_action not in ('issue','deliver') then return null;end if;
 perform public.require_assurance();
 select * into e from liveschool_internal.guardian_exits where id=p_exit and state='closed'
   and not security_hold and guardian<>a for update;
 if not found or e.closed is null or ref=upper(btrim(e.verification))
 or not exists(select from auth.users u join public.profiles p on p.user_id=u.id where u.id=e.guardian
   and p.status='disabled' and u.banned_until=e.ban_until and e.ban_until>clock_timestamp())
 or exists(select from auth.sessions where user_id=e.guardian)
 or exists(select from public.guardian_links where guardian_id=e.guardian)
 or exists(select from liveschool_internal.guardian_handoffs where verification_ref=ref or delivery_ref=ref)
 then return null; end if;

 if p_action='deliver' then
   update liveschool_internal.guardian_handoffs h set delivery_ref=ref,delivered=clock_timestamp()
    where h.id=p_issue and h.operator_id=a and h.closure=e.id and h.delivered is null
    and cardinality(h.claims)=(select count(*) from finance.claims c join finance.orders o on o.id=c.order_id
      where c.id=any(h.claims) and c.submitted_by=e.guardian and finance.allowed(a,o.course,'report'))
    returning h.id into k;
   if not found then return null;end if;
   return jsonb_build_object('delivered',k);
 end if;
 if p_issue is not null then return null;end if;
 select array_agg(c.id order by c.id),
   jsonb_agg(jsonb_build_object('receipt',c.id,'currency',o.currency,'paid',p.amount_minor::text,
     'confirmed',p.posted_at,'refunds',coalesce((select jsonb_agg(jsonb_build_object(
       'id',r.id,'amount',r.amount_minor::text,'status',
       case when r.settled_at is not null then 'settled' when r.rejected_at is not null then 'rejected'
       when r.approved_at is not null then 'approved' else 'pending' end) order by r.id)
       from finance.refunds r where r.claim=c.id),'[]'::jsonb))
     order by p.posted_at,c.id) into ids,rows_json
 from finance.claims c join finance.orders o on o.id=c.order_id
 join finance.postings p on p.source=c.id and p.order_id=c.order_id and p.kind='collection'
 where c.submitted_by=e.guardian and c.state='confirmed' and c.created_at<=e.closed
   and finance.allowed(a,o.course,'report');
 if ids is null then return null;end if;
 insert into liveschool_internal.guardian_handoffs(closure,operator_id,verification_ref,claims)
 values(e.id,a,ref,ids) returning id into k;
 return jsonb_build_object('issue',k,'receipts',rows_json);
exception when unique_violation then return null;
end $$;
revoke all on function public.guardian_handoff(uuid,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_handoff(uuid,text,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
