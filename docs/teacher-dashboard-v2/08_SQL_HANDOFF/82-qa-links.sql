select policyname,qual from pg_policies where schemaname='public' and tablename='guardian_links' and cmd in ('SELECT','ALL')
