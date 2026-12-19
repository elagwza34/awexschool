begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $guard$ begin if not not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('publish_term','term_catalog','quote_term','accept_term')) then raise exception 'Unexpected existing RPC';end if;end $guard$;
create function public.publish_term(p_label text,p_term text,p_items jsonb,p_multi bigint,p_full bigint)
returns uuid language plpgsql security definer set search_path='' as $$
declare r record; g text; lang text; subjects text[]:='{}'; k uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege; end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 then raise exception 'empty_package'; end if;
 perform pg_advisory_xact_lock(hashtextextended('publish-term',0));
 for r in select q.*,c.grade_id,c.track,c.subject_id,o.course,o.price_minor,o.group_id
 from jsonb_to_recordset(p_items) as q(offer uuid,policy text,path bigint,minimum bigint,content bigint)
 left join finance.offers o on o.id=q.offer and o.published_at is not null and o.retired_at is null
 left join public.courses c on c.id=o.course and c.status='published' loop
 if r.group_id is null or r.grade_id is null or r.subject_id is null or r.track is null
 or not coalesce(finance.allowed(auth.uid(),r.course,'offers'),false)
 or (g is not null and (g<>r.grade_id or lang<>r.track)) or r.subject_id=any(subjects)
 or r.policy is null or r.policy not in ('fixed','proportional','hybrid')
 or r.minimum is null or r.minimum<0 or r.minimum>coalesce(r.path,r.price_minor)
 or (r.policy='hybrid' and (r.content is null or r.content<0 or r.content>coalesce(r.path,r.price_minor)))
 or exists(select from finance.term_packages p cross join lateral jsonb_array_elements(p.items) i
 where p.retired is null and i->>'offer'=r.offer::text)
 then raise exception 'invalid_term_item'; end if;
 g:=r.grade_id; lang:=r.track; subjects:=array_append(subjects,r.subject_id);
 end loop;
 insert into finance.term_packages(label,term,items,multi_discount,term_discount,grade,track,author)
 values(trim(p_label),trim(p_term),p_items,p_multi,p_full,g,lang,auth.uid()) returning id into k;
 perform finance.log('term_published',k,null,p_items,'Admin published term');
 return k;
end $$;

create function public.term_catalog() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'label',p.label,'stage',g.stage_id,'grade',g.id,
 'track',p.track,'term',p.term,'items',(select jsonb_agg(jsonb_build_object('offer',o.id,'title',c.title,'policy',i->>'policy',
 'base',coalesce(i->>'path',o.price_minor::text)) order by c.title) from jsonb_array_elements(p.items) i
 join finance.offers o on o.id=(i->>'offer')::uuid join public.courses c on c.id=o.course)) order by p.published desc),'[]')
 from finance.term_packages p join public.grades g on g.id=p.grade
 where p.retired is null and liveschool_internal.messaging_active(auth.uid(),array['student','admin']);
$$;

create function public.quote_term(p_package uuid,p_kind text,p_offers uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pack finance.term_packages; r record; lines jsonb:='[]'; line jsonb; total numeric:=0; final_total numeric:=0;
 discount numeric; n int; remaining int; uncertain int; d numeric; base numeric; numerator numeric;
 denom numeric; fixed_component numeric; price numeric; amount bigint; result jsonb:='[]';
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['student']),false) then raise insufficient_privilege; end if;
 select * into strict pack from finance.term_packages where id=p_package and retired is null for share;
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

create function public.accept_term(p_package uuid,p_kind text,p_offers uuid[],p_request uuid,p_quote jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); line jsonb; item finance.offers; q jsonb; prior finance.bookings; k uuid;
begin
 if p_request is null or not coalesce(liveschool_internal.messaging_active(actor,array['student']) and finance.student_scope(actor,actor),false) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended('basket:'||actor::text,0));
 select * into prior from finance.bookings where id=p_request;
 if found then
 if prior.payer<>actor or prior.snapshot is distinct from p_quote or prior.package<>p_package or prior.snapshot->>'kind'<>p_kind then raise exception 'request_mismatch'; end if;
 return prior.id;
 end if;
 q:=public.quote_term(p_package,p_kind,p_offers);
 if q is distinct from p_quote then raise exception 'stale_quote'; end if;
 insert into finance.bookings(id,package,student,payer,snapshot) values(p_request,p_package,actor,actor,q);
 for line in select value from jsonb_array_elements(q->'lines') loop
 select * into strict item from finance.offers where id=(line->>'offer')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||item.group_id::text,0));
 if exists(select from finance.orders o left join finance.entitlements e on e.order_id=o.id
 where o.student=actor and o.course=item.course and o.group_id is not null and
 ((e.order_id is null and o.cancelled_at is null) or (e.revoked_at is null and e.grace_ends_at>now()))) then raise exception 'existing_group_subscription'; end if;
 insert into finance.orders(request_id,payer,student,offer,course,group_id,currency,price_minor,discount_minor,terms)
 values(gen_random_uuid(),actor,actor,item.id,item.course,item.group_id,item.currency,(line->>'amount')::bigint,0,
 jsonb_build_object('title',item.title,'kind',item.kind,'duration_days',item.duration_days,'grace_days',item.grace_days,
 'access_not_before',item.access_not_before,'allocation',line->'allocation','booking',p_request,'pricing',line))
 returning id into k;
 insert into finance.booking_items values(p_request,line->>'subject',k);
 perform finance.activate(k);
 end loop;
 perform finance.log('booking_accepted',p_request,null,q,'Student accepted quote');
 return p_request;
end $$;

create or replace function public.finance_place_order(p_offer uuid,p_student uuid,p_request uuid,p_code text default null,p_renewal uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare item finance.offers; prior finance.orders; promo finance.coupons; actor uuid:=auth.uid(); order_key uuid; discount bigint:=0;
begin
  if p_request is null or not finance.student_scope(actor,p_student)
    then raise exception 'finance_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||p_request::text,0));
  select id into order_key from finance.orders where payer=actor and request_id=p_request;
  if found then
    if not exists(select from finance.orders where id=order_key and offer=p_offer and student=p_student and renewal_of is not distinct from p_renewal)
      then raise exception 'order_request_mismatch' using errcode='22023'; end if;
    return order_key;
  end if;

  select * into item from finance.offers o where o.id=p_offer and o.published_at is not null and o.retired_at is null
    and o.available_from<=clock_timestamp() and (o.available_until is null or o.available_until>clock_timestamp()) for share;
  if not found or not exists(select 1 from public.courses where id=item.course and status='published')
    or (item.group_id is not null and not exists(select 1 from public.learning_groups where id=item.group_id and active))
    then raise exception 'finance_offer_unavailable' using errcode='22023'; end if;

  if exists(select from finance.term_packages p cross join lateral jsonb_array_elements(p.items) i
    where p.retired is null and i->>'offer'=item.id::text) then raise exception 'use_term_booking'; end if;
  if item.group_id is null and item.remedial_id is null then
    raise exception 'standalone_course_disabled' using errcode='22023';
  end if;
  if item.group_id is not null and p_renewal is null then
    perform pg_advisory_xact_lock(hashtextextended(p_student::text||':'||item.group_id::text,0));
    if exists(select from finance.orders o left join finance.entitlements e on e.order_id=o.id
      where o.student=p_student and (o.group_id=item.group_id or e.group_id=item.group_id) and
        ((e.order_id is null and o.cancelled_at is null) or (e.revoked_at is null and e.grace_ends_at>now())))
      then raise exception 'existing_group_subscription' using errcode='22023'; end if;
  end if;
  if p_renewal is not null then
    select * into prior from finance.orders where id=p_renewal and payer=actor and student=p_student and course=item.course
      and group_id is not distinct from item.group_id and terms->>'kind'=item.kind for update;
    if not found or not exists(select 1 from finance.entitlements where order_id=prior.id and revoked_at is null and suspended_at is null)
      then raise exception 'finance_invalid_renewal' using errcode='22023'; end if;
  end if;

  if nullif(trim(p_code),'') is not null then
    select * into promo from finance.coupons where offer=item.id and code=upper(trim(p_code)) and enabled
      and starts_at<=clock_timestamp() and ends_at>clock_timestamp()
      and (restricted_payer is null or restricted_payer=actor) for update;
    if not found or (select count(*) from finance.orders where coupon=promo.id and cancelled_at is null)>=promo.maximum_uses
      or (select count(*) from finance.orders where coupon=promo.id and cancelled_at is null and payer=actor)>=promo.per_payer
      then raise exception 'finance_coupon_unavailable' using errcode='22023'; end if;
    discount:=least(item.price_minor,coalesce(promo.fixed_minor,item.price_minor*promo.percent_bps/10000));
  end if;

  if item.group_id is not null then
    perform 1 from public.learning_groups g join public.courses c on c.id=g.course_id
      where g.id=item.group_id and g.course_id=item.course and g.active and g.teacher_id is not null
      and c.grade_id is not null and c.subject_id is not null and c.track in ('arabic','languages')
      and g.weekday between 1 and 7 and g.starts_at_local is not null and g.timezone='Africa/Cairo'
      for share of g,c;
    if not found then raise exception 'incomplete_group' using errcode='22023'; end if;
  end if;
  insert into finance.orders(request_id,payer,student,offer,course,group_id,currency,price_minor,discount_minor,terms,coupon,renewal_of)
  values(p_request,actor,p_student,item.id,item.course,item.group_id,item.currency,item.price_minor,discount,
    jsonb_build_object('title',item.title,'kind',item.kind,'duration_days',item.duration_days,'grace_days',item.grace_days,
      'access_not_before',item.access_not_before) || case when item.group_id is null then '{}'::jsonb else
        jsonb_build_object('allocation',finance.group_snapshot(item.group_id)) end,promo.id,p_renewal) returning id into order_key;
  perform finance.activate(order_key);
  return order_key;
end;
$$;
revoke all on function public.term_catalog(),public.publish_term(text,text,jsonb,bigint,bigint),public.quote_term(uuid,text,uuid[]),public.accept_term(uuid,text,uuid[],uuid,jsonb) from public,anon;
grant execute on function public.term_catalog(),public.publish_term(text,text,jsonb,bigint,bigint),public.quote_term(uuid,text,uuid[]),public.accept_term(uuid,text,uuid[],uuid,jsonb) to authenticated;

revoke all on function public.publish_term(p_label text, p_term text, p_items jsonb, p_multi bigint, p_full bigint) from public,anon,service_role;
grant execute on function public.publish_term(p_label text, p_term text, p_items jsonb, p_multi bigint, p_full bigint) to authenticated;
revoke all on function public.term_catalog() from public,anon,service_role;
grant execute on function public.term_catalog() to authenticated;
revoke all on function public.quote_term(p_package uuid, p_kind text, p_offers uuid[]) from public,anon,service_role;
grant execute on function public.quote_term(p_package uuid, p_kind text, p_offers uuid[]) to authenticated;
revoke all on function public.accept_term(p_package uuid, p_kind text, p_offers uuid[], p_request uuid, p_quote jsonb) from public,anon,service_role;
grant execute on function public.accept_term(p_package uuid, p_kind text, p_offers uuid[], p_request uuid, p_quote jsonb) to authenticated;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('publish_term','public.publish_term(p_label text, p_term text, p_items jsonb, p_multi bigint, p_full bigint) -> uuid','authenticated'),
('term_catalog','public.term_catalog() -> jsonb','authenticated'),
('quote_term','public.quote_term(p_package uuid, p_kind text, p_offers uuid[]) -> jsonb','authenticated'),
('accept_term','public.accept_term(p_package uuid, p_kind text, p_offers uuid[], p_request uuid, p_quote jsonb) -> uuid','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if exists(select from finance.orders) or exists(select from finance.entitlements) or exists(select from finance.postings) or exists(select from finance.offers) then raise exception 'Reconcile live orders first';end if; if has_function_privilege('anon','public.finance_place_order(uuid,uuid,uuid,text,uuid)','execute') then raise exception 'Anonymous order';end if;
end $verify$;
rollback;
select not exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('publish_term','term_catalog','quote_term','accept_term')) as rolled_back;
