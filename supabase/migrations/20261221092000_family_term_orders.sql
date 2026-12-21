begin;
set local lock_timeout='3s';
set local statement_timeout='25s';
create table finance.family_quotes(
 quote uuid primary key references finance.term_quotes,guardian uuid not null,selected uuid[] not null
);
alter table finance.family_quotes enable row level security;
revoke all on finance.family_quotes from public,anon,authenticated,service_role;

-- Delegate only server-quoted packages selected by an authorized guardian.
create function finance.delegated_term(k uuid,a uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from finance.family_quotes where quote=k and guardian=a)
$$;
revoke all on function finance.delegated_term(uuid,uuid) from public,anon,authenticated,service_role;

create function finance.matches_family_term(u uuid,k uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid()<>u and liveschool_internal.scoped_buyer('booking',auth.uid(),u) and exists(
  select from finance.term_packages p join finance.term_windows w on w.package=p.id
  join (select grade from liveschool_internal.learner_changes where student=u and applied_at is not null order by applied_at desc limit 1) latest on latest.grade=p.grade
  where p.id=k and p.retired is null and p.track=(select d.track from liveschool_internal.learner_changes c
   join liveschool_internal.learner_details d on d.request=c.request where c.student=u and c.applied_at is not null
   order by c.applied_at desc limit 1))
$$;
revoke all on function finance.matches_family_term(uuid,uuid) from public,anon,authenticated,service_role;

do $change$
declare body text; k text; h text; expected text;
begin
 for k,expected in select * from (values
 ('public.accept_term','f2947a76d6d72d2b9ff69a05ec291039'),
 ('public.family_stages','5806a7980041f659390ee2d8915a7779'),
 ('public.finance_submit_payment','02bd73df62ef605112c463fec69d294f'),
 ('public.pay_stage','72c8f0bce37da0ca1da8b2381d044690'),
 ('public.quote_term','f107035e61e8c892c22309a47abdda0c'),
 ('public.review_paid_booking','e8310ee8b8222c50fd7f7a2f43e3194c'),
 ('public.student_installments','61023882cc67ba6243783ff82587250d'),
 ('finance.submit_line','063703e5c010fd3a0cef134717f618ec')
 ) vals(name,hash) loop
 select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict body,h from pg_proc
 where pronamespace=split_part(k,'.',1)::regnamespace and proname=split_part(k,'.',2);
 if h<>expected then raise exception 'drift % %',k,h;end if;
 case k
 when 'public.quote_term' then
  body:=replace(body,'public.quote_term(p_package uuid','finance.quote_for(learner uuid, p_package uuid');
  body:=replace(body,'messaging_active(auth.uid(),','messaging_active(learner,');
  body:=replace(body,'if p_kind=''upgrade'' then','if p_kind=''upgrade'' and learner<>auth.uid() then raise insufficient_privilege;end if; if p_kind=''upgrade'' then');
 when 'public.accept_term' then
  body:=replace(body,'public.accept_term(p_package uuid','finance.accept_for(learner uuid, p_package uuid');
  body:=replace(body,'actor uuid:=auth.uid()','actor uuid:=learner');
  body:=replace(body,'prior.payer<>actor','prior.student<>actor or prior.payer<>auth.uid()');
  body:=replace(body,'q:=public.quote_term(p_package','q:=finance.quote_for(learner,p_package');
  body:=replace(body,'p_package,actor,actor,q','p_package,actor,auth.uid(),q');
  body:=replace(body,'gen_random_uuid(),actor,actor,item.id','gen_random_uuid(),auth.uid(),actor,item.id');
 when 'public.finance_submit_payment' then
  body:=replace(body,'bb.remedial_class is not null and liveschool_internal','(bb.remedial_class is not null or finance.delegated_term(bb.id,bb.payer)) and liveschool_internal');
 when 'public.review_paid_booking' then
  body:=replace(body,'basket.payer<>basket.student','(basket.payer<>basket.student and not finance.delegated_term(basket.id,basket.payer))');
 when 'public.family_stages','finance.submit_line' then
  body:=replace(body,'b.student=b.payer','(b.student=b.payer or finance.delegated_term(b.id,b.payer))');
 when 'public.pay_stage' then
  body:=replace(body,'a.student=a.payer','(a.student=a.payer or finance.delegated_term(a.id,a.payer))');
 when 'public.student_installments' then
  body:=replace(body,'b.student=auth.uid() and b.payer=auth.uid()', 'b.student=auth.uid() and (b.payer=auth.uid() or (finance.delegated_term(b.id,b.payer) and p.schedule->0 ? ''seq''))');
 end case;
 execute body;
 end loop;
end $change$;
revoke all on function finance.quote_for(uuid,uuid,text,uuid[]),finance.accept_for(uuid,uuid,text,uuid[],uuid,jsonb) from public,anon,authenticated,service_role;
create or replace function public.quote_term(p_package uuid,p_kind text,p_offers uuid[]) returns jsonb
language sql security definer set search_path='' as $$ select finance.quote_for(auth.uid(),p_package,p_kind,p_offers) $$;
create or replace function public.accept_term(p_package uuid,p_kind text,p_offers uuid[],p_request uuid,p_quote jsonb) returns uuid
language sql security definer set search_path='' as $$ select finance.accept_for(auth.uid(),p_package,p_kind,p_offers,p_request,p_quote) $$;

create function public.family_packages() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('student',l.student_id,'id',p.id,'title',p.label,'term',p.term,'grade',g.name,'track',p.track,
 'items',(select jsonb_agg(jsonb_build_object('id',o.id,'title',c.title) order by c.title,o.id)
 from jsonb_array_elements(p.items) j join finance.offers o on o.id=(j->>'offer')::uuid join public.courses c on c.id=o.course))
 order by p.published desc),'[]') from public.guardian_links l cross join finance.term_packages p join public.grades g on g.id=p.grade
 where l.guardian_id=auth.uid() and finance.matches_family_term(l.student_id,p.id)
$$;

create function public.family_term_price(p_student uuid,p_package uuid,p_offers uuid[],p_full boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k uuid; q jsonb; expiry timestamptz; kind text;
begin
 if p_full is null or p_offers is null or finance.matches_family_term(p_student,p_package) is not true then raise insufficient_privilege;end if;
 kind:=case when p_full then 'term' when cardinality(p_offers)=1 then 'single' else 'multi' end;
 q:=finance.quote_for(p_student,p_package,kind,p_offers);
 select clock_timestamp()+make_interval(mins=>minutes) into strict expiry from finance.term_windows where package=p_package;
 insert into finance.term_quotes(student,package,snapshot,valid_until) values(p_student,p_package,q,expiry) returning id into k;
 insert into finance.family_quotes values(k,auth.uid(),p_offers);
 return jsonb_build_object('student',p_student,'offer',k,'package',p_package,'amount',q->>'total','net',q->>'total','until',expiry,
 'lines',(select jsonb_agg(jsonb_build_object('offer',z->>'offer','amount',z->>'amount')) from jsonb_array_elements(q->'lines') z));
end $$;
create function public.checkout_family_packages(p_request uuid,p_terms uuid[],p_lines jsonb,p_quote jsonb)
returns uuid[] language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); r record; ids uuid[]:='{}'; prior liveschool_internal.guardian_carts; payload jsonb; seen int:=0;
begin
 if p_request is null or coalesce(cardinality(p_terms),0) not between 1 and 50 or jsonb_typeof(p_lines) is distinct from 'array'
 or cardinality(p_terms)+jsonb_array_length(p_lines)>50 or liveschool_internal.messaging_active(a,array['parent']) is not true then raise insufficient_privilege;end if;
 payload:=jsonb_build_object('terms',p_terms,'services',p_lines,'quote',p_quote);
 perform pg_advisory_xact_lock(hashtextextended('family:'||a::text||p_request::text,0));
 select * into prior from liveschool_internal.guardian_carts where request=p_request and payer=a;
 if prior.lines is not null and prior.lines<>payload then raise exception 'changed_cart';end if;
 for r in select student_id from (
  select q.student student_id from finance.term_quotes q join finance.family_quotes f on f.quote=q.id where q.id=any(p_terms) and f.guardian=a
  union select student from jsonb_to_recordset(p_lines) x(student uuid)) z order by student_id loop
  perform 1 from public.guardian_links l where l.student_id=r.student_id and l.guardian_id=a for share;
  if not found or liveschool_internal.scoped_buyer('booking',a,r.student_id) is not true then raise insufficient_privilege;end if;
  perform pg_advisory_xact_lock(hashtextextended('basket:'||r.student_id::text,0));
 end loop;
 if prior.lines is not null then return prior.orders;end if;
 for r in select q.*,f.selected from finance.term_quotes q join finance.family_quotes f on f.quote=q.id
 where q.id=any(p_terms) and f.guardian=a order by q.student,q.id for update of q loop
  if finance.matches_family_term(r.student,r.package) is not true or r.valid_until<=clock_timestamp()
    or exists(select from finance.bookings where id=r.id) then raise exception 'stale_cart';end if;
  if exists(select from jsonb_array_elements(r.snapshot->'lines') z join public.class_sessions c on c.group_id=(z->>'group')::uuid
   join public.class_sessions h on c.starts_at<h.ends_at and h.starts_at<c.ends_at
   where c.status='scheduled' and h.status='scheduled' and c.ends_at>now() and (
    exists(select from public.remedial_memberships m where m.class_id=h.remedial_class_id and m.student_id=r.student and m.removed_at is null)
    or exists(select from jsonb_to_recordset(p_lines) x(student uuid,offer uuid,session uuid) join finance.offers o on o.id=x.offer
      where x.student=r.student and (h.id=x.session or h.group_id=o.group_id)))) then raise exception 'schedule_conflict';end if;
  perform finance.accept_for(r.student,r.package,r.snapshot->>'kind',r.selected,r.id,r.snapshot);
  ids:=array_append(ids,r.id);
  seen:=seen+1;
 end loop;
 if seen<>cardinality(p_terms) then raise insufficient_privilege;end if;
 if jsonb_array_length(p_lines)>0 then ids:=ids||public.checkout_family_services(gen_random_uuid(),p_lines,p_quote);end if;
 insert into liveschool_internal.guardian_carts(payer,request,lines,orders) values(a,p_request,payload,ids);
 return ids;
end $$;
revoke all on function public.family_packages(),public.family_term_price(uuid,uuid,uuid[],boolean),public.checkout_family_packages(uuid,uuid[],jsonb,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.family_packages(),public.family_term_price(uuid,uuid,uuid[],boolean),public.checkout_family_packages(uuid,uuid[],jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
