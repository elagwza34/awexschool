begin;
set local lock_timeout='4s';
-- Existing packages and non-term orders retain their original contract.
create table finance.term_windows (
 package uuid primary key references finance.term_packages,
 minutes int not null check(minutes>0),
 author uuid not null references public.profiles(user_id)
);
create table finance.term_quotes (
 id uuid primary key default gen_random_uuid(),
 student uuid not null references public.profiles(user_id),
 package uuid not null references finance.term_windows,
 snapshot jsonb not null, valid_until timestamptz not null
);
create index term_quote_owner on finance.term_quotes(student,valid_until);
create table finance.term_seats (
 quote uuid references finance.term_quotes,
 seat uuid unique not null references public.group_join_requests,
 group_id uuid references public.learning_groups,
 primary key(quote,group_id)
);
alter table finance.term_windows enable row level security;
alter table finance.term_quotes enable row level security;
alter table finance.term_seats enable row level security;
revoke all on finance.term_windows,finance.term_quotes,finance.term_seats from public,anon,authenticated;

create function public.publish_reserved_term(p_label text,p_term text,p_items jsonb,p_multi bigint,p_full bigint,p_minutes integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 k:=public.publish_term(p_label,p_term,p_items,p_multi,p_full);
 insert into finance.term_windows values(k,p_minutes,auth.uid());
 return k;
end $$;

create function public.student_term_quote(p_package uuid,p_kind text,p_offers uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare q jsonb; k uuid; expiry timestamptz; period integer;
begin
 q:=public.quote_term(p_package,p_kind,p_offers);
 select minutes into period from finance.term_windows where package=p_package;
 if found then
   expiry:=clock_timestamp()+make_interval(mins=>period);
   insert into finance.term_quotes(student,package,snapshot,valid_until)
   values(auth.uid(),p_package,q,expiry) returning id into k;
 else
   k:=gen_random_uuid();
 end if;
 return jsonb_build_object('request',k,'quote',q,'until',expiry,'minutes',period);
end $$;

-- accept_term already serializes baskets by learner. Lock groups in UUID order.
create function finance.reserve_basket() returns trigger language plpgsql security definer set search_path='' as $$
declare period int; groups uuid[]; g record; seat_id uuid; expiry timestamptz;
begin
 select minutes into period from finance.term_windows where package=new.package;
 if not found then return new; end if;
 if not exists(select from finance.term_quotes q where q.id=new.id and q.student=new.student
   and q.package=new.package and q.snapshot=new.snapshot and q.valid_until>clock_timestamp())
 then raise exception 'quote_expired'; end if;
 select array_agg(o.group_id order by o.group_id) into groups
 from jsonb_array_elements(new.snapshot->'lines') l join finance.offers o on o.id=(l->>'offer')::uuid;
 if cardinality(groups) is distinct from jsonb_array_length(new.snapshot->'lines') then raise exception 'missing_offer'; end if;
 perform 1 from public.learning_groups where id=any(groups) order by id for update;
 expiry:=clock_timestamp()+make_interval(mins=>period);
 if exists(
  select from public.class_sessions a join public.class_sessions b on a.group_id<>b.group_id
    and a.starts_at<b.ends_at and b.starts_at<a.ends_at
  where a.group_id=any(groups) and a.status='scheduled' and b.status='scheduled' and a.ends_at>now() and b.ends_at>now()
    and (b.group_id=any(groups) or exists(select from public.group_members m where m.student_id=new.student and m.group_id=b.group_id)
      or exists(select from public.group_join_requests r where r.student_id=new.student and r.group_id=b.group_id
        and (r.status='paid' or (r.status='reserved' and r.expires_at>now()))))
 ) then raise exception 'schedule_conflict'; end if;
 for g in select * from public.learning_groups where id=any(groups) order by id loop
   if not g.active or liveschool_internal.learning_group_seats_used(g.id)>=g.capacity
     or exists(select from public.group_members where group_id=g.id and student_id=new.student)
   then raise exception 'seat_unavailable'; end if;
   update public.group_join_requests set status='expired'
   where student_id=new.student and group_id=g.id and status='reserved' and expires_at<=statement_timestamp();
   insert into public.group_join_requests(group_id,student_id,fee_minor,expires_at)
   values(g.id,new.student,g.fee_minor,expiry) returning id into seat_id;
   insert into finance.term_seats values(new.id,seat_id,g.id);
 end loop;
 return new;
end $$;
create trigger reserve_basket before insert on finance.bookings for each row execute function finance.reserve_basket();

create function finance.check_term_payment() returns trigger language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 select booking into k from finance.booking_items where order_id=new.order_id;
 if exists(select from finance.term_seats where quote=k) then
   perform 1 from finance.term_seats s join public.group_join_requests r on r.id=s.seat
     where s.quote=k order by r.id for update of r;
   if exists(select from finance.term_seats s join public.group_join_requests r on r.id=s.seat
     where s.quote=k and (r.status<>'reserved' or r.expires_at<=clock_timestamp()))
   then raise exception 'seat_expired'; end if;
 end if;
 return new;
end $$;
create trigger check_term_payment before insert on finance.claims for each row execute function finance.check_term_payment();

create function finance.release_term_hold() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.group_join_requests r set status='expired'
 from finance.booking_items i join finance.term_seats s on s.quote=i.booking
 where i.order_id=new.id and r.id=s.seat and r.status='reserved';
 return new;
end $$;
create trigger release_term_hold after update of cancelled_at on finance.orders
 for each row when (old.cancelled_at is null and new.cancelled_at is not null) execute function finance.release_term_hold();

revoke all on function finance.release_term_hold(),finance.check_term_payment(),finance.reserve_basket() from public,anon,authenticated;
revoke all on function public.publish_reserved_term(text,text,jsonb,bigint,bigint,integer),public.student_term_quote(uuid,text,uuid[]) from public,anon;
grant execute on function public.publish_reserved_term(text,text,jsonb,bigint,bigint,integer),public.student_term_quote(uuid,text,uuid[]) to authenticated;
-- A legacy review must not turn a time-limited hold into an unpaid membership.
create function finance.guard_term_seat() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from finance.term_seats where seat=old.id)
   and not exists(select from finance.term_seats s join finance.booking_items i on i.booking=s.quote
      join finance.group_allocations a on a.order_id=i.order_id and a.group_id=s.group_id where s.seat=old.id)
 then raise exception 'booking_review_required'; end if;
 return new;
end $$;
revoke all on function finance.guard_term_seat() from public,anon,authenticated;
create trigger guard_term_seat before update of status on public.group_join_requests
 for each row when (new.status in ('paid','approved')) execute function finance.guard_term_seat();

create function public.student_term_holds()
returns table(booking uuid,expires timestamptz,available boolean)
language sql stable security definer set search_path='' as $$
 select s.quote,min(r.expires_at),bool_and(r.status='reserved' and r.expires_at>statement_timestamp())
 from finance.term_quotes q join finance.term_seats s on s.quote=q.id
 join public.group_join_requests r on r.id=s.seat
 where q.student=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['student'])
 and finance.student_scope(auth.uid(),q.student) group by s.quote
$$;
revoke all on function public.student_term_holds() from public,anon;
grant execute on function public.student_term_holds() to authenticated;
commit;
