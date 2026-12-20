begin;
do $$
begin
  if current_database() <> 'qa85_connected' or inet_server_addr() is distinct from '127.0.0.1'::inet
    or not current_setting('plpgsql.check_asserts')::boolean then raise exception 'Wrong fixture'; end if;
  assert not has_function_privilege('anon','public.student_my_groups_v2()','execute');
  assert has_function_privilege('authenticated','public.student_my_groups_v2()','execute');
end $$;
savepoint recovery;
revoke execute on function public.student_my_groups_v2() from authenticated;
do $$ begin assert not has_function_privilege('authenticated','public.student_my_groups_v2()','execute'); end $$;
rollback to recovery;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub',md5('student')::uuid::text,true);
  assert (select count(*)=2 from public.student_my_groups_v2());
  perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
  assert not exists(select from public.student_my_groups_v2());
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  assert not exists(select from public.student_my_groups_v2());
end $$;
rollback;
select 'PASS student group visibility and isolation';
