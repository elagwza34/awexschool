
create function public.finance_manual_discount(p_offer uuid,p_payer uuid,p_minor bigint,p_expires timestamptz,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare item finance.offers; coupon_key uuid; code text;
begin
 select * into item from finance.offers where id=p_offer;
 if not finance.allowed(auth.uid(),item.course,'discounts')
  or not liveschool_internal.messaging_active(p_payer,array['student','parent'])
  or p_minor is null or p_minor not between 1 and item.price_minor
  or p_expires is null or p_expires<=clock_timestamp() or nullif(trim(p_reason),'') is null
 then raise exception 'finance_denied' using errcode='42501'; end if;
 code:=upper(replace(gen_random_uuid()::text,'-',''));
 insert into finance.coupons(offer,code,fixed_minor,starts_at,ends_at,maximum_uses,per_payer,restricted_payer)
  values(item.id,code,p_minor,clock_timestamp(),p_expires,1,1,p_payer) returning id into coupon_key;
 perform finance.log('manual_discount',coupon_key,null,jsonb_build_object('offer',p_offer,'payer',p_payer,'amount_minor',p_minor),trim(p_reason));
 return code;
end;
$$;

create function public.finance_accounting_recognition(p_order uuid,p_request uuid,p_minor bigint,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.orders; existing numeric; collected numeric;
begin
 select * into item from finance.orders where id=p_order for update;
 if not finance.allowed(auth.uid(),item.course,'accounting') or p_request is null or p_minor is null or p_minor=0
   or nullif(trim(p_reason),'') is null
 then raise exception 'finance_denied' using errcode='42501'; end if;
 if exists(select 1 from finance.postings where kind='revenue_recognized' and source=p_request and order_id=item.id and actor=auth.uid())
 then return false; end if;
 select coalesce(sum(amount_minor) filter(where kind='revenue_recognized'),0),
  coalesce(sum(amount_minor) filter(where kind in ('collection','refund')),0) into existing,collected
 from finance.postings where order_id=item.id;
 if existing+p_minor<0 or (p_minor>0 and existing+p_minor>collected)
 then raise exception 'finance_recognition_exceeds_balance' using errcode='22023'; end if;
 insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
 values(item.course,item.group_id,item.currency,'revenue_recognized',p_minor,item.id,p_request,auth.uid());
 perform finance.log('revenue_recognized',item.id,to_jsonb(existing),to_jsonb(existing+p_minor),trim(p_reason));
 return true;
end;
$$;

create function public.finance_accounting_summary(p_from timestamptz,p_until timestamptz)
returns table(course uuid,group_id uuid,currency text,recognized_minor text,outstanding_payables_minor text)
language sql stable security definer set search_path='' as $$
 with scopes as (
   select o.course,o.group_id,o.currency from finance.orders o
   where liveschool_internal.messaging_active(auth.uid(),array['owner']) or finance.allowed(auth.uid(),o.course,'report')
   union
   select p.course,p.group_id,p.currency from finance.postings p
   where liveschool_internal.messaging_active(auth.uid(),array['owner']) or finance.allowed(auth.uid(),p.course,'report')
 )
 select s.course,s.group_id,s.currency,
   coalesce((select sum(p.amount_minor) from finance.postings p where p.course=s.course and p.group_id is not distinct from s.group_id
     and p.currency=s.currency and p.kind='revenue_recognized' and p.posted_at>=p_from and p.posted_at<p_until),0)::text,
   coalesce((select sum(o.payable_minor) from finance.orders o where o.course=s.course and o.group_id is not distinct from s.group_id
     and o.currency=s.currency and o.cancelled_at is null and o.created_at<p_until
     and not exists(select 1 from finance.postings p where p.order_id=o.id and p.kind='collection' and p.posted_at<p_until)),0)::text
 from scopes s;
$$;

revoke all on function public.finance_manual_discount(uuid,uuid,bigint,timestamptz,text),
 public.finance_accounting_recognition(uuid,uuid,bigint,text),public.finance_accounting_summary(timestamptz,timestamptz)
 from public,anon,authenticated;
grant execute on function public.finance_manual_discount(uuid,uuid,bigint,timestamptz,text),
 public.finance_accounting_recognition(uuid,uuid,bigint,text),public.finance_accounting_summary(timestamptz,timestamptz)
 to authenticated;
