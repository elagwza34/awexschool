select (select json_object_agg(status,n) from (select coalesce(p.status,'missing') status,count(*) n from auth.sessions s left join public.profiles p on p.user_id=s.user_id group by 1) a) sessions,
(select array_agg(pg_get_constraintdef(oid)) from pg_constraint where conrelid='public.account_lifecycle_audit'::regclass) as constraints,
(select array_agg(pg_get_constraintdef(oid)) from pg_constraint where conrelid='public.profiles'::regclass and contype='c' and pg_get_constraintdef(oid) like '%status%') status_constraint,
(select count(*) from auth.sessions where not_after<=now()) expired,
(select array_agg(r) from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'public.account_lifecycle_audit','update,delete,truncate')) grants;
