begin;
set local lock_timeout='4s';
create table finance.upgrade_policies(
 package uuid primary key references finance.term_windows, author uuid not null references public.profiles(user_id)
);
create table finance.credit_uses(
 source_order uuid references finance.orders, booking uuid references finance.bookings, amount bigint not null check(amount>0),
 released timestamptz, primary key(source_order,booking)
);
create unique index single_active_credit on finance.credit_uses(source_order) where released is null;
alter table finance.credit_uses enable row level security;
alter table finance.upgrade_policies enable row level security;
revoke all on finance.credit_uses,finance.upgrade_policies from public,anon,authenticated;

create function public.publish_upgradeable_term(p_label text,p_term text,p_items jsonb,p_multi bigint,p_full bigint,p_minutes integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 k:=public.publish_reserved_term(p_label,p_term,p_items,p_multi,p_full,p_minutes);
 insert into finance.upgrade_policies values(k,auth.uid());
 perform finance.log('upgrade_policy',k,null,'true','Net confirmed credit, proportional distribution by cumulative rounding');
 return k;
end $$;
revoke all on function public.publish_upgradeable_term(text,text,jsonb,bigint,bigint,integer) from public,anon;
grant execute on function public.publish_upgradeable_term(text,text,jsonb,bigint,bigint,integer) to authenticated;

-- Retain the existing entitlements. Only new offers enter the new basket.
create function finance.upgrade_quote(q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; candidate finance.orders; credits jsonb:='[]'; remaining jsonb:='[]'; priced jsonb:='[]';
 gross numeric; net numeric; credit numeric:=0; weight numeric:=0; due numeric; running numeric:=0; prior numeric:=0; cumulative numeric;
begin
 if not exists(select from finance.upgrade_policies where package=(q->>'package')::uuid) then raise exception 'upgrade_not_enabled';end if;
 for item in select value from jsonb_array_elements(q->'lines') order by value->>'offer' loop
   select o.* into candidate from finance.orders o join finance.booking_items i on i.order_id=o.id
   join finance.bookings b on b.id=i.booking join finance.entitlements e on e.order_id=o.id
   where o.payer=auth.uid() and o.student=auth.uid() and o.offer=(item->>'offer')::uuid
    and b.package=(q->>'package')::uuid and b.snapshot->>'kind' in ('single','multi')
    and o.cancelled_at is null and e.revoked_at is null and e.suspended_at is null
    and e.starts_at<=clock_timestamp() and e.grace_ends_at>clock_timestamp() order by o.id limit 1 for update of o;
   if not found then
     remaining:=remaining||item; weight:=weight+(item->>'amount')::numeric;
   else
     perform 1 from finance.claims where order_id=candidate.id order by id for update;
     if exists(select from finance.claims c join finance.refunds r on r.claim=c.id
         where c.order_id=candidate.id and r.rejected_at is null and r.settled_at is null)
       or exists(select from finance.credit_uses where source_order=candidate.id and released is null)
       then raise exception 'credit_review_required';end if;
     select sum(amount_minor) filter(where kind='collection'),sum(amount_minor) into gross,net
       from finance.postings where order_id=candidate.id and kind in ('collection','refund');
     if gross is distinct from candidate.payable_minor::numeric or net<=0 or net>gross then raise exception 'credit_review_required';end if;
     credit:=credit+net;
     credits:=credits||jsonb_build_object('source',candidate.id,'offer',candidate.offer,'net',net::text);
   end if;
 end loop;
 due:=(q->>'total')::numeric-credit;
 if credit<=0 or due<=0 or weight<=0 or mod(due,100)<>0 then raise exception 'credit_review_required';end if;
 for item in select value from jsonb_array_elements(remaining) loop
   running:=running+(item->>'amount')::numeric;
   cumulative:=round(due*running/(weight*100))*100;
   if cumulative-prior<greatest(1,(item->>'minimum')::numeric) then raise exception 'credit_review_required'; end if;
   priced:=priced||(item||jsonb_build_object('term_amount',item->>'amount','amount',(cumulative-prior)::bigint::text));
   prior:=cumulative;
 end loop;
 if prior<>due then raise exception 'credit_review_required';end if;
 return q||jsonb_build_object('kind','upgrade','credits',credits,'credit',credit::text,'term_total',q->>'total','total',due::text,'lines',priced);
end $$;

create function finance.bind_upgrade() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into finance.credit_uses(source_order,booking,amount)
 select (x->>'source')::uuid,new.id,(x->>'net')::bigint from jsonb_array_elements(new.snapshot->'credits') x;
 return new;
end $$;
create trigger bind_upgrade after insert on finance.bookings for each row when(new.snapshot->>'kind'='upgrade') execute function finance.bind_upgrade();

create function finance.credit_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='orders' then
   update finance.credit_uses u set released=clock_timestamp() from finance.booking_items i
    where i.order_id=new.id and i.booking=u.booking and u.released is null
    and not exists(select from finance.booking_items bi join finance.orders o on o.id=bi.order_id
      where bi.booking=i.booking and o.cancelled_at is null);
 else
   if exists(select from finance.credit_uses u join finance.claims c on c.order_id=u.source_order
     where c.id=new.claim and u.released is null) then raise exception 'upgrade_refund_review_required';end if;
 end if;
 return new;
end $$;
create trigger release_upgrade_credit after update of cancelled_at on finance.orders for each row
 when(old.cancelled_at is null and new.cancelled_at is not null) execute function finance.credit_guard();
create trigger review_upgrade_refund before update of settled_at on finance.refunds for each row
 when(old.settled_at is null and new.settled_at is not null) execute function finance.credit_guard();
revoke all on function finance.upgrade_quote(jsonb),finance.bind_upgrade(),finance.credit_guard() from public,anon,authenticated;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='quote_term') is distinct from 'b69ebfae1cd87cffdaf60b18bc537f5b' then raise exception 'definition drift: public.quote_term';end if;end $$;
create or replace function public.quote_term(p_package uuid,p_kind text,p_offers uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pack finance.term_packages; r record; lines jsonb:='[]'; line jsonb; total numeric:=0; final_total numeric:=0;
 discount numeric; n int; remaining int; uncertain int; d numeric; base numeric; numerator numeric;
 denom numeric; fixed_component numeric; price numeric; amount bigint; result jsonb:='[]';
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['student']),false) then raise insufficient_privilege; end if;
 select * into strict pack from finance.term_packages where id=p_package and retired is null for share;
 if p_kind='upgrade' then return finance.upgrade_quote(public.quote_term(p_package,'term','{}'));end if;
 if p_kind is null or p_kind not in ('single','multi','term') then raise exception 'invalid_kind'; end if;
 if p_kind='term' then select array_agg((i->>'offer')::uuid) into p_offers from jsonb_array_elements(pack.items) i; end if;
 if p_offers is null or cardinality(p_offers)<> (select count(distinct o) from unnest(p_offers) o)
 or (p_kind='single' and cardinality(p_offers)<>1) or (p_kind='multi' and cardinality(p_offers)<2) then raise exception 'invalid_selection'; end if;
 for r in select q.*,c.subject_id,c.id course,o.price_minor,o.group_id
 from jsonb_to_recordset(pack.items) as q(offer uuid,policy text,path bigint,minimum bigint,content bigint)
 join finance.offers o on q.offer=o.id join public.courses c on c.id=o.course
 join public.learning_groups g on g.id=o.group_id and g.course_id=c.id
 where q.offer=any(p_offers) and o.published_at is not null and o.retired_at is null and o.available_from<=clock_timestamp()
 and (o.available_until is null or o.available_until>clock_timestamp()) and c.status='published' and c.grade_id=pack.grade and c.track=pack.track
 and g.active and g.weekday between 1 and 7 and g.starts_at_local is not null and g.timezone='Africa/Cairo'
 and liveschool_internal.qualified(g.teacher_id,c.grade_id,c.subject_id)
 order by q.offer for share of o,c,g loop
 select count(*),count(*) filter(where status='scheduled' and starts_at>clock_timestamp()),
 count(*) filter(where not ((status='completed' and ends_at<=clock_timestamp()) or (status='scheduled' and starts_at>clock_timestamp())))
 into n,remaining,uncertain from public.class_sessions where group_id=r.group_id and status<>'cancelled';
 if uncertain>0 or n=0 then raise exception 'review_session_schedule'; end if;
 total:=total+coalesce(r.path,r.price_minor);
 lines:=lines||jsonb_build_object('offer',r.offer,'course',r.course,'subject',r.subject_id,'group',r.group_id,
 'original',r.price_minor::text,'path',r.path::text,'policy',r.policy,'content',r.content::text,'minimum',r.minimum::text,
 'n',n,'r',remaining,'allocation',finance.group_snapshot(r.group_id));
 end loop;
 discount:=case p_kind when 'term' then pack.term_discount when 'multi' then pack.multi_discount else 0 end;
 if jsonb_array_length(lines)<>cardinality(p_offers) or total<discount then raise exception 'unavailable_items'; end if;
 d:=greatest(total,1);
 for line in select value from jsonb_array_elements(lines) loop
 base:=coalesce(line->>'path',line->>'original')::numeric*(d-discount);
 n:=(line->>'n')::int; remaining:=(line->>'r')::int;
 fixed_component:=case when line->>'policy'='hybrid' then (line->>'content')::numeric*d else 0 end;
 if fixed_component>base or (line->>'minimum')::numeric*d>base then raise exception 'invalid_floor_or_component'; end if;
 denom:=n*d;
 numerator:=case when line->>'policy'='fixed' then base*n else fixed_component*n+(base-fixed_component)*remaining end;
 price:=greatest(numerator,(line->>'minimum')::numeric*denom);
 if mod(price,100*denom)=50*denom then raise exception 'half_pound_review'; end if;
 amount:=100*div(price+50*denom,100*denom);
 if amount<(line->>'minimum')::bigint then raise exception 'floor_rounding_conflict'; end if;
 final_total:=final_total+amount;
 result:=result||(line||jsonb_build_object('base_numerator',base::text,'base_denominator',d::text,'amount',amount::text));
 end loop;
 return jsonb_build_object('package',pack.id,'term',pack.term,'grade',pack.grade,'track',pack.track,'kind',p_kind,
 'discount',discount::text,'total',final_total::text,'lines',result);
end $$;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='term_catalog') is distinct from '0ae1c113b1c48d288a815dcbca0a808c' then raise exception 'definition drift: public.term_catalog';end if;end $$;
create or replace function public.term_catalog() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'label',p.label,'stage',g.stage_id,'grade',g.id,
 'upgradable',exists(select from finance.upgrade_policies where package=p.id),'track',p.track,'term',p.term,'items',(select jsonb_agg(jsonb_build_object('offer',o.id,'title',c.title,'policy',i->>'policy',
 'base',coalesce(i->>'path',o.price_minor::text)) order by c.title) from jsonb_array_elements(p.items) i
 join finance.offers o on o.id=(i->>'offer')::uuid join public.courses c on c.id=o.course)) order by p.published desc),'[]')
 from finance.term_packages p join public.grades g on g.id=p.grade
 where p.retired is null and liveschool_internal.messaging_active(auth.uid(),array['student','admin']);
$$;

commit;
