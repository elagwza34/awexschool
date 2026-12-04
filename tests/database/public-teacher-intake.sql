begin;

create function pg_temp.assert_true(condition boolean, description text)
returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'Contract failed: %', description; end if;
end;
$$;

select pg_temp.assert_true(
  not has_function_privilege('anon', 'public.submit_public_teacher_application(text,text,jsonb,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.submit_public_teacher_application(text,text,jsonb,text)', 'execute')
  and has_function_privilege('service_role', 'public.submit_public_teacher_application(text,text,jsonb,text)', 'execute'),
  'only trusted server role can use intake RPC'
);
select pg_temp.assert_true(not has_table_privilege('anon', 'public.teacher_applications', 'select'), 'anonymous records stay private');
select pg_temp.assert_true(not has_table_privilege('service_role', 'public.teacher_applications', 'insert'), 'RPC needs no direct table grant');

set local role service_role;
do $$
declare
  details jsonb := '{"fullName":"Guest Applicant","phone":"01000000000","qualification":"Education Degree","governorate":"Cairo","experience":5,"bio":"Classroom experience in multiple schools.","approach":"Guided practice with feedback.","grades":["primary-1"],"video":"","role":"teacher","status":"accepted"}';
  ip_hash text := repeat('a', 64);
begin
  perform pg_temp.assert_true(public.submit_public_teacher_application(' Guest@Example.Test ', 'math', details, ip_hash) is not null, 'guest submits without an account');
  perform pg_temp.assert_true(public.submit_public_teacher_application('guest@example.test', 'math', details, ip_hash) is null, 'duplicate pending request rejected');
  begin
    perform public.submit_public_teacher_application('guest@example.test', 'math', details || '{"grades":["other"]}', ip_hash);
    raise exception 'Invalid catalog accepted';
  exception when check_violation then null;
  end;
  foreach ip_hash in array array['science', 'english', 'arabic'] loop
    perform pg_temp.assert_true(public.submit_public_teacher_application('guest@example.test', ip_hash, details, repeat('a',64)) is not null, 'email budget before limit');
  end loop;
  perform pg_temp.assert_true(public.submit_public_teacher_application('guest@example.test', 'history', details, repeat('a', 64)) is null, 'email budget enforced');
  for i in 1..20 loop
    perform pg_temp.assert_true(public.submit_public_teacher_application('guest' || i || '@example.test', 'math', details, repeat('b', 64)) is not null, 'IP budget before limit');
  end loop;
  perform pg_temp.assert_true(public.submit_public_teacher_application('different@example.test', 'math', details, repeat('b', 64)) is null, 'IP budget enforced across emails');
end;
$$;
reset role;

select pg_temp.assert_true(
  (select count(*) = 24 and bool_and(status = 'pending' and requester_id is null and email_verified_at is null
    and teacher_user_id is null and not (details ? 'role')) from public.teacher_applications),
  'only pending records are created with no account, verification, or role'
);

set local role authenticated;
select pg_temp.assert_true((select count(*) = 0 from public.teacher_applications), 'authenticated users cannot read guest submissions through RLS');
reset role;

rollback;
