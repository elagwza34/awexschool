begin;

create function pg_temp.assert_otp(ok boolean, description text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'OTP contract failed: %', description; end if;
end;
$$;

select pg_temp.assert_otp(
  not has_function_privilege('anon', 'public.reserve_teacher_application_otp(uuid,text,text,text,jsonb,uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.verify_teacher_application_otp(uuid,text,uuid)', 'execute')
  and has_function_privilege('service_role', 'public.verify_teacher_application_otp(uuid,text,uuid)', 'execute')
  and not has_table_privilege('service_role', 'liveschool_internal.teacher_application_otp', 'select')
  and (select relrowsecurity from pg_class where oid = 'liveschool_internal.teacher_application_otp'::regclass),
  'challenge storage and privileged RPCs are inaccessible to browser roles'
);

insert into auth.users values ('11111111-1111-4111-8111-111111111111', 'student@example.test', now());
insert into public.profiles values ('11111111-1111-4111-8111-111111111111');

do $$
declare
  guest uuid := gen_random_uuid();
  linked uuid := gen_random_uuid();
  locked uuid := gen_random_uuid();
  expired uuid := gen_random_uuid();
  duplicate uuid := gen_random_uuid();
  actor uuid := '11111111-1111-4111-8111-111111111111';
  profile jsonb := '{"fullName":"Fixture Applicant","grades":["primary-1"],"phone":"01000000000","role":"teacher"}';
  first_code text := repeat('a',64);
  second_code text := repeat('b',64);
  reference text;
begin
  set local role service_role;
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(guest, first_code, ' Guest@Example.Test ', 'math', profile) = 'guest@example.test', 'guest draft created');
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(gen_random_uuid(), first_code, 'guest@example.test','math',profile) is null, 'email cooldown across challenge IDs');
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(guest, second_code) is null, 'challenge resend cooldown');
  reset role;
  perform pg_temp.assert_otp((select count(*) = 0 from public.teacher_applications), 'no pending application before verification');
  update liveschool_internal.teacher_application_otp set sent_at = now() - interval '61 sec' where id = guest;
  update public.teacher_intake_rate_limits set window_started_at = now() - interval '61 sec' where subject_key like 'ip:teacher-otp-email-cooldown:%';
  set local role service_role;
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(guest, second_code) = 'guest@example.test', 'resend after durable cooldown');
  perform pg_temp.assert_otp(public.verify_teacher_application_otp(guest, first_code, null) is null, 'resend invalidates old code');
  reference := public.verify_teacher_application_otp(guest, second_code, null);
  perform pg_temp.assert_otp(reference is not null and reference <> 'duplicate', 'valid code creates application');
  perform pg_temp.assert_otp(public.verify_teacher_application_otp(guest, second_code, null) is null, 'challenge consumed once');
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(linked, first_code, 'student@example.test','math',profile,actor) is not null, 'linked draft created');
  perform pg_temp.assert_otp(public.verify_teacher_application_otp(linked, first_code, null) is null, 'linked verification requires the same actor');
  perform pg_temp.assert_otp(public.verify_teacher_application_otp(linked, first_code, actor) is not null, 'linked verification succeeds');
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(locked, first_code,'locked@example.test','math',profile) is not null, 'attempt test draft');
  for i in 1..5 loop
    perform pg_temp.assert_otp(public.verify_teacher_application_otp(locked, second_code, null) is null, 'wrong code rejected');
  end loop;
  perform pg_temp.assert_otp(public.verify_teacher_application_otp(locked, first_code, null) is null, 'attempt limit enforced');
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(expired, first_code,'expired@example.test','math',profile) is not null, 'expiry test draft');
  reset role;
  update liveschool_internal.teacher_application_otp set code_expires_at = now() - interval '1 sec' where id = expired;
  set local role service_role;
  perform pg_temp.assert_otp(public.verify_teacher_application_otp(expired, first_code, null) is null, 'expired code rejected');
  reset role;
  update public.teacher_intake_rate_limits set window_started_at = now() - interval '61 sec' where subject_key like 'ip:teacher-otp-email-cooldown:%';
  set local role service_role;
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(duplicate, first_code,'guest@example.test','math',profile) is not null, 'third email send is allowed');
  perform pg_temp.assert_otp(public.verify_teacher_application_otp(duplicate, first_code, null) = 'duplicate', 'verified duplicate does not insert');
  reset role;
  update public.teacher_intake_rate_limits set window_started_at = now() - interval '61 sec' where subject_key like 'ip:teacher-otp-email-cooldown:%';
  set local role service_role;
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(gen_random_uuid(), first_code,'guest@example.test','science',profile) is null, 'daily email cap spans subjects and challenges');
  reset role;
  update public.teacher_intake_rate_limits set attempt_count = 20 where subject_key = 'ip:teacher-otp-global-hour';
  set local role service_role;
  perform pg_temp.assert_otp(public.reserve_teacher_application_otp(gen_random_uuid(), first_code,'new@example.test','science',profile) is null, 'global cap stops new email addresses');
  reset role;
  perform pg_temp.assert_otp(not exists (select 1 from public.teacher_intake_rate_limits
    where subject_key like 'ip:teacher-otp-email-%:' || encode(sha256(convert_to('new@example.test', 'UTF8')), 'hex')),
    'global cap does not allocate per-email state');
  perform pg_temp.assert_otp((select count(*) = 2 and bool_and(status = 'pending' and email_verified_at is not null and teacher_user_id is null
    and not (details ? 'role')) from public.teacher_applications), 'pending verified records only, with no teacher privilege');
  perform pg_temp.assert_otp((select requester_id = actor from public.teacher_applications where email = 'student@example.test'), 'requester linkage preserved');
  perform pg_temp.assert_otp((select count(*) = 1 from auth.users), 'no Auth account created');
  perform pg_temp.assert_otp((select count(*) = 1 from cron.fixture_jobs where name = 'liveschool-teacher-otp-expiry'), 'draft cleanup installed');
end;
$$;

rollback;
