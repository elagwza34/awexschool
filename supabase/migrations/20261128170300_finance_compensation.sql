create table finance.agreements (
 id uuid primary key default gen_random_uuid(), teacher uuid not null references public.profiles(user_id),
 course uuid not null references public.courses(id), group_id uuid references public.learning_groups(id),
 mode text not null check(mode in ('fixed','share')), fixed_minor bigint check(fixed_minor between 1 and 999999999999),
 share_bps integer check(share_bps between 1 and 10000),
 starts_at timestamptz not null, ends_at timestamptz,
 created_by uuid not null,
 check((mode='fixed' and fixed_minor is not null and share_bps is null)
    or (mode='share' and fixed_minor is null and share_bps is not null)),
 check(ends_at is null or ends_at>starts_at)
);
create table finance.earnings (
 id uuid primary key default gen_random_uuid(), agreement uuid not null references finance.agreements(id),
 teacher uuid not null references public.profiles(user_id),
 order_id uuid references finance.orders(id), session_id uuid references public.class_sessions(id),
 amount_minor bigint not null check(amount_minor>=0), requested_by uuid not null,
 approved_by uuid, approved_at timestamptz,
 check((order_id is null)<>(session_id is null)),
 unique nulls not distinct(teacher,order_id,session_id)
);
create table finance.payouts (
 id uuid primary key default gen_random_uuid(), earning uuid not null unique references finance.earnings(id), amount_minor bigint not null check(amount_minor>0),
 approved_by uuid not null, approved_at timestamptz not null default clock_timestamp(), settled_by uuid, settled_at timestamptz, reference_code text unique
);
create table finance.expenses (
 id uuid primary key default gen_random_uuid(), request_id uuid not null, course uuid not null references public.courses(id),
 group_id uuid references public.learning_groups(id), actor uuid not null, detail text not null, unique(actor,request_id)
);
alter table finance.agreements enable row level security;
alter table finance.earnings enable row level security;
alter table finance.payouts enable row level security;
alter table finance.expenses enable row level security;
revoke all on finance.agreements,finance.earnings,finance.payouts,finance.expenses from public,anon,authenticated;
create trigger finance_agreement_immutable before update or delete on finance.agreements for each row execute function finance.immutable();

create function public.finance_agreement(p_teacher uuid,p_course uuid,p_group uuid,p_mode text,p_fixed bigint,p_rate integer,p_start timestamptz,p_end timestamptz,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare key uuid;
begin
 if not finance.allowed(auth.uid(),p_course,'compensation') or not liveschool_internal.messaging_active(p_teacher,array['teacher'])
   or nullif(trim(p_reason),'') is null
   or (p_group is not null and not exists(select 1 from public.learning_groups
       where id=p_group and course_id=p_course and teacher_id=p_teacher))
   or (p_group is null and not exists(select 1 from public.courses where id=p_course and teacher_id=p_teacher))
 then raise exception 'finance_denied' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_teacher::text||':'||p_course::text||':'||coalesce(p_group::text,''),0));
 if exists(select 1 from finance.agreements a where a.teacher=p_teacher and a.course=p_course
   and a.group_id is not distinct from p_group and tstzrange(a.starts_at,a.ends_at,'[)') && tstzrange(p_start,p_end,'[)'))
 then raise exception 'finance_agreement_overlap' using errcode='22023'; end if;
 insert into finance.agreements(teacher,course,group_id,mode,fixed_minor,share_bps,starts_at,ends_at,created_by)
 values(p_teacher,p_course,p_group,p_mode,p_fixed,p_rate,p_start,p_end,auth.uid()) returning id into key;
 perform finance.log('teacher_agreement',key,null,jsonb_build_object('mode',p_mode,'fixed_minor',p_fixed,'share_bps',p_rate),trim(p_reason));
 return key;
end;
$$;

create function finance.share_amount(p_order uuid,p_rate integer)
returns bigint language sql stable security definer set search_path='' as $$
 select floor(greatest(coalesce(sum(amount_minor),0),0)*p_rate/10000)::bigint from finance.postings
 where order_id=p_order and kind in ('collection','refund');
$$;

create function public.finance_calculate_earning(p_agreement uuid,p_order uuid,p_session uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a finance.agreements; key uuid; basis_at timestamptz; amount bigint;
begin
 select * into a from finance.agreements where id=p_agreement;
 if not finance.allowed(auth.uid(),a.course,'compensation') then raise exception 'finance_denied' using errcode='42501'; end if;
 if a.mode='share' and p_order is not null and p_session is null then
   select c.confirmed_at into basis_at from finance.orders o join finance.claims c on c.order_id=o.id
   where o.id=p_order and o.course=a.course and (a.group_id is null or o.group_id=a.group_id) and c.state='confirmed';
   amount:=finance.share_amount(p_order,a.share_bps);
 elsif a.mode='fixed' and p_session is not null and p_order is null then
   select s.ends_at into basis_at from public.class_sessions s join public.learning_groups g on g.id=s.group_id
   where s.id=p_session and not exists(select 1 from public.teacher_earnings legacy where legacy.session_id=s.id) and s.status='completed' and s.teacher_id=a.teacher and g.course_id=a.course
     and (a.group_id is null or s.group_id=a.group_id);
   amount:=a.fixed_minor;
 end if;
 if basis_at is null or basis_at<a.starts_at or (a.ends_at is not null and basis_at>=a.ends_at)
 then raise exception 'finance_earning_ineligible' using errcode='22023'; end if;
 insert into finance.earnings(agreement,teacher,order_id,session_id,amount_minor,requested_by)
 values(a.id,a.teacher,p_order,p_session,amount,auth.uid()) on conflict do nothing returning id into key;
 return coalesce(key,(select id from finance.earnings where teacher=a.teacher and order_id is not distinct from p_order
    and session_id is not distinct from p_session));
end;
$$;

create function public.finance_approve_earning(p_earning uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item finance.earnings; a finance.agreements; amount bigint;
begin
 select * into item from finance.earnings where id=p_earning;
 if item.order_id is not null then perform 1 from finance.orders where id=item.order_id for update; end if;
 select * into item from finance.earnings where id=p_earning for update;
 select * into a from finance.agreements where id=item.agreement;
 if not finance.allowed(auth.uid(),a.course,'compensation') or auth.uid() in (item.requested_by,a.teacher)
   or nullif(trim(p_reason),'') is null then raise exception 'finance_denied' using errcode='42501'; end if;
 if item.approved_at is not null then return false; end if;
 amount:=case when a.mode='share' then finance.share_amount(item.order_id,a.share_bps) else item.amount_minor end;
 update finance.earnings set amount_minor=amount,approved_by=auth.uid(),approved_at=clock_timestamp() where id=item.id;
 if amount>0 then
   insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
   values(a.course,a.group_id,'EGP','earning',amount,item.order_id,item.id,auth.uid());
 end if;
 perform finance.log('earning_approved',item.id,to_jsonb(item.amount_minor),to_jsonb(amount),trim(p_reason));
 return true;
end;
$$;

create function finance.adjust_refunded_earnings()
returns trigger language plpgsql security definer set search_path='' as $$
declare item record; adjustment bigint;
begin
 for item in select e.id,e.amount_minor,a.course,a.group_id,a.share_bps
   from finance.earnings e join finance.agreements a on a.id=e.agreement
   where e.order_id=new.order_id and e.approved_at is not null and a.mode='share'
   order by e.id for update of e loop
   adjustment:=finance.share_amount(new.order_id,item.share_bps)-item.amount_minor;
   if adjustment<>0 then
     insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
       values(item.course,item.group_id,'EGP','earning_adjustment',adjustment,new.order_id,gen_random_uuid(),new.actor);
     update finance.earnings set amount_minor=amount_minor+adjustment where id=item.id;
     perform finance.log('earning_refund_adjustment',item.id,to_jsonb(item.amount_minor),
       to_jsonb(item.amount_minor+adjustment),'Recomputed share of net collections after refund');
   end if;
 end loop;
 return new;
end;
$$;
create trigger finance_adjust_after_refund after insert on finance.postings
for each row when(new.kind='refund') execute function finance.adjust_refunded_earnings();

create function public.finance_approve_payout(p_earning uuid,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare item finance.earnings; a finance.agreements; previous finance.payouts; key uuid;
begin
 select * into item from finance.earnings where id=p_earning for update;
 select * into a from finance.agreements where id=item.agreement;
 if not finance.allowed(auth.uid(),a.course,'payouts') or auth.uid()=a.teacher or item.approved_at is null
   or item.amount_minor<=0 or nullif(trim(p_reason),'') is null
 then raise exception 'finance_denied' using errcode='42501'; end if;
 select * into previous from finance.payouts where earning=item.id for update;
 insert into finance.payouts as pending(earning,amount_minor,approved_by) values(item.id,item.amount_minor,auth.uid())
   on conflict(earning) do update set amount_minor=excluded.amount_minor,approved_by=excluded.approved_by,approved_at=clock_timestamp()
   where pending.settled_at is null and pending.amount_minor<>excluded.amount_minor returning id into key;
 if key is not null then perform finance.log('payout_approved',key,to_jsonb(previous.amount_minor),to_jsonb(item.amount_minor),trim(p_reason)); end if;
 return coalesce(key,(select id from finance.payouts where earning=item.id));
end;
$$;

create function public.finance_record_payout(p_payout uuid,p_reference text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare p finance.payouts; item finance.earnings; a finance.agreements; ref text;
begin
 select * into p from finance.payouts where id=p_payout;
 select * into item from finance.earnings where id=p.earning for update;
 select * into p from finance.payouts where id=p_payout for update;
 select * into a from finance.agreements where id=item.agreement;
 ref:=upper(regexp_replace(trim(p_reference),'[[:space:]]','','g'));
 if not finance.allowed(auth.uid(),a.course,'payouts') or auth.uid() in (p.approved_by,a.teacher)
   or ref is null or ref !~ '^[A-Z0-9._/-]{2,100}$' or nullif(trim(p_reason),'') is null
 then raise exception 'finance_denied' using errcode='42501'; end if;
 if p.settled_at is not null then return false; end if;
 if p.amount_minor<>item.amount_minor
 then raise exception 'finance_payout_amount_changed' using errcode='22023'; end if;
 update finance.payouts set settled_by=auth.uid(),settled_at=clock_timestamp(),reference_code=ref where id=p.id;
 insert into finance.postings(course,group_id,currency,kind,amount_minor,order_id,source,actor)
 values(a.course,a.group_id,'EGP','payout',-p.amount_minor,item.order_id,p.id,auth.uid());
 perform finance.log('payout_settled',p.id,null,to_jsonb(p.amount_minor),trim(p_reason));
 perform liveschool_internal.notify_event(a.teacher,'finance_teacher_payout',p.id::text,p.id);
 return true;
end;
$$;

create function public.finance_teacher_statement()
returns table(id uuid, course_title text,currency text,amount_minor bigint,status text,payout_minor bigint)
language sql stable security definer set search_path='' as $$
 select e.id,c.title,'EGP',e.amount_minor,case when p.settled_at is not null then 'settled'
  when e.approved_at is not null then 'approved' else 'pending' end,p.amount_minor
 from finance.earnings e join finance.agreements a on a.id=e.agreement join public.courses c on c.id=a.course
 left join finance.payouts p on p.earning=e.id
 where a.teacher=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher'])
 order by e.id;
$$;

create function public.finance_expense(p_course uuid,p_group uuid,p_request uuid,p_minor bigint,p_detail text)
returns uuid language plpgsql security definer set search_path='' as $$
declare key uuid;
begin
 if not finance.allowed(auth.uid(),p_course,'expenses') or p_request is null or p_minor is null or p_minor<=0
   or nullif(trim(p_detail),'') is null or (p_group is not null and not exists(
     select 1 from public.learning_groups where id=p_group and course_id=p_course))
 then raise exception 'finance_denied' using errcode='42501'; end if;
 insert into finance.expenses(request_id,course,group_id,actor,detail)
 values(p_request,p_course,p_group,auth.uid(),trim(p_detail)) on conflict do nothing returning id into key;
 if key is null then return (select id from finance.expenses where actor=auth.uid() and request_id=p_request); end if;
 insert into finance.postings(course,group_id,currency,kind,amount_minor,source,actor)
 values(p_course,p_group,'EGP','expense',-p_minor,key,auth.uid());
 perform finance.log('expense_recorded',key,null,to_jsonb(p_minor),trim(p_detail));
 return key;
end;
$$;

revoke all on function finance.share_amount(uuid,integer),finance.adjust_refunded_earnings() from public,anon,authenticated;
revoke all on function public.finance_agreement(uuid,uuid,uuid,text,bigint,integer,timestamptz,timestamptz,text),
 public.finance_calculate_earning(uuid,uuid,uuid),public.finance_approve_earning(uuid,text),
 public.finance_approve_payout(uuid,text),public.finance_record_payout(uuid,text,text),
 public.finance_teacher_statement(),public.finance_expense(uuid,uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.finance_agreement(uuid,uuid,uuid,text,bigint,integer,timestamptz,timestamptz,text),
 public.finance_calculate_earning(uuid,uuid,uuid),public.finance_approve_earning(uuid,text),
 public.finance_approve_payout(uuid,text),public.finance_record_payout(uuid,text,text),
 public.finance_teacher_statement(),public.finance_expense(uuid,uuid,uuid,bigint,text) to authenticated;
