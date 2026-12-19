select (select count(*) from finance.orders) orders,(select count(*) from finance.offers) offers,(select count(*) from finance.postings) postings,(select count(*) from finance.entitlements) rights,
(select count(*) from finance.refunds) refunds,
(select array_agg(n.nspname||'.'||p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('finance','liveschool_internal','academic') and p.proname in ('qualified','managed_courses','activate','notify_event','access_allowed','can_play','checkpoint','learning_group_seats_used','group_snapshot','current_state','student_scope','remedial_entitled','validate_service_order')) helpers,
(select array_agg(attname) from pg_attribute where attrelid='finance.offers'::regclass and attnum>0) offer_columns,
to_regclass('liveschool_internal.specializations') specializations,to_regclass('academic.operational_closures') closures;
