select
 (select count(*) from pg_class where relnamespace='finance'::regnamespace and relname in ('term_seats','term_windows','term_quotes')
 and relrowsecurity and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE')
 and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')) protected_tables,
 (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in ('publish_reserved_term','student_term_quote','student_term_holds')
 and prosecdef and has_function_privilege('authenticated',oid,'EXECUTE') and not has_function_privilege('anon',oid,'EXECUTE')) scoped_functions,
 (select count(*) from pg_trigger where tgname in ('reserve_basket','release_term_hold','check_term_payment','guard_term_seat') and tgenabled='O') triggers_enabled,
 (select count(*) from finance.term_windows) configured,
 (select count(*) from finance.claims) claims,
 (select count(*) from public.group_join_requests) requests;
