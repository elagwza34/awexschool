# Assignment archive SQL Editor handoff

Status: PENDING OWNER SQL. This package is ordered for manual execution after production schema parity is established. No production SQL was executed during local remediation.

1. Run the read-only preflight below. Confirm the archive column is timestamptz and the submissions foreign key restricts deletion. Confirm the production migration ledger contains the expected dependency migrations or reconcile them with the owner before proceeding.
2. Copy the complete canonical migration [20261211120000_guard_archived_assignment_submissions.sql](../../../supabase/migrations/20261211120000_guard_archived_assignment_submissions.sql) into SQL Editor and execute it once as the migration owner. It runs in a transaction, creates a private trigger function, serializes submission creation against archive status updates, and narrows submission grants. It does not delete, rewrite or backfill rows.
3. Run the postflight. Expect the trigger and function to exist. Application-only roles should have no function execute grant. The service role should retain INSERT and column UPDATE on feedback, with neither DELETE nor UPDATE on assignment_id.
4. Record execution and reconcile the production migration ledger through the established owner process. Only after separate deployment authorization, deploy the matching app candidate and verify role-specific read-only journeys.

## Preflight SQL

```sql
select table_schema, table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'course_assignments' and column_name = 'archived_at')
    or (table_name = 'course_assignment_submissions'
      and column_name in ('assignment_id', 'feedback')));

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.course_assignment_submissions'::regclass
  and contype = 'f';

select version
from supabase_migrations.schema_migrations
where version in ('20261210160000', '20261210170000', '20261211120000')
order by version;

select to_regnamespace('liveschool_internal') is not null as schema_exists,
       to_regprocedure('liveschool_internal.guard_assignment_submission_archive()') is null as new_function_absent;
```

Expected: two dependency entries, no new entry yet, schema exists, function absent, archive timestamp column and RESTRICT foreign key present.

## Postflight SQL

```sql
select tgname, tgenabled, pg_get_triggerdef(oid)
from pg_trigger
where tgrelid = 'public.course_assignment_submissions'::regclass
  and tgname = 'guard_assignment_submission_archive';

select has_function_privilege('authenticated',
         'liveschool_internal.guard_assignment_submission_archive()', 'execute') as authenticated_execute,
       has_table_privilege('service_role', 'public.course_assignment_submissions', 'insert') as service_insert,
       has_table_privilege('service_role', 'public.course_assignment_submissions', 'delete') as service_delete,
       has_column_privilege('service_role', 'public.course_assignment_submissions', 'feedback', 'update') as service_feedback,
       has_column_privilege('service_role', 'public.course_assignment_submissions', 'assignment_id', 'update') as service_reassign;
```

Expected privilege booleans in order: false, true, false, true, false. The trigger is enabled for INSERT and UPDATE OF assignment_id.

## Recovery

A failed transaction rolls back. For an application regression, roll back the application artifact while keeping this backward-compatible guard in place. If a separately approved database recovery genuinely requires removing the guard, create a forward migration to drop the trigger first and function second. Preserve the narrowed submission grants unless the database owner verifies an approved consumer that requires additional access. No restoration of data is needed for this migration itself. Take and verify a current recovery point before any production rollout.
