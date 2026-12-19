-- Run unchanged before and after the proposed DDL on a quiescent restored copy.
-- Compare each metric on the same PostgreSQL version. Never emit individual records.
begin transaction isolation level repeatable read read only;
set local lock_timeout = '3s';
set local statement_timeout = '60s';
select role_code, count(*) as accounts from public.account_roles group by role_code order by role_code;
select status, count(*) as enrollments from public.course_enrollments group by status order by status;
select count(*) as memberships, count(distinct (group_id,student_id)) as unique_memberships
from public.group_members;
select count(*) as remedial_memberships from public.remedial_memberships;
select count(*) as orders, sum(price_minor) as gross, sum(discount_minor) as discount,
  sum(payable_minor) as payable from finance.orders;
select count(*) as payouts, sum(amount_minor) as payout_amount_recorded from finance.payouts;
-- Historical and candidate schemas differ. A missing relation must be reconciled, never treated as zero.
do $snapshot$
declare
  rel text;
  n bigint;
  amount numeric;
begin
  foreach rel in array array['public.group_payments','public.teacher_earnings','finance.settlements'] loop
    if to_regclass(rel) is null then
      raise notice '% absent', rel;
    elsif not exists (select 1 from pg_attribute where attrelid=to_regclass(rel)
                      and attname='amount_minor' and not attisdropped) then
      raise notice '% amount_minor absent', rel;
    else
      execute format('select count(*),sum(amount_minor) from %s', to_regclass(rel)) into n, amount;
      raise notice '% rows=% amount_minor=%', rel, n, amount;
    end if;
  end loop;
end $snapshot$;
rollback;
