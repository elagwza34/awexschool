select (select count(*) from public.support_requests) requests,(select count(*) from public.support_replies) replies,
to_regprocedure('liveschool_internal.messaging_ticket(uuid,uuid)') ticket,
(select array_agg(attname) from pg_attribute where attrelid='public.support_requests'::regclass and attnum>0) fields,
(select count(*) from public.account_roles) roles, (select count(*) from public.session_attendance) marks;
