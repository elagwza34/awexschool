begin;
create table finance.cycles(
 id bigint generated always as identity primary key, course uuid not null references public.courses(id),
 teacher uuid not null references public.profiles(user_id), days int not null check(days>0), anchor timestamptz not null, actor uuid not null,
 created_at timestamptz not null default clock_timestamp());
create index course_cycles on finance.cycles(course,teacher,id desc);
create table finance.settlements(
 id uuid primary key default gen_random_uuid(), earning uuid not null unique references finance.earnings(id),
 starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at), cycle bigint not null references finance.cycles(id), amount_minor bigint not null check(amount_minor>0),
 actor uuid not null, created_at timestamptz not null default clock_timestamp());
alter table finance.cycles enable row level security;
alter table finance.settlements enable row level security;
revoke all on finance.cycles,finance.settlements from public,anon,authenticated;
create trigger immutable_cycle before update or delete on finance.cycles for each row execute function finance.immutable();
create trigger immutable_settlement before update or delete on finance.settlements for each row execute function finance.immutable();

create function public.finance_set_cycle(p_course uuid,p_teacher uuid,p_anchor timestamptz,p_days int,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare prev finance.cycles;
begin
 if not liveschool_internal.messaging_active(auth.uid(),array['admin']) or not finance.allowed(auth.uid(),p_course,'payouts')
 or not exists(select from finance.agreements where course=p_course and teacher=p_teacher and mode='fixed') or p_anchor is null or not isfinite(p_anchor) or p_days is null or p_days<1 or nullif(trim(p_reason),'') is null then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_course::text,521));
 select * into prev from finance.cycles where course=p_course and teacher=p_teacher order by id desc limit 1;
 if prev.days=p_days and prev.anchor=p_anchor then return false; end if;
 insert into finance.cycles(course,teacher,days,anchor,actor) values(p_course,p_teacher,p_days,p_anchor,auth.uid());
 perform finance.log('settlement_cycle',p_course,to_jsonb(prev),jsonb_build_object('teacher',p_teacher,'days',p_days,'anchor',p_anchor),p_reason);
 return true;
end $$;

create function public.finance_prepare_settlement(p_earning uuid,p_reason text) returns uuid
language plpgsql security definer set search_path='' as $$
declare e finance.earnings; c uuid; pol finance.cycles; k uuid; cutoff timestamp;
begin
 select * into e from finance.earnings where id=p_earning for update;
 select course into c from finance.agreements where id=e.agreement and teacher=e.teacher and mode='fixed';
 if c is null or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or not finance.allowed(auth.uid(),c,'payouts')
 or auth.uid()=e.teacher or e.session_id is null or e.approved_at is null or e.amount_minor<=0 or nullif(trim(p_reason),'') is null
 then raise exception 'finance_denied' using errcode='42501'; end if;
 select id into k from finance.settlements where earning=e.id;
 if found then return k; end if;
 perform pg_advisory_xact_lock(hashtextextended(c::text,521));
 select * into pol from finance.cycles where course=c and teacher=e.teacher order by id desc limit 1;
 if not found or pol.anchor>now() or exists(select from finance.payouts where earning=e.id)
 then raise exception 'cycle_unavailable'; end if;
 cutoff:=date_bin(make_interval(days=>pol.days),now() at time zone 'Africa/Cairo',pol.anchor at time zone 'Africa/Cairo');
 if e.approved_at at time zone 'Africa/Cairo'>=cutoff then raise exception 'cycle_open'; end if;
 insert into finance.settlements(earning,cycle,amount_minor,actor,starts_at,ends_at) values(e.id,pol.id,e.amount_minor,auth.uid(),date_bin(make_interval(days=>pol.days),e.approved_at at time zone 'Africa/Cairo',pol.anchor at time zone 'Africa/Cairo') at time zone 'Africa/Cairo',(date_bin(make_interval(days=>pol.days),e.approved_at at time zone 'Africa/Cairo',pol.anchor at time zone 'Africa/Cairo')+make_interval(days=>pol.days)) at time zone 'Africa/Cairo') returning id into k;
 perform finance.log('settlement_created',k,null,jsonb_build_object('earning',e.id,'cycle',pol.id,'amount',e.amount_minor),p_reason);
 return k;
end $$;

create function finance.check_settlement() returns trigger language plpgsql security definer set search_path='' as $$
declare e finance.earnings;
begin
 if tg_op='DELETE' or (tg_op='UPDATE' and old.settled_at is not null)
 or not liveschool_internal.messaging_active(auth.uid(),array['admin']) then raise exception 'finance_denied' using errcode='42501'; end if;
 select * into strict e from finance.earnings where id=new.earning for update;
 if new.amount_minor<>e.amount_minor or e.approved_at is null or auth.uid()=e.teacher
 then raise exception 'invalid_amount'; end if;
 if e.session_id is not null and tg_op='INSERT' and not exists(select from finance.payouts where earning=e.id)
 and not exists(select from finance.settlements s where s.earning=e.id and s.amount_minor=e.amount_minor and s.actor<>auth.uid())
 then raise exception 'independent_settlement_required'; end if;
 return new;
end $$;
create trigger settlement_check before insert or update or delete on finance.payouts for each row execute function finance.check_settlement();
revoke all on function finance.check_settlement(),public.finance_set_cycle(uuid,uuid,timestamptz,int,text),public.finance_prepare_settlement(uuid,text) from public,anon,authenticated;
grant execute on function public.finance_set_cycle(uuid,uuid,timestamptz,int,text),public.finance_prepare_settlement(uuid,text) to authenticated;

create function public.finance_session_queue() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.starts_at,q.earning),'[]'::jsonb) from (
 select e.id earning,e.teacher,a.course,c.title course_title,t.display_name,s.title,s.starts_at,
 e.amount_minor::text amount,e.approved_at,b.id settlement,b.ends_at,p.id payout,pol.days,
 exists(select from finance.settlements where earning=e.id and actor=auth.uid()) as prepared_by_me
 from finance.earnings e join finance.agreements a on a.id=e.agreement and a.mode='fixed' and a.teacher=e.teacher
 join public.profiles t on t.user_id=e.teacher join public.courses c on c.id=a.course
 join public.class_sessions s on s.id=e.session_id
 left join finance.settlements b on b.earning=e.id left join finance.payouts p on p.earning=e.id
 left join lateral (select days from finance.cycles where course=a.course and teacher=e.teacher order by id desc limit 1) pol on true
 where p.settled_at is null and e.amount_minor>0 and auth.uid()<>e.teacher
 and liveschool_internal.messaging_active(auth.uid(),array['admin'])
 and finance.allowed(auth.uid(),a.course,case when e.approved_at is null then 'compensation' else 'payouts' end)
 ) q;
$$;
revoke all on function public.finance_session_queue() from public,anon;
grant execute on function public.finance_session_queue() to authenticated;
do $$ begin
 if to_regprocedure('cron.schedule(text,text,text)') is not null then
  perform cron.schedule('liveschool-support-deadlines','* * * * *','select public.run_service_deadlines()');
 else raise notice 'External scheduler required for run_service_deadlines'; end if;
end $$;
commit;
