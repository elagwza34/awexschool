do $$
declare
  ticket uuid := '20000000-0000-4000-8000-000000000001';
  agent uuid := '11111111-1111-4111-8111-111111111111';
  technical boolean := current_database()='technical_scope';
  expected integer := case when technical then 3 else 4 end;
begin
  assert exists(select from support_requests where id=ticket and status='resolved'
    and case when technical then escalated_manager_id is null else escalated_manager_id='22222222-2222-4222-8222-222222222222' end);
  assert (select count(*) from support_replies)=1;
  assert exists(select from support_replies where author_id=agent and request_id=ticket and body='Registry reply');
  assert (select count(*) from support_request_activity)=expected;
  assert (select count(*) from support_request_activity where request_id=ticket and actor_id=agent)=expected;
  assert not exists(select from support_requests where id<>ticket and status<>'new');
end $$;
