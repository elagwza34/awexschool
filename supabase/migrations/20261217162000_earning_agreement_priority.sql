-- BR-036 preserves the effective service agreement at booking time.
begin;
set local lock_timeout='4s';
set local statement_timeout='45s';
do $check$
begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc
     where oid='public.finance_calculate_earning(uuid,uuid,uuid)'::regprocedure)
    is distinct from 'd548460a966f6e52d378b5481ecb5fb5'
 then raise exception 'Unexpected earning function. Reconcile before replacing.'; end if;
end
$check$;
create or replace function public.finance_calculate_earning(p_agreement uuid,p_order uuid,p_session uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a finance.agreements; key uuid; basis_at timestamptz; service_group uuid; amount bigint;
begin
 select * into a from finance.agreements where id=p_agreement;
 if not finance.allowed(auth.uid(),a.course,'compensation') then raise exception 'finance_denied' using errcode='42501'; end if;
 if a.mode='share' and p_order is not null and p_session is null then
   select c.confirmed_at,o.group_id into basis_at,service_group from finance.orders o join finance.claims c on c.order_id=o.id
   where o.id=p_order and o.course=a.course and (a.group_id is null or o.group_id=a.group_id) and c.state='confirmed';
   amount:=finance.share_amount(p_order,a.share_bps);
 elsif a.mode='fixed' and p_session is not null and p_order is null then
   select s.ends_at,s.group_id into basis_at,service_group from public.class_sessions s join public.learning_groups g on g.id=s.group_id
   where s.id=p_session and not exists(select 1 from public.teacher_earnings legacy where legacy.session_id=s.id) and s.status='completed' and s.teacher_id=a.teacher and g.course_id=a.course
     and (a.group_id is null or s.group_id=a.group_id);
   amount:=a.fixed_minor;
 end if;
 if basis_at is null or basis_at<a.starts_at or (a.ends_at is not null and basis_at>=a.ends_at)
 then raise exception 'finance_earning_ineligible' using errcode='22023'; end if;
 -- A retry always retains the agreement originally booked for this source.
 select id into key from finance.earnings where teacher=a.teacher and order_id is not distinct from p_order
   and session_id is not distinct from p_session;
 if found then return key; end if;
 if service_group is not null and a.group_id is null then
   -- Serialize with finance_agreement for this exact teacher and service.
   perform pg_advisory_xact_lock(hashtextextended(a.teacher::text||':'||a.course::text||':'||service_group::text,0));
   if exists(select from finance.agreements specific
     where specific.teacher=a.teacher and specific.course=a.course and specific.group_id=service_group
       and specific.starts_at<=basis_at and (specific.ends_at is null or basis_at<specific.ends_at))
     then raise exception 'specific_agreement_required' using errcode='22023'; end if;
 end if;
 insert into finance.earnings(agreement,teacher,order_id,session_id,amount_minor,requested_by)
 values(a.id,a.teacher,p_order,p_session,amount,auth.uid()) on conflict do nothing returning id into key;
 return coalesce(key,(select id from finance.earnings where teacher=a.teacher and order_id is not distinct from p_order
    and session_id is not distinct from p_session));
end;
$$;
commit;
