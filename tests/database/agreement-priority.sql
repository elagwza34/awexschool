begin;
alter table public.class_sessions add column if not exists group_id uuid;
insert into auth.users select md5(r)::uuid,r||'@fixture.test',now() from unnest(array['teacher','approver','recorder']) r;
insert into public.profiles select id,'Fixture','active' from auth.users;
insert into public.account_roles select id,case when id=md5('teacher')::uuid then 'teacher' else 'admin' end from auth.users;
insert into public.courses(id,teacher_id,title,status) values(md5('course')::uuid,md5('teacher')::uuid,'Math','draft');
insert into public.learning_groups(id,course_id,teacher_id,active) values(md5('group')::uuid,md5('course')::uuid,md5('teacher')::uuid,true);
insert into public.class_sessions(id,group_id,teacher_id,status,ends_at)
 values(md5('session')::uuid,md5('group')::uuid,md5('teacher')::uuid,'completed',now());
insert into finance.delegations select id,md5('course')::uuid,permission from auth.users
 cross join unnest(array['compensation','payouts']) permission where id<>md5('teacher')::uuid;
set local role authenticated;
do $$
declare
 t uuid:=md5('teacher')::uuid; c uuid:=md5('course')::uuid; g uuid:=md5('group')::uuid; s uuid:=md5('session')::uuid;
 general uuid; specific uuid; entry uuid; payout uuid;
begin
 perform set_config('request.jwt.claim.sub',md5('recorder')::uuid::text,true);
 general:=public.finance_agreement(t,c,null,'fixed',100,null,now()-interval '1 day',null,'default');
 specific:=public.finance_agreement(t,c,g,'fixed',500,null,now()-interval '1 day',null,'override');
 begin
  perform public.finance_calculate_earning(general,null,s);
  assert false;
 exception when invalid_parameter_value then assert sqlerrm='specific_agreement_required'; end;
 entry:=public.finance_calculate_earning(specific,null,s);
 assert entry=public.finance_calculate_earning(general,null,s);
 perform set_config('request.jwt.claim.sub',md5('approver')::uuid::text,true);
 assert public.finance_approve_earning(entry,'checked');
 payout:=public.finance_approve_payout(entry,'checked');
 assert payout=public.finance_approve_payout(entry,'retry');
 begin perform public.finance_record_payout(payout,'QA-1','same actor'); assert false;
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',t::text,true);
 begin perform public.finance_approve_payout(entry,'self'); assert false;
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',md5('recorder')::uuid::text,true);
 assert public.finance_record_payout(payout,'QA-1','confirmed fixture');
 assert not public.finance_record_payout(payout,'QA-1','retry');
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert exists(select from public.finance_teacher_statement() where id=entry and amount_minor=500 and payout_minor=500 and status='settled');
end $$;
reset role;
do $posting$ begin assert (select count(*) from finance.postings where kind='payout')=1; end $posting$;
rollback;
