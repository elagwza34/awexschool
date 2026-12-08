begin;

insert into public.profiles(user_id, display_name, status) values
  ('a8000000-0000-4000-8000-000000000001', 'Admin', 'active'),
  ('a8000000-0000-4000-8000-000000000002', 'Student', 'active'),
  ('a8000000-0000-4000-8000-000000000003', 'Inactive admin', 'disabled');
insert into public.account_roles(user_id, role_code) values
  ('a8000000-0000-4000-8000-000000000001', 'admin'),
  ('a8000000-0000-4000-8000-000000000002', 'student'),
  ('a8000000-0000-4000-8000-000000000003', 'admin');
insert into public.learning_groups(id, name) values
  ('a8000000-0000-4000-8000-000000000004', 'Empty group'),
  ('a8000000-0000-4000-8000-000000000005', 'Linked group');
insert into public.chat_threads(group_id) values ('a8000000-0000-4000-8000-000000000005');

do $test$
begin
  if has_function_privilege('anon', 'public.delete_learning_group(uuid,uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.delete_learning_group(uuid,uuid)', 'execute') then
    raise exception 'delete_learning_group must be restricted to the service role';
  end if;
end;
$test$;

set local role service_role;
do $test$
declare
  actor uuid;
  admin_id constant uuid := 'a8000000-0000-4000-8000-000000000001';
  empty_group constant uuid := 'a8000000-0000-4000-8000-000000000004';
  linked_group constant uuid := 'a8000000-0000-4000-8000-000000000005';
begin
  foreach actor in array array['a8000000-0000-4000-8000-000000000002'::uuid, 'a8000000-0000-4000-8000-000000000003'::uuid] loop
    begin
      perform public.delete_learning_group(actor, empty_group);
      raise exception 'unauthorized actor deleted a group';
    exception when insufficient_privilege then null;
    end;
  end loop;

  begin
    perform public.delete_learning_group(admin_id, linked_group);
    raise exception 'delete removed a group with a linked chat';
  exception when foreign_key_violation then null;
  end;

  perform public.delete_learning_group(admin_id, empty_group);
  begin
    perform public.delete_learning_group(admin_id, empty_group);
    raise exception 'delete succeeded for a missing group';
  exception when no_data_found then null;
  end;
end;
$test$;
reset role;

do $test$
begin
  if not exists (select 1 from public.chat_threads where group_id = 'a8000000-0000-4000-8000-000000000005') then
    raise exception 'linked chat was removed';
  end if;
end;
$test$;

rollback;
