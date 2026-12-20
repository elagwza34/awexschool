-- Read-only recovery supplement. No table contents, Auth identities, provider keys or customer files.
with app as (
 select n.oid from pg_namespace n where n.nspname in ('public','finance','academic','liveschool_internal')
), objects as (
 select c.* from pg_class c where c.relnamespace in (select oid from app)
 and c.relkind in ('r','p','v','m','S')
), routines as (
 select p.* from pg_proc p where p.pronamespace in (select oid from app) and prokind in ('f','p')
 and not exists(select from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
)
select current_timestamp captured,
 (select json_agg(json_build_array(oid::regprocedure,pg_get_functiondef(oid),pg_get_userbyid(proowner),proacl))
    from routines) routines,
 (select json_agg(json_build_array(oid::regclass,relkind,pg_get_userbyid(relowner),relacl,relrowsecurity,relforcerowsecurity,
  case when relkind in ('v','m') then pg_get_viewdef(oid) end)) from objects) tables,
 (select json_agg(json_build_array(a.attrelid::regclass,a.attnum,a.attname,format_type(atttypid,atttypmod),
   attnotnull,attidentity,attgenerated,attacl,pg_get_expr(d.adbin,d.adrelid)))
    from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
    where attrelid in (select oid from objects) and attnum>0 and not attisdropped) columns,
 (select json_agg(json_build_array(conrelid::regclass,conname,convalidated,pg_get_constraintdef(oid)))
    from pg_constraint where conrelid in(select oid from objects)) constraints,
 (select json_agg(pg_get_indexdef(indexrelid)) from pg_index where indrelid in(select oid from objects)) indexes,
 (select json_agg(p) from pg_policies p where schemaname in ('public','finance','academic','liveschool_internal','storage','realtime')) policies,
 (select json_agg(json_build_array(pg_get_triggerdef(oid),tgenabled)) from pg_trigger
    where not tgisinternal and (tgrelid in(select oid from objects) or tgfoid in(select oid from routines))) triggers,
 (select json_agg(json_build_array(extname,extversion)) from pg_extension) extensions,
 (select json_agg(version order by version) from supabase_migrations.schema_migrations) ledger,
 (select json_agg(json_build_array(n.nspname,c.relname,a.attname,format_type(a.atttypid,a.atttypmod))) from pg_attribute a
    join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('auth','storage') and c.relkind='r' and a.attnum>0 and not a.attisdropped) dependencies;
