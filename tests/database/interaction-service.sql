-- This file is loaded only inside the authenticated disposable service_scope fixture.
insert into profiles values
 ('11111111-1111-4111-8111-111111111111','Agent','active'),
 ('22222222-2222-4222-8222-222222222222','Escalation Manager','active'),
 ('33333333-3333-4333-8333-333333333333','Other agent','active');
insert into account_roles select user_id,case display_name when 'Escalation Manager' then 'manager' else 'customer_service' end
from profiles;
insert into support_requests(id,title,details,contact_name,contact_email,status,created_at,service_category,assigned_staff_id)
select case display_name when 'Agent' then '20000000-0000-4000-8000-000000000001'::uuid
       else '20000000-0000-4000-8000-000000000002'::uuid end,
       display_name||' ticket','QA request','Fixture','fixture@example.test','new',now(),'general',user_id
from profiles where display_name in ('Agent','Other agent');
alter table support_replies alter column created_at set default now();
