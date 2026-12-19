-- Course accounting follows existing delegated scope. End is exclusive.
begin;
set local lock_timeout='4s';
set local statement_timeout='45s';
do $pre$
begin
 if exists(select from finance.postings) or to_regclass('finance.period_closures') is not null or
 (select md5(prosrc) from pg_proc where oid='finance.allowed(uuid,uuid,text)'::regprocedure) is distinct from '70f8d19cefa03465566699d1a1473fee' then raise exception 'Finance state changed'; end if;
end $pre$;
create table finance.period_closures (
 id uuid primary key default gen_random_uuid(),
 course uuid not null references public.courses,
 starts_at timestamptz not null, ends_at timestamptz not null,
 closed_by uuid not null references public.profiles, closed_at timestamptz not null default clock_timestamp(),
 snapshot jsonb not null, reason text not null check (length(trim(reason))>0),
 check(starts_at<ends_at), unique(course,starts_at)
);
alter table finance.period_closures enable row level security;
revoke all on finance.period_closures from public,anon,authenticated,service_role;
create trigger immutable_period before update or delete on finance.period_closures
 for each row execute function finance.immutable();

create function finance.guard_closed_period() returns trigger
language plpgsql security definer set search_path='' as $guard$
begin
 perform pg_advisory_xact_lock(hashtextextended('period:'||new.course::text,0));
 if exists(select from finance.period_closures where course=new.course and new.posted_at<ends_at)
 then raise exception 'closed_period' using errcode='23000'; end if;
 return new;
end
$guard$;
revoke all on function finance.guard_closed_period() from public,anon,authenticated,service_role;
create trigger posting_period before insert on finance.postings for each row execute function finance.guard_closed_period();

create function public.finance_period_preview(p_course uuid,p_start timestamptz,p_end timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $preview$
declare totals jsonb; prior_end timestamptz;
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']) and finance.allowed(auth.uid(),p_course,'accounting'),false)
 then raise insufficient_privilege; end if;
 if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_start>=p_end or p_end>clock_timestamp()
 then raise exception 'invalid_period' using errcode='22023'; end if;
 select snapshot into totals from finance.period_closures where course=p_course and starts_at=p_start and ends_at=p_end;
 if found then return totals||jsonb_build_object('closed',true); end if;
 select max(ends_at) into prior_end from finance.period_closures where course=p_course;
 if (prior_end is not null and p_start<>prior_end) or
    (prior_end is null and exists(select from finance.postings where course=p_course and posted_at<p_start))
 then raise exception 'period_gap_or_overlap' using errcode='22023'; end if;
 select jsonb_build_object(
   'course',p_course,'start',extract(epoch from p_start)::text,'end',extract(epoch from p_end)::text,
   'closed',false,'count',count(*) filter(where posted_at>=p_start),
   'last_id',coalesce(max(id),0)::text,
   'opening_due',coalesce(sum(amount_minor) filter(where posted_at<p_start and kind in ('earning','earning_adjustment','payout')),0)::text,
   'closing_due',coalesce(sum(amount_minor) filter(where kind in ('earning','earning_adjustment','payout')),0)::text,
   'collections',coalesce(sum(amount_minor) filter(where posted_at>=p_start and kind='collection'),0)::text,
   'refunds',coalesce(sum(amount_minor) filter(where posted_at>=p_start and kind='refund'),0)::text,
   'payouts',coalesce(sum(amount_minor) filter(where posted_at>=p_start and kind='payout'),0)::text,
   'expenses',coalesce(sum(amount_minor) filter(where posted_at>=p_start and kind='expense'),0)::text,
   'recognized',coalesce(sum(amount_minor) filter(where posted_at>=p_start and kind='revenue_recognized'),0)::text,
   'ledger',encode(sha256(convert_to(coalesce(string_agg(id::text,',' order by id),''),'UTF8')),'hex'))
 into totals from finance.postings where course=p_course and posted_at<p_end;
 return totals;
end
$preview$;

create function public.finance_close_period(p_course uuid,p_start timestamptz,p_end timestamptz,p_expected jsonb,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $close$
declare actual jsonb; saved uuid;
begin
 if not coalesce(liveschool_internal.has_active_role(auth.uid(),array['admin']) and finance.allowed(auth.uid(),p_course,'accounting'),false)
 then raise insufficient_privilege; end if;
 if nullif(trim(p_reason),'') is null then raise exception 'reason required'; end if;
 perform pg_advisory_xact_lock(hashtextextended('period:'||p_course::text,0));
 actual:=public.finance_period_preview(p_course,p_start,p_end);
 if (actual-'closed') is distinct from (p_expected-'closed') then raise exception 'reconciliation_mismatch' using errcode='22023'; end if;
 select id into saved from finance.period_closures where course=p_course and starts_at=p_start and ends_at=p_end;
 if found then return saved; end if;
 insert into finance.period_closures(course,starts_at,ends_at,snapshot,closed_by,reason)
 values(p_course,p_start,p_end,actual,auth.uid(),trim(p_reason)) returning id into saved;
 perform finance.log('period_closed',saved,null,actual,trim(p_reason));
 return saved;
end
$close$;
revoke all on function public.finance_period_preview(uuid,timestamptz,timestamptz),
 public.finance_close_period(uuid,timestamptz,timestamptz,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.finance_period_preview(uuid,timestamptz,timestamptz),
 public.finance_close_period(uuid,timestamptz,timestamptz,jsonb,text) to authenticated;
do $check$
declare f regprocedure;
begin
 foreach f in array array['public.finance_period_preview(uuid,timestamptz,timestamptz)'::regprocedure,'public.finance_close_period(uuid,timestamptz,timestamptz,jsonb,text)'::regprocedure] loop
  if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') or not (select prosecdef from pg_proc where oid=f) then raise exception 'Period ACL mismatch'; end if;
 end loop;
 if not (select relrowsecurity from pg_class where oid='finance.period_closures'::regclass)
 or exists(select from finance.period_closures)
 or exists(select from finance.postings)
 or exists(select from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'finance.period_closures','select,insert,update,delete,truncate,references,trigger,maintain'))
 or not exists(select from pg_trigger where tgrelid='finance.postings'::regclass and tgname='posting_period' and tgfoid='finance.guard_closed_period()'::regprocedure and tgenabled='O')
 then raise exception 'Period verification failed'; end if;
end $check$;
rollback;
select to_regclass('finance.period_closures') is null as rolled_back;
