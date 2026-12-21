begin;
set local lock_timeout='3s';
set local statement_timeout='25s';

-- Move the student engine behind two private implementations. Keep callers and grants intact.
do $change$
declare body text; h text;
begin
 select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict body,h from pg_proc
 where oid='public.remedial_booking_options(uuid)'::regprocedure;
 if h<>'1fe8c21a28c2244021a41545838160c3' then raise exception 'options drift %',h;end if;
 body:=replace(body,'public.remedial_booking_options(p_class uuid)','finance.session_options_for(p_class uuid, learner uuid)');
 execute replace(body,'auth.uid()','learner');
 select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict body,h from pg_proc
 where oid='public.book_remedial_sessions(uuid,uuid,uuid[],uuid)'::regprocedure;
 if h<>'24b2c523e761aae8e627b609107bacb8' then raise exception 'booking drift %',h;end if;
 body:=replace(body,'public.book_remedial_sessions(','finance.book_sessions_for(learner uuid, ');
 body:=replace(body,'actor uuid:=auth.uid()','actor uuid:=learner');
 body:=replace(body,'if previous.student<>actor','if previous.payer<>auth.uid() or previous.student<>actor');
 body:=replace(body,'public.remedial_booking_options(p_class)','finance.session_options_for(p_class,actor)');
 body:=replace(body,'p_class,actor,actor,snapshot','p_class,actor,auth.uid(),snapshot');
 body:=replace(body,'gen_random_uuid(),actor,actor,item.id','gen_random_uuid(),auth.uid(),actor,item.id');
 execute body;

 select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict body,h from pg_proc
 where oid='public.finance_submit_payment(uuid,uuid,text,uuid,text)'::regprocedure;
 if h<>'4a09ee7f264ad755a2d3ffb839b1b5d3' then raise exception 'collection drift %',h;end if;
 execute replace(body,'line.student<>auth.uid()', $s$(line.student<>auth.uid() and not exists(
   select from finance.bookings bb where bb.id=basket and bb.student=line.student and bb.payer=auth.uid()
    and bb.remedial_class is not null and liveschool_internal.scoped_buyer('payments',auth.uid(),line.student)))$s$);
end $change$;
revoke all on function finance.session_options_for(uuid,uuid),finance.book_sessions_for(uuid,uuid,uuid,uuid[],uuid)
 from public,anon,authenticated,service_role;
create or replace function public.remedial_booking_options(p_class uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select finance.session_options_for(p_class,auth.uid())
$$;
create or replace function public.book_remedial_sessions(p_class uuid,p_offer uuid,p_sessions uuid[],p_request uuid)
returns uuid language sql security definer set search_path='' as $$
 select finance.book_sessions_for(auth.uid(),p_class,p_offer,p_sessions,p_request)
$$;

create function public.family_session_choices() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x.opts||jsonb_build_object('student',m.student_id,'class',r.id,'name',r.name)
  order by r.name,m.student_id),'[]')
 from public.remedial_memberships m join public.remedial_classes r on r.id=m.class_id
 cross join lateral (select finance.session_options_for(r.id,m.student_id) opts) x
 where m.removed_at is null and auth.uid()<>m.student_id and liveschool_internal.scoped_buyer('booking',auth.uid(),m.student_id)
 and jsonb_array_length(x.opts->'sessions')>0
$$;

create function public.family_service_quote(p_lines jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare direct jsonb; prices jsonb:='[]'; l record; opts jsonb;
begin
 if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 50
 or liveschool_internal.messaging_active(auth.uid(),array['parent']) is not true then return null;end if;
 select jsonb_agg(z order by pos) into direct from jsonb_array_elements(p_lines) with ordinality f(z,pos) where not z?'session';
 if direct is not null then
   prices:=public.family_cart_quote(direct);
   if prices is null then return null;end if;
 end if;
 for l in select * from jsonb_to_recordset(p_lines) x(student uuid,offer uuid,session uuid,price bigint,class uuid)
   where session is not null order by student,class,session loop
  if l.student=auth.uid() or liveschool_internal.scoped_buyer('booking',auth.uid(),l.student) is not true then return null;end if;
  opts:=finance.session_options_for(l.class,l.student);
  if opts->>'offer' is distinct from l.offer::text or (opts->>'unit')::bigint is distinct from l.price
    or not exists(select from jsonb_array_elements(opts->'sessions') j where j->>'id'=l.session::text)
    or exists(select from jsonb_array_elements(prices) j where j->>'student'=l.student::text and j->>'session'=l.session::text)
  then return null;end if;
  if exists(select from public.class_sessions a join public.class_sessions b on a.starts_at<b.ends_at and b.starts_at<a.ends_at
   where a.id=l.session and b.id<>a.id and b.status='scheduled' and (
    exists(select from public.group_members where group_id=b.group_id and student_id=l.student)
    or exists(select from finance.orders o where o.student=l.student and o.cancelled_at is null and o.terms->>'session'=b.id::text)
    or exists(select from jsonb_to_recordset(p_lines) j(student uuid,offer uuid,session uuid)
      join finance.offers f on f.id=j.offer where j.student=l.student and (j.session=b.id or f.group_id=b.group_id))))
   then return null;end if;
  prices:=prices||jsonb_build_object('student',l.student,'offer',l.offer,'class',l.class,'session',l.session,'amount',l.price::text,
    'net',l.price::text,'discount','0','until',(select starts_at from public.class_sessions where id=l.session));
 end loop;
 if jsonb_array_length(prices)<>jsonb_array_length(p_lines) then return null;end if;
 return prices;
end $$;
create function public.checkout_family_services(p_request uuid,p_lines jsonb,p_quote jsonb)
returns uuid[] language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); prior liveschool_internal.guardian_carts; l record; direct jsonb; prices jsonb; ids uuid[]:='{}'; k uuid; extra uuid[];
begin
 if p_request is null or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 50
  or liveschool_internal.messaging_active(actor,array['parent']) is not true then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended('family:'||actor::text||p_request::text,0));
 for l in select distinct student from jsonb_to_recordset(p_lines) x(student uuid) order by student loop
   perform 1 from public.guardian_links where guardian_id=actor and student_id=l.student for share;
   if not found or l.student=actor or liveschool_internal.scoped_buyer('booking',actor,l.student) is not true then raise insufficient_privilege;end if;
   perform pg_advisory_xact_lock(hashtextextended('basket:'||l.student::text,0));
 end loop;
 select * into prior from liveschool_internal.guardian_carts where payer=actor and request=p_request;
 if found then
   if prior.lines is distinct from jsonb_build_object('services',p_lines,'quote',p_quote) then raise exception 'changed_cart';end if;
   return prior.orders;
 end if;
 perform 1 from finance.offers f join jsonb_to_recordset(p_lines) x(offer uuid) on x.offer=f.id order by f.id for share of f;
 perform 1 from public.class_sessions h join jsonb_to_recordset(p_lines) x(session uuid) on x.session=h.id order by h.id for share of h;
 if p_quote is null or public.family_service_quote(p_lines) is distinct from p_quote then raise exception 'stale_cart';end if;
 select jsonb_agg(z order by pos) into direct from jsonb_array_elements(p_lines) with ordinality f(z,pos) where not z?'session';
 if direct is not null then
  select jsonb_agg(z order by pos) into prices from jsonb_array_elements(p_quote) with ordinality f(z,pos) where not z?'session';
  ids:=public.checkout_family_quote(gen_random_uuid(),direct,prices);
 end if;
 for l in select student,class,offer,array_agg(session order by session) sessions from jsonb_to_recordset(p_lines)
    x(student uuid,class uuid,offer uuid,session uuid) where session is not null group by student,class,offer order by class,student loop
  perform 1 from public.remedial_memberships where student_id=l.student and class_id=l.class and removed_at is null for share;
  if not found then raise insufficient_privilege;end if;
  k:=finance.book_sessions_for(l.student,l.class,l.offer,l.sessions,gen_random_uuid());
  select array_agg(o.id order by o.id) into extra from finance.booking_items bi join finance.orders o on o.id=bi.order_id
   where bi.booking=k and o.student=l.student and o.payer=actor and exists(select from jsonb_array_elements(p_quote) z
    where z->>'student'=l.student::text and z->>'session'=o.terms->>'session' and z->>'net'=o.payable_minor::text);
  if cardinality(extra) is distinct from cardinality(l.sessions) then raise exception 'changed_cart';end if;
  ids:=ids||extra;
 end loop;
 if cardinality(ids)<>jsonb_array_length(p_lines) then raise exception 'changed_cart';end if;
 insert into liveschool_internal.guardian_carts(payer,request,lines,orders)
 values(actor,p_request,jsonb_build_object('services',p_lines,'quote',p_quote),ids);
 return ids;
end $$;
revoke all on function public.family_session_choices(),public.family_service_quote(jsonb),public.checkout_family_services(uuid,jsonb,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.family_session_choices(),public.family_service_quote(jsonb),public.checkout_family_services(uuid,jsonb,jsonb)
 to authenticated;
notify pgrst,'reload schema';
commit;
