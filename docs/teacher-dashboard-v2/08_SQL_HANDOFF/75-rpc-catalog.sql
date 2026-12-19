-- Metadata only. One JSON object per row for psql -At and CLI JSON.
select json_build_object(
 'schema',n.nspname,'name',p.proname,'args',pg_get_function_identity_arguments(p.oid),
 'names',coalesce(p.proargnames[1:p.pronargs],array[]::text[]),'defaults',p.pronargdefaults,
 'returns',pg_get_function_result(p.oid),'definer',p.prosecdef,
 'roles',array(select r from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,p.oid,'execute')),
 'hash',encode(sha256(convert_to(replace(p.prosrc,chr(13),''),'UTF8')),'hex'),
 'refs',array(select distinct lower(m[1]) from regexp_matches(p.prosrc,'((?:public|academic|liveschool_internal|finance|auth|storage|realtime)\.[a-z_][a-z_0-9]*)','gi') m order by 1)
) as entry
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where p.prokind='f' and n.nspname not in ('pg_catalog','information_schema')
 and n.nspname not like 'pg_%'
 and not exists(select from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
union all
select json_build_object('relation',n.nspname||'.'||c.relname,'rls',c.relrowsecurity,
 'policies',array(select polname from pg_policy where polrelid=c.oid order by polname))
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','academic','finance','liveschool_internal','storage','realtime','auth') and c.relkind in ('p','r','v','m');
