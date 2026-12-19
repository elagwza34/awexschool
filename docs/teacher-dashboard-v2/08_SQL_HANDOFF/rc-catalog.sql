with objects as (
  select c.oid, n.nspname as schema_name, c.relname, c.relkind, c.relrowsecurity,
    case when n.nspname='public' then '' else n.nspname||'.' end||c.relname as key
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname in ('public','academic','finance','liveschool_internal') and c.relkind in ('r','p','v','m')
), entries(kind,object_name,definition) as (
  select 'relation',key,relkind::text||':'||relrowsecurity::text from objects
  union all select 'column',key||'.'||a.attname,format_type(a.atttypid,a.atttypmod)||':'||a.attnotnull::text||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),'')
    from objects o join pg_attribute a on a.attrelid=o.oid left join pg_attrdef d on d.adrelid=o.oid and d.adnum=a.attnum where a.attnum>0 and not a.attisdropped
  union all select 'constraint',key||'.'||c.conname,pg_get_constraintdef(c.oid) from objects o join pg_constraint c on c.conrelid=o.oid
  union all select 'index',key||'.'||i.indexname,i.indexdef from objects o join pg_indexes i on i.schemaname=o.schema_name and i.tablename=o.relname
  union all select 'trigger',key||'.'||t.tgname,pg_get_triggerdef(t.oid) from objects o join pg_trigger t on t.tgrelid=o.oid where not t.tgisinternal
  union all select 'policy',key||'.'||p.policyname,json_build_array(p.cmd,p.roles,p.qual,p.with_check)::text from objects o join pg_policies p on p.schemaname=o.schema_name and p.tablename=o.relname
  union all select 'storage policy',p.policyname,json_build_array(p.tablename,p.cmd,p.roles,p.qual,p.with_check)::text from pg_policies p where p.schemaname='storage'
  union all select 'storage bucket',id,public::text from storage.buckets
  union all select 'table grant',key||'.'||r||'.'||v,has_table_privilege(r,o.oid,v)::text from objects o cross join unnest(array['anon','authenticated','service_role']) r cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) v
  union all select 'column grant',table_schema||'.'||table_name||'.'||column_name||'.'||grantee||'.'||privilege_type,'true'
    from information_schema.column_privileges where table_schema in ('public','academic','finance','liveschool_internal') and grantee in ('anon','authenticated','service_role')
    and not has_table_privilege(grantee,format('%I.%I',table_schema,table_name),privilege_type)
  union all select 'function',p.oid::regprocedure::text,json_build_array(p.prosecdef,p.provolatile,
    (select setting from unnest(p.proconfig) setting where setting like 'search_path=%' limit 1),pg_get_userbyid(p.proowner),
    array(select r from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,p.oid,'execute')),
    md5(replace(pg_get_functiondef(p.oid),chr(13),'')))::text
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','academic','finance','liveschool_internal') and p.prokind in ('f','p')
    and not exists(select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
)
select kind,object_name,md5(definition) as digest from entries order by kind,object_name;
