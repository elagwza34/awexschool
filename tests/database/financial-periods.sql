begin;
insert into auth.users select md5(r)::uuid,r||'@fixture.test',now() from unnest(array['teacher','admin']) r;
insert into public.profiles select id,'Fixture','active' from auth.users;
insert into public.account_roles select id,split_part(email,'@',1) from auth.users;
insert into public.courses(id,title,status) values(md5('c')::uuid,'Fixture','draft');
insert into finance.delegations values(md5('admin')::uuid,md5('c')::uuid,'accounting');
insert into finance.postings(course,currency,kind,amount_minor,source,actor,posted_at)
select md5('c')::uuid,'EGP',kind,amount,gen_random_uuid(),md5('admin')::uuid,now()-interval '2 days'
from (values ('collection',1000),('refund',-200),('earning',350)) x(kind,amount);
set local role authenticated;
do $$
declare c uuid:=md5('c')::uuid; s timestamptz:=now()-interval '3 days'; e timestamptz:=now()-interval '1 day';
 summary jsonb; closed uuid;
begin
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 begin perform public.finance_period_preview(c,s,e); assert false; exception when insufficient_privilege then null; end;
 begin perform public.finance_close_period(c,s,e,'{}','unauthorized'); assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',md5('admin')::uuid::text,true);
 summary:=public.finance_period_preview(c,s,e);
 assert summary->>'closing_due'='350' and summary->>'collections'='1000' and summary->>'refunds'='-200';
 begin perform public.finance_close_period(c,s,e,summary||'{"refunds":"0"}','wrong'); assert false;
 exception when invalid_parameter_value then assert sqlerrm='reconciliation_mismatch'; end;
 closed:=public.finance_close_period(c,s,e,summary,'confirmed against statement');
 assert closed=public.finance_close_period(c,s,e,summary,'retry');
 assert public.finance_period_preview(c,e,now())->>'opening_due'='350';
 begin perform public.finance_period_preview(c,s,now()); assert false; exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin
 begin
  insert into finance.postings(course,currency,kind,amount_minor,source,actor,posted_at)
   values(md5('c')::uuid,'EGP','collection',500,gen_random_uuid(),md5('admin')::uuid,now()-interval '2 days');
  assert false;
 exception when integrity_constraint_violation then assert sqlerrm='closed_period'; end;
 assert (select count(*) from finance.postings)=3;
 assert (select count(*) from finance.period_closures)=1;
 assert (select count(*) from finance.audit where action='period_closed')=1;
end $$;
rollback;
