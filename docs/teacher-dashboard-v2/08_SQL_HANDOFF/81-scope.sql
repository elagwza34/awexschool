select proname,prosrc from pg_proc where pronamespace in ('finance'::regnamespace,'liveschool_internal'::regnamespace) and proname in ('has_active_role','log');
