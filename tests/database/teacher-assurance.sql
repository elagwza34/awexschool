begin;
\ir auto-group-setup.sql
do $$ declare a uuid:=md5('admin')::uuid;t uuid:=md5('teacher')::uuid;
begin
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert not set_teacher_mfa(true);
 insert into auth.mfa_factors values(a,'totp','verified');
 perform set_config('request.jwt.claims','{"aal":"aal2"}',true);
 assert set_teacher_mfa(true);
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert not liveschool_internal.assurance_ok();
 insert into auth.mfa_factors values(t,'totp','verified');
 perform public.require_assurance();
 assert not set_teacher_mfa(false);
 perform set_config('request.jwt.claims','{"aal":"aal1"}',true);
 begin perform public.require_assurance(); raise exception 'bypass';
 exception when insufficient_privilege then assert sqlerrm='teacher_mfa_required'; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims','{"aal":"aal2"}',true);
 assert set_teacher_mfa(false);
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform set_config('request.jwt.claims','{"aal":"aal1"}',true);
 assert not liveschool_internal.assurance_ok();
 update auth.mfa_factors set status='unverified' where user_id=t;
 assert liveschool_internal.assurance_ok();
end $$;
rollback;
select 'PASS voluntary, incomplete and required teacher assurance';
