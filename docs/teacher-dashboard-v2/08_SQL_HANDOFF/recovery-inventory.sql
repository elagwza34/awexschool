select (select count(*) from storage.buckets) buckets,
 (select count(*) from storage.objects) objects,
 (select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname in ('public','academic','finance','liveschool_internal') and not c.convalidated) unvalidated_constraints,
 (select count(*) from pg_index i join pg_class t on i.indrelid=t.oid join pg_namespace n on n.oid=t.relnamespace where n.nspname in ('public','academic','finance','liveschool_internal') and not i.indisvalid) invalid_indexes,
 (select count(*) from pg_extension) extensions,
 (select count(*) from supabase_migrations.schema_migrations) migrations,
 (select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname in ('public','academic','finance','liveschool_internal') and c.contype='f') foreign_keys,
 (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','academic','finance','liveschool_internal') and not t.tgisinternal) triggers;
