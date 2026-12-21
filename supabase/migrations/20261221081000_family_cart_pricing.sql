begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- Admin opts in explicitly. Each immutable revision replaces the previous configuration.
create table finance.sibling_rules(
 revision bigint generated always as identity primary key, author uuid not null, configured timestamptz not null default clock_timestamp(),
 offers uuid[] not null,minimum_children integer not null check(minimum_children>=2),
 fixed_minor bigint not null check(fixed_minor>=0 and fixed_minor%100=0),expires timestamptz,reason text not null
);
alter table finance.sibling_rules enable row level security;
revoke all on finance.sibling_rules from public,anon,authenticated,service_role;

create function public.sibling_rule_options() returns jsonb language sql stable security definer set search_path='' as $$
 select case when liveschool_internal.messaging_active(auth.uid(),array['admin']) then jsonb_build_object(
 'rule',(select to_jsonb(r)-'author' from finance.sibling_rules r order by revision desc limit 1),
 'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'price',o.price_minor::text) order by o.title,o.id)
 from finance.offers o where o.group_id is not null and o.remedial_id is null and o.retired_at is null and o.published_at is not null
 and o.price_minor>0 and not exists(select from finance.term_packages b cross join lateral jsonb_array_elements(b.items) z
    where b.retired is null and z->>'offer'=o.id::text)),'[]')) end
$$;
create function public.configure_sibling_rule(p_revision bigint,p_offers uuid[],p_minimum integer,p_minor bigint,p_expires timestamptz,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if liveschool_internal.messaging_active(auth.uid(),array['admin']) is not true
 or coalesce(length(trim(p_reason)),0) not between 3 and 400 or p_offers is null or p_minor is null or p_minor<0 or p_minor%100<>0 then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('finance-sibling-rule',0));
 if p_revision is distinct from coalesce((select max(revision) from finance.sibling_rules),0) then return false;end if;
 if p_minor>0 and (p_minimum is null or p_minimum<2 or cardinality(p_offers)=0 or p_expires is null or not isfinite(p_expires) or p_expires<=clock_timestamp()
 or cardinality(p_offers)<>(select count(*) from jsonb_array_elements(public.sibling_rule_options()->'offers') r
  where (r->>'id')::uuid=any(p_offers) and (r->>'price')::bigint>p_minor)) then return false;end if;
 insert into finance.sibling_rules(author,offers,minimum_children,fixed_minor,expires,reason)
 values(auth.uid(),case when p_minor=0 then '{}'::uuid[] else p_offers end,case when p_minor=0 then 2 else p_minimum end,p_minor,
 case when p_minor>0 then p_expires end,trim(p_reason));
 return true;
end $$;

create function public.family_cart_quote(p_lines jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg finance.sibling_rules; eligible integer; offer_row record; result jsonb:='[]'; cut bigint;
begin
 if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 50
 or liveschool_internal.messaging_active(auth.uid(),array['parent']) is not true then return null;end if;
 if exists(select from jsonb_to_recordset(p_lines) x(student uuid,offer uuid) join finance.offers f on f.id=x.offer
 group by x.student,f.group_id having count(*)>1) then return null;end if;
 select * into cfg from finance.sibling_rules order by revision desc limit 1;
 select count(distinct x.student) into eligible from jsonb_to_recordset(p_lines) x(student uuid,offer uuid)
 where x.offer=any(cfg.offers);
 for offer_row in select f.id,x.student,f.price_minor,f.group_id,f.available_until
   from jsonb_to_recordset(p_lines) x(student uuid,offer uuid,price bigint)
   join finance.offers f on f.id=x.offer and f.price_minor=x.price and f.price_minor>0
   join public.learning_groups g on g.id=f.group_id and g.active
   join public.courses c on c.id=f.course and c.status='published' and c.id=g.course_id
   where f.published_at is not null and f.retired_at is null and f.remedial_id is null and f.available_from<=clock_timestamp()
    and (f.available_until is null or f.available_until>clock_timestamp())
    and not exists(select from finance.term_packages b cross join lateral jsonb_array_elements(b.items) z
      where b.retired is null and z->>'offer'=f.id::text)
   order by f.group_id,x.student,f.id
 loop
   if offer_row.student=auth.uid() or liveschool_internal.scoped_buyer('booking',auth.uid(),offer_row.student) is not true then return null;end if;
   cut:=case when cfg.expires>clock_timestamp() and eligible>=cfg.minimum_children and offer_row.id=any(cfg.offers) then cfg.fixed_minor else 0 end;
   if cut>=offer_row.price_minor then return null; end if;
   result:=result||jsonb_build_object('student',offer_row.student,'offer',offer_row.id,'amount',offer_row.price_minor::text,
    'discount',cut::text,'net',(offer_row.price_minor-cut)::text,'revision',coalesce(cfg.revision,0),'until',least(offer_row.available_until,
     case when cut>0 then cfg.expires end));
 end loop;
 if jsonb_array_length(result)<>jsonb_array_length(p_lines) then return null;end if;
 return result;
end $$;

create function public.checkout_family_quote(p_request uuid,p_lines jsonb,p_quote jsonb)
returns uuid[] language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); before_cart liveschool_internal.guardian_carts; fresh jsonb;
 row_item record; code_value text; receipt uuid; ids uuid[]:='{}'; seats int;
begin
 if p_request is null or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 50
 or liveschool_internal.messaging_active(a,array['parent']) is not true then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended('family:'||a::text||p_request::text,0));
 for row_item in select distinct student from jsonb_to_recordset(p_lines) x(student uuid) order by student loop
   perform 1 from public.guardian_links where guardian_id=a and student_id=row_item.student for share;
   if not found or a=row_item.student or liveschool_internal.scoped_buyer('booking',a,row_item.student) is not true then raise insufficient_privilege;end if;
   perform pg_advisory_xact_lock(hashtextextended('family-learner:'||row_item.student::text,0));
 end loop;
 select * into before_cart from liveschool_internal.guardian_carts where payer=a and request=p_request;
 if found then
   if before_cart.lines<>jsonb_build_object('lines',p_lines,'quote',p_quote) then raise exception 'changed_cart';end if;
   return before_cart.orders;
 end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('finance-sibling-rule',0));
 fresh:=public.family_cart_quote(p_lines);
 if fresh is null or fresh is distinct from p_quote then raise exception 'stale_cart';end if;
 for row_item in select f.group_id,x.* from jsonb_to_recordset(fresh) x(student uuid,offer uuid,discount bigint,net bigint,until timestamptz)
   join finance.offers f on f.id=x.offer order by f.group_id,x.student,f.id for share of f
 loop
   select capacity into seats from public.learning_groups where id=row_item.group_id and active for update;
   if seats is null or seats-liveschool_internal.learning_group_seats_used(row_item.group_id)<
      (select count(*) from jsonb_to_recordset(fresh) z(offer uuid) join finance.offers f on f.id=z.offer where f.group_id=row_item.group_id)
     or exists(select from public.group_members where group_id=row_item.group_id and student_id=row_item.student)
     or exists(select from public.class_sessions x join public.class_sessions y on x.starts_at<y.ends_at and y.starts_at<x.ends_at
       where x.group_id=row_item.group_id and x.status='scheduled' and y.status='scheduled' and y.ends_at>now()
       and (exists(select from public.group_members where student_id=row_item.student and group_id=y.group_id)
         or exists(select from public.remedial_memberships where student_id=row_item.student and class_id=y.remedial_class_id and removed_at is null)
         or exists(select from jsonb_to_recordset(fresh) z(offer uuid,student uuid) join finance.offers f on f.id=z.offer
            where z.student=row_item.student and f.group_id=y.group_id and f.group_id<>row_item.group_id)))
     then raise exception 'unavailable_cart';end if;
   code_value:=null;
   if row_item.discount>0 then
     code_value:=upper(replace(gen_random_uuid()::text,'-',''));
     insert into finance.coupons(offer,code,fixed_minor,starts_at,ends_at,restricted_payer,maximum_uses,per_payer)
      values(row_item.offer,code_value,row_item.discount,clock_timestamp(),row_item.until,a,1,1);
   end if;
   receipt:=public.finance_place_order(row_item.offer,row_item.student,gen_random_uuid(),code_value,null);
   if not exists(select from finance.orders where id=receipt and student=row_item.student and payer=a and payable_minor=row_item.net
    and discount_minor=row_item.discount and group_id=row_item.group_id) then raise exception 'changed_cart';end if;
   if code_value is not null then update finance.coupons set enabled=false where offer=row_item.offer and code=code_value;end if;
   ids:=array_append(ids,receipt);
 end loop;
 if cardinality(ids)<>jsonb_array_length(fresh) then raise exception 'changed_cart';end if;
 insert into liveschool_internal.guardian_carts(payer,request,lines,orders) values(a,p_request,jsonb_build_object('lines',p_lines,'quote',fresh),ids);
 return ids;
end $$;
revoke all on function public.sibling_rule_options(),public.configure_sibling_rule(bigint,uuid[],integer,bigint,timestamptz,text),
 public.family_cart_quote(jsonb),public.checkout_family_quote(uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.sibling_rule_options(),public.configure_sibling_rule(bigint,uuid[],integer,bigint,timestamptz,text),
 public.family_cart_quote(jsonb),public.checkout_family_quote(uuid,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
