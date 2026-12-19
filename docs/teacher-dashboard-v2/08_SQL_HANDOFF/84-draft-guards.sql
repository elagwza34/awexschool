select has_function_privilege('authenticated','public.require_assurance()','execute') allowed,(select prosrc from pg_proc where proname='remedial_inbox_event' limit 1) event;
