begin;
\ir auto-group-setup.sql
do $$
declare
  teacher uuid:=md5('teacher')::uuid;
  child uuid:=md5('student')::uuid;
  admin_id uuid:=md5('admin')::uuid;
  token uuid;
begin
  assert current_database()='reporting024';
  assert not has_function_privilege('anon','public.enable_teacher_parent()','execute');
  assert not has_table_privilege('authenticated','liveschool_internal.teacher_parent_activations','insert');
  perform set_config('request.jwt.claim.sub',child::text,true);
  assert not public.enable_teacher_parent();
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  assert not public.enable_teacher_parent();
  perform set_config('request.jwt.claim.sub',teacher::text,true);
  update auth.users set banned_until=now()+interval '1 hour' where id=teacher;
  assert not public.enable_teacher_parent();
  update auth.users set banned_until=null where id=teacher;
  set local role authenticated;
  assert public.enable_teacher_parent();
  assert public.enable_teacher_parent();
  assert public.family_requests()->'links'='[]'::jsonb;
  assert public.request_family_link('student',null) is null;
  token:=public.request_family_link('parent',null);
  assert token is not null and public.request_family_link('join',token) is null;
  reset role;
  assert (select count(*)=1 from liveschool_internal.teacher_parent_activations where actor=teacher);
  assert (select count(*)=2 from public.account_roles where user_id=teacher and role_code in ('teacher','parent'));
  assert not finance.student_scope(teacher,teacher);
  assert not finance.student_scope(teacher,child);
  perform set_config('request.jwt.claim.sub',child::text,true);
  assert public.request_family_link('join',token)=token;
  perform set_config('request.jwt.claim.sub',teacher::text,true);
  assert not public.review_family_link(token,true,'self review',true);
  assert not finance.student_scope(teacher,child);
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  assert public.review_family_link(token,true,'isolated family proof',true);
  assert finance.student_scope(teacher,child);
  assert not finance.student_scope(teacher,md5('other')::uuid);
  insert into public.group_members(group_id,student_id) values(md5('group')::uuid,child);
  assert (select count(*)=1 from public.teacher_family_overlaps());
  perform set_config('request.jwt.claim.sub',teacher::text,true);
  assert not exists(select from public.teacher_family_overlaps());
  assert jsonb_array_length(public.family_requests()->'links')=1;
end $$;
rollback;
