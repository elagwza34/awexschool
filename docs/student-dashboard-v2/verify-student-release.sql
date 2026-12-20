-- Read-only verification of both additive features, no customer rows.
begin read only;
set local statement_timeout='8s';
with expected(signature, fingerprint) as (
  values ('public.student_my_groups_v2()', 'c35e425fcb7d6a26be277970e005b332'),
    ('public.student_homework_draft(uuid,text,integer)', 'c373419643a3f3fa5f4200a9014664ed')
)
, routines as (
select e.signature, md5(replace(p.prosrc,chr(13),''))=e.fingerprint as matches,
  p.prosecdef as secured, p.proconfig as config,
  has_function_privilege('anon',p.oid,'execute') as guest,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated
from expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
), relations as (
select c.relname,c.relrowsecurity,
  has_table_privilege('authenticated',c.oid,'select,insert,update,delete') as direct_access,
  exists(select from pg_publication_tables x where x.schemaname=n.nspname and x.tablename=c.relname) as published
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.oid in (to_regclass('liveschool_internal.student_homework_drafts'), to_regclass('public.group_members'))
)
select (select jsonb_agg(routines) from routines) as routines,
       (select jsonb_agg(relations) from relations) as relations;
rollback;
