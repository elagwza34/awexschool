param(
  [switch]$InteractionOnly,
  [switch]$StudentAccountsOnly,
  [switch]$IntroOnly,
  [switch]$CatalogOnly,
  [switch]$ConnectedOnly,
  [switch]$SchemaOnly,
  [switch]$IntakeOnly,
  [switch]$CaptureCatalog,
  [string]$PgBin = 'C:/Program Files/PostgreSQL/17/bin',
  [ValidateRange(1024, 65535)][int]$FixturePort = 56422
)
$ErrorActionPreference = 'Stop'

$workspace = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if ((Get-Location).Path -ne $workspace) { throw 'Run from the canonical repository root' }
$sqlPackage = 'docs/audits/master-audit/production-sql'
$handoffMigrations = @{
  '10_ASSIGNMENT_ARCHIVE_GUARD.sql' = '20261211120000_guard_archived_assignment_submissions.sql'
  '20_REMEDIAL_REPORTING.sql' = '20261211130000_include_remedial_reporting_activity.sql'
}
foreach ($entry in $handoffMigrations.GetEnumerator()) {
  if ((Get-FileHash "$sqlPackage/$($entry.Key)").Hash -ne (Get-FileHash "supabase/migrations/$($entry.Value)").Hash) {
    throw "Owner SQL copy has diverged: $($entry.Key)"
  }
}
if (Get-NetTCPConnection -State Listen -LocalPort $FixturePort -ErrorAction SilentlyContinue) {
  throw "Fixture port $FixturePort is already in use. Existing services were left untouched."
}
$results = Join-Path $workspace 'test-results'
if (!(Test-Path -LiteralPath $results)) { [void](New-Item -ItemType Directory -Path $results) }
if ((Get-Item -LiteralPath $results).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw 'Use a test-results directory inside the repository'
}
$fixture = Join-Path $results ('native-contracts-' + [guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $fixture)
$data = Join-Path $fixture 'pgdata'
$passwordFile = Join-Path $fixture 'init-password'
$previousPassword = $env:PGPASSWORD
$started = $false
$runId = Split-Path -Leaf $fixture
$expires = [DateTime]::UtcNow.AddHours(2)
$manifest = Join-Path $fixture 'ownership.json'
function Write-IsolationManifest([string]$State) {
  [ordered]@{run=$runId; engine='disposable-postgres'; ownerScope='entire private cluster'; port=$FixturePort;
    expiresUtc=$expires.ToString('o'); connected=[bool]$ConnectedOnly; state=$State;
    datasetHash=(Get-FileHash 'tests/database/connected-acceptance.sql').Hash
  } | ConvertTo-Json | Set-Content -LiteralPath $manifest -Encoding UTF8
}
Write-IsolationManifest 'allocated'

function Assert-FixtureDatabase([string]$Database) {
  if (!$started -or [DateTime]::UtcNow -ge $expires -or $Database -notmatch '^[a-zA-Z0-9_]+$') { throw 'Invalid or expired disposable fixture scope' }
}
function Invoke-FixtureSql([string]$Database, [string[]]$SqlArguments) {
  Assert-FixtureDatabase $Database
  & "$PgBin/psql.exe" -h 127.0.0.1 -p $FixturePort -U postgres -d $Database -X -q -v ON_ERROR_STOP=1 @SqlArguments
  if ($LASTEXITCODE -ne 0) { throw "Isolated psql failed for $Database" }
}

function Invoke-TeacherIntakeContracts {
  Invoke-FixtureSql postgres @('-c', 'create database public_teacher_intake')
  Invoke-FixtureSql public_teacher_intake @('-f', 'tests/database/public-teacher-intake-baseline.sql')
  $authorization = Get-Content -Raw 'supabase/migrations/20261126170000_phase02_authorization_isolation.sql'
  $limiter = [regex]::Match($authorization, '(?s)create or replace function liveschool_internal\.consume_teacher_intake_limit\(.*?\$function\$;')
  if (!$limiter.Success) { throw 'Could not load the canonical teacher intake limiter' }
  Invoke-FixtureSql public_teacher_intake @('-c', $limiter.Value)
  foreach ($file in 'supabase/migrations/20261204120000_public_teacher_applications.sql',
    'tests/database/public-teacher-intake.sql',
    'supabase/migrations/20261204124500_teacher_applicant_auth.sql',
    'tests/database/teacher-applicant-auth.sql') {
    Invoke-FixtureSql public_teacher_intake @('-f', $file)
  }
  Write-Output 'public teacher intake and applicant Auth SQL contracts PASS'
  Invoke-FixtureSql public_teacher_intake @('-c', "do `$`$ begin if not exists(select from pg_roles where rolname='supabase_auth_admin') then create role supabase_auth_admin; end if; end `$`$; create table auth.identities(user_id uuid,provider text,identity_data jsonb)")
  Invoke-FixtureSql public_teacher_intake @('-f','supabase/migrations/20261218235900_google_oauth_onboarding.sql')
  Invoke-FixtureSql public_teacher_intake @('-f','tests/database/google-auth.sql')
  Invoke-FixtureSql public_teacher_intake @('-f','supabase/migrations/20261219180000_teacher_intake_records.sql')
  Invoke-FixtureSql public_teacher_intake @('-f','tests/database/teacher-applicant-auth.sql')
  Invoke-FixtureSql public_teacher_intake @('-c', "alter table auth.users add column if not exists banned_until timestamptz; alter table public.subjects add column active boolean default true, add column category text default 'school'; create table public.grade_subjects(subject_id text,grade_id text,academic_year integer,branch text); insert into public.grade_subjects values('math','primary-1',2026,'common'),('math','secondary-2',2026,'review')")
  Invoke-FixtureSql public_teacher_intake @('-f','supabase/migrations/20261221020000_approve_teacher_documents.sql')
  Invoke-FixtureSql public_teacher_intake @('-f','tests/database/teacher-applicant-auth.sql')
  Write-Output 'Atomic teacher verification and activation PASS'
  Invoke-FixtureSql public_teacher_intake @('-f','tests/database/admin-people.sql')
  Invoke-FixtureSql public_teacher_intake @('-f','tests/database/teacher-onboarding.sql')
  Invoke-FixtureSql public_teacher_intake @('-f','tests/database/teacher-applicant-auth.sql')
  Invoke-FixtureSql public_teacher_intake @('-f','tests/database/teacher-corrections.sql')
  & node tests/database/onboarding-race.mjs $FixturePort
  if ($LASTEXITCODE) { throw 'Concurrent onboarding failed' }
  Write-Output 'Onboarding queue, evidence history and authorization PASS'
  Write-Output 'Google onboarding, staff hook and legacy teacher signup PASS'
}

try {
  $env:PGPASSWORD = [guid]::NewGuid().ToString('N')
  [IO.File]::WriteAllText($passwordFile, $env:PGPASSWORD)
  # This disposable cluster never needs crash recovery. Avoid syncing thousands of fixture files.
  & "$PgBin/initdb.exe" -D $data -U postgres --auth=scram-sha-256 --pwfile=$passwordFile --no-locale --encoding=UTF8 --no-sync
  if ($LASTEXITCODE -ne 0) { throw 'Isolated initdb failed' }
  Remove-Item -LiteralPath $passwordFile
  & "$PgBin/pg_ctl.exe" -D $data -l (Join-Path $fixture 'postgres.log') -o "-F -h 127.0.0.1 -p $FixturePort" -w start
  if ($LASTEXITCODE -ne 0) { throw 'Isolated PostgreSQL startup failed' }
  $started = $true
  Write-IsolationManifest 'active'
  $identity = & "$PgBin/psql.exe" -X -At -h 127.0.0.1 -p $FixturePort -U postgres -d postgres -c "select current_setting('data_directory') where inet_server_addr()='127.0.0.1'::inet"
  if ($LASTEXITCODE -or !$identity -or (Resolve-Path -LiteralPath $identity).Path -ne $data) { throw 'Wrong disposable cluster' }
  foreach ($invalid in @('postgres://external.invalid/blocked','host=external.invalid')) {
    try { Assert-FixtureDatabase $invalid; throw 'Target accepted' }
    catch { if ($_.Exception.Message -ne 'Invalid or expired disposable fixture scope') { throw } }
  }
  Write-Output "PASS isolated run $runId, cluster ownership and connection override denials"
  if ($InteractionOnly) {
    Invoke-FixtureSql postgres @('-c','create role anon; create role authenticated; create role service_role bypassrls')
    Invoke-FixtureSql postgres @('-c','create database service_scope')
    Invoke-FixtureSql service_scope @('-f','tests/database/customer-service-scope.sql')
    Invoke-FixtureSql service_scope @('-f','tests/database/interaction-service.sql')
    Invoke-FixtureSql postgres @('-c','create database technical_scope template service_scope')
    Invoke-FixtureSql technical_scope @('-c',"update account_roles set role_code='support' where role_code='customer_service'; update support_requests set service_category='technical'")
    $env:INTERACTION_DB_SECRET = [guid]::NewGuid().ToString('N')
    $env:INTERACTION_DB_PORT = "$FixturePort"
    $env:INTERACTION_DB_RUN = $runId
    $clusterSecret = $env:PGPASSWORD
    try {
      "create role interaction_driver login noinherit password '$env:INTERACTION_DB_SECRET'; grant authenticated to interaction_driver;" |
        & "$PgBin/psql.exe" -h 127.0.0.1 -p $FixturePort -U postgres -d service_scope -X -q -v ON_ERROR_STOP=1
      if ($LASTEXITCODE) { throw 'Failed to prepare restricted interaction driver' }
      $env:PGPASSWORD = ''
      foreach ($agent in @('support','customer_service')) {
        $env:INTERACTION_AGENT = $agent
        & node node_modules/@playwright/test/cli.js test -c playwright.service-interaction.config.ts --reporter=list
        if ($LASTEXITCODE) { throw "Connected interaction failed for $agent" }
      }
    } finally {
      $env:PGPASSWORD = $clusterSecret
      $env:INTERACTION_DB_PORT = $null
      $env:INTERACTION_DB_SECRET = $null
      $env:INTERACTION_AGENT = $null
      $env:INTERACTION_DB_RUN = $null
    }
    Invoke-FixtureSql service_scope @('-f','tests/database/interaction-postflight.sql')
    Invoke-FixtureSql technical_scope @('-f','tests/database/interaction-postflight.sql')
    Write-Output 'PASS service browser, restricted RPC, activity, target and rejection'
    return
  }
  if ($StudentAccountsOnly) {
    Invoke-FixtureSql postgres @('-f','tests/database/intro-fixture.sql')
    Invoke-FixtureSql postgres @('-f','tests/database/student-account-contract.sql')
    return
  }
  if ($IntroOnly) {
    Invoke-FixtureSql postgres @('-f','tests/database/intro-fixture.sql')
    Invoke-FixtureSql postgres @('-1','-f','supabase/migrations/20261227010000_teacher_introductions.sql')
    Invoke-FixtureSql postgres @('-f','tests/database/intro-contract.sql')
    & node tests/database/intro-race.mjs $FixturePort
    if ($LASTEXITCODE) { throw 'Concurrent introduction decisions failed' }
    return
  }
  if ($CatalogOnly) {
    Invoke-FixtureSql postgres @('-f','tests/database/subject-catalog.sql')
    return
  }
  if ($IntakeOnly) {
    Invoke-FixtureSql postgres @('-c','create role anon; create role authenticated; create role service_role bypassrls')
    Invoke-TeacherIntakeContracts
    if ($CaptureCatalog) {
      Invoke-FixtureSql public_teacher_intake @('-A','-t','-o',"$results/rpc-public_teacher_intake.jsonl",'-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/75-rpc-catalog.sql')
    }
    return
  }
  if ($SchemaOnly) {
    Invoke-FixtureSql postgres @('-c','create database drift_fixture')
    Invoke-FixtureSql drift_fixture @('-f','tests/database/drift-baseline.sql')
    # The historical chain is pinned to the reviewed inventory. Never apply to a linked project.
    $history = Import-Csv 'docs/audits/master-production-readiness/files.csv' | Where-Object {
      $_.file -match '^supabase/migrations/20261[12][0-9]{8}_[a-z0-9_]+\.sql$' -and $_.file -notmatch '20261217010000'
    }
    if ($history.Count -ne 61) { throw 'Unexpected drift inventory' }
    foreach ($item in $history) {
      if ((Get-FileHash -LiteralPath $item.file).Hash -ne $item.sha256) { throw "History changed: $($item.file)" }
      if ($item.file -match 'messaging_reminders|exam_jobs|finance_jobs') { continue }
      if ($item.file -match '20261124010000_') {
        # Empty fixture only. The historical preflight resolves columns and relations
        # before their own additive DDL. Stage those exact definitions first.
        $ddl = Get-Content -Raw -LiteralPath $item.file
        $roster = [regex]::Match($ddl,'(?s)create table if not exists public\.session_roster_snapshots .*?-- Additive reconciliation').Value
        if (!$roster) { throw 'Missing preflight fixture definitions' }
        Invoke-FixtureSql drift_fixture @('-c','alter table public.course_enrollments add column reviewed_by uuid references public.profiles(user_id) on delete restrict')
        Invoke-FixtureSql drift_fixture @('-c',$roster)
        Invoke-FixtureSql drift_fixture @('-c','alter table public.session_attendance add column if not exists marked_by uuid references public.profiles(user_id) on delete restrict')
      }
      if ($item.file -match '20261126150000_') {
        # The Phase 01.7 package is a documented dependency missing from the ledger.
        # Point its preservation assertions only at synthetic metadata in this empty fixture.
        $bridge = 'docs/database-history/06_PHASE_01_7_MIGRATION.sql'
        $pin = Import-Csv 'docs/audits/master-production-readiness/files.csv' | Where-Object file -eq $bridge
        if ((Get-FileHash $bridge).Hash -ne $pin.sha256) { throw 'Unexpected bridge package' }
        Invoke-FixtureSql drift_fixture @('-c',"create schema fixture_meta; create table fixture_meta.versions as select '20261124010000'::text as version")
        $body = [IO.File]::ReadAllText((Resolve-Path $bridge)).Replace('supabase_migrations.schema_migrations','fixture_meta.versions')
        $env:PGCLIENTENCODING='UTF8'
        $OutputEncoding=[Text.UTF8Encoding]::new($false)
        $body | & "$PgBin/psql.exe" -h 127.0.0.1 -p $FixturePort -U postgres -d drift_fixture -X -q -v ON_ERROR_STOP=1
        if ($LASTEXITCODE) { throw 'Isolated phase 01.7 fixture failed' }
      }
      Write-Output $item.file
      Invoke-FixtureSql drift_fixture @('-f',$item.file)
    }
    & node tests/database/drift-catalog.mjs $FixturePort
    if ($LASTEXITCODE) { throw 'Catalog comparison failed' }
    Invoke-FixtureSql drift_fixture @('-f','supabase/migrations/20261217010000_guard_admin_role_updates.sql')
    Invoke-FixtureSql drift_fixture @('-f','tests/database/drift-role-contract.sql')
    if ($CaptureCatalog) {
      Invoke-FixtureSql drift_fixture @('-A','-t','-o',"$results/acceptance-history.json",'-f','scripts/acceptance-fingerprints.sql')
    }
    Write-Output 'Reconstructed lifecycle and role contract PASS'
    return
  }
  # The assignment fixture creates its own roles, which are cluster-wide.
  Invoke-FixtureSql postgres @('-c', 'create database assignment_archive')
  foreach ($file in 'tests/database/assignment-archive-baseline.sql',
    'supabase/migrations/20261210160000_archive_course_assignments.sql',
    'supabase/migrations/20261210170000_grant_assignment_delete_update.sql',
    'docs/audits/master-audit/production-sql/01_READ_ONLY_PREFLIGHT.sql',
    'supabase/migrations/20261211120000_guard_archived_assignment_submissions.sql',
    'docs/audits/master-audit/production-sql/11_VERIFY_ASSIGNMENT.sql',
    'docs/audits/master-audit/production-sql/90_POST_MIGRATION_VERIFICATION.sql',
    'tests/database/assignment-archive.sql') {
    Invoke-FixtureSql assignment_archive @('-f', $file)
  }
  Invoke-FixtureSql postgres @('-c', 'drop database assignment_archive')
  Invoke-FixtureSql postgres @('-c', 'create database teacher_scope')
  foreach ($file in 'tests/database/teacher-scope-baseline.sql',
    'supabase/migrations/20261218090000_teacher_group_assignments.sql',
    'tests/database/teacher-scope.sql') {
    Invoke-FixtureSql teacher_scope @('-f', $file)
  }
  Invoke-FixtureSql postgres @('-c', 'drop database teacher_scope')
  Write-Output 'Teacher group scope, history and authenticated SQL contract PASS'
  Invoke-FixtureSql postgres @('-c', 'drop role anon, authenticated, service_role')
  Write-Output 'assignment archive SQL contract PASS'
  Invoke-FixtureSql postgres @('-c', 'create database reporting024')
  $setup = @(
    'tests/database/messaging-baseline.sql',
    'supabase/migrations/20261128150000_messaging.sql',
    'tests/database/finance-baseline.sql',
    'supabase/migrations/20261128160000_exam_core.sql',
    'supabase/migrations/20261128170000_finance_core.sql',
    'supabase/migrations/20261128170100_finance_access.sql',
    'supabase/migrations/20261128170200_finance_receipts.sql',
    'supabase/migrations/20261128170300_finance_compensation.sql',
    'supabase/migrations/20261128170400_finance_reads.sql',
    'supabase/migrations/20261128170600_finance_accounting.sql',
    'supabase/migrations/20261128180000_reporting_activity.sql'
  )
  foreach ($file in $setup) { Invoke-FixtureSql reporting024 @('-f', $file) }
  Invoke-FixtureSql reporting024 @('-f', 'docs/master-implementation/preflight.sql')
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261217161000_selected_exam_results.sql')
  foreach ($contract in 'finance-core', 'exam-core', 'reporting-activity') {
    Invoke-FixtureSql reporting024 @('-f', "tests/database/$contract.sql")
    Write-Output "$contract SQL contract PASS"
  }
  Invoke-FixtureSql postgres @('-c', 'create database editions_fixture template reporting024')
  foreach ($file in 'tests/database/edition-baseline.sql', 'supabase/migrations/20261217160000_course_editions_and_service_scope.sql', 'tests/database/course-editions.sql') {
    Invoke-FixtureSql editions_fixture @('-f', $file)
  }
  Write-Output 'course editions SQL contract PASS'
  Invoke-FixtureSql editions_fixture @('-f','docs/teacher-dashboard-completion/10_MIGRATION_HANDOFF/edition-preflight.sql')
  Invoke-FixtureSql editions_fixture @('-f','supabase/migrations/20261218093000_preserve_reordered_lesson_progress.sql')
  Invoke-FixtureSql editions_fixture @('-f','docs/teacher-dashboard-completion/10_MIGRATION_HANDOFF/edition-postflight.sql')
  Invoke-FixtureSql editions_fixture @('-f','tests/database/course-editions.sql')
  Invoke-FixtureSql editions_fixture @('-f','tests/database/teacher-reorder.sql')
  Write-Output 'Reordered lesson identity, correction and approval SQL contract PASS'
  Invoke-FixtureSql editions_fixture @('-f', 'supabase/migrations/20261217162000_earning_agreement_priority.sql')
  Invoke-FixtureSql editions_fixture @('-f', 'docs/master-implementation/postflight.sql')
  Invoke-FixtureSql editions_fixture @('-f', 'tests/database/agreement-priority.sql')
  Write-Output 'agreement priority and payout SQL contract PASS'
  Invoke-FixtureSql editions_fixture @('-f', 'supabase/migrations/20261217170000_reconciled_financial_periods.sql')
  Invoke-FixtureSql editions_fixture @('-f', 'tests/database/financial-periods.sql')
  Write-Output 'financial reconciliation, carry and close SQL contract PASS'
  & node tests/database/settlement-concurrency.mjs $FixturePort
  if ($LASTEXITCODE) { throw 'Concurrent payout contract failed' }
  Invoke-FixtureSql editions_fixture @('-f','tests/database/teacher-edition-compat.sql')
  Invoke-FixtureSql editions_fixture @('-f','supabase/migrations/20261218190000_teacher_group_editions.sql')
  Invoke-FixtureSql editions_fixture @('-f','tests/database/teacher-group-editions.sql')
  Write-Output 'Teacher specialization and group-only edition publication PASS'
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261208120000_delete_learning_group.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/delete-learning-group.sql')
  Write-Output 'learning-group deletion SQL contract PASS'
  Invoke-FixtureSql postgres @('-c', 'create database learning_group_seats')
  Invoke-FixtureSql learning_group_seats @('-f', 'tests/database/learning-group-seats.sql')
  & node tests/database/group-seat-concurrency.mjs $FixturePort
  if ($LASTEXITCODE) { throw 'Concurrent seat reservation failed' }
  Write-Output 'learning-group seat reservations SQL contract PASS'
  foreach ($file in 'tests/database/remedial-baseline.sql',
    'supabase/migrations/20261128105156_manage_class_sessions.sql',
    'supabase/migrations/20261201120000_remedial_classes.sql',
    'supabase/migrations/20261201121000_manual_session_meetings.sql',
    'supabase/migrations/20261201122000_remedial_messaging.sql',
    'tests/database/remedial-classes.sql') {
    Invoke-FixtureSql reporting024 @('-f', $file)
  }
  Write-Output 'remedial classes, meetings and messaging SQL contract PASS'
  foreach ($file in 'tests/database/remedial-session-baseline.sql',
    'supabase/migrations/20261205120000_remedial_sessions.sql',
    'tests/database/remedial-sessions.sql') {
    Invoke-FixtureSql reporting024 @('-f', $file)
  }
  Write-Output 'remedial sessions SQL contract PASS'
  Invoke-FixtureSql reporting024 @('-f', 'docs/audits/master-audit/production-sql/01_READ_ONLY_PREFLIGHT.sql')
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261211130000_include_remedial_reporting_activity.sql')
  Invoke-FixtureSql reporting024 @('-f', 'docs/audits/master-audit/production-sql/21_VERIFY_REPORTING.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/reporting-remedial.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/reporting-activity.sql')
  Write-Output 'mixed reporting and regular compatibility SQL contracts PASS'
  Invoke-FixtureSql postgres @('-c', 'create database teacher_academic template reporting024')
  Invoke-FixtureSql teacher_academic @('-f','tests/database/teacher-academic-baseline.sql')
  Invoke-FixtureSql teacher_academic @('-f','docs/teacher-dashboard-completion/10_MIGRATION_HANDOFF/preflight.sql')
  Invoke-FixtureSql teacher_academic @('-f','supabase/migrations/20261218090000_teacher_group_assignments.sql')
  Invoke-FixtureSql teacher_academic @('-f','supabase/migrations/20261218091000_teacher_academic_boundaries.sql')
  Invoke-FixtureSql teacher_academic @('-f','supabase/migrations/20261218092000_teacher_profile_review.sql')
  Invoke-FixtureSql teacher_academic @('-f','docs/teacher-dashboard-completion/10_MIGRATION_HANDOFF/postflight.sql')
  Invoke-FixtureSql teacher_academic @('-f','supabase/migrations/20261218180000_teacher_workspace.sql')
  Invoke-FixtureSql teacher_academic @('-f','supabase/migrations/20261218210000_teacher_reviews_and_acceptance.sql')
  Invoke-FixtureSql teacher_academic @('-f','supabase/migrations/20261218220000_teacher_message_audience.sql')
  Invoke-FixtureSql teacher_academic @('-f','tests/database/teacher-academic.sql')
  Write-Output 'Teacher group exam, remedial, notification and conversation SQL contract PASS'
  Invoke-FixtureSql teacher_academic @('-f','supabase/migrations/20261219013000_assessment_approval.sql')
  Invoke-FixtureSql teacher_academic @('-f','tests/database/assessment-approval.sql')
  Write-Output 'Two teachers, private question bank and scoped exam approval PASS'
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261206150000_remedial_join_requests.sql')
  Write-Output 'remedial join requests migration PASS'
  # Reproduce extra table grants in the disposable database only.
  Invoke-FixtureSql reporting024 @('-c', 'grant delete, truncate, references, trigger on public.remedial_join_requests to authenticated')
  Invoke-FixtureSql reporting024 @('-f', 'docs/master-implementation/request-access.sql')
  Invoke-FixtureSql reporting024 @('-f', 'docs/teacher-dashboard-v2/08_SQL_HANDOFF/remedial-privileges-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/remedial-request-workflows.sql')
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261217163000_remedial_request_privileges.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/remedial-request-workflows.sql')
  Invoke-FixtureSql reporting024 @('-f', 'docs/master-implementation/request-access.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/remedial-request-privileges.sql')
  Invoke-FixtureSql reporting024 @('-c', 'grant maintain on public.remedial_join_requests to authenticated')
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261219061000_remedial_request_maintenance.sql')
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261219061000_remedial_request_maintenance.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/remedial-request-maintenance.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/remedial-request-workflows.sql')
  Write-Output 'remedial request privilege SQL contract PASS'
  Invoke-FixtureSql reporting024 @('-f','tests/database/edition-baseline.sql')
  Invoke-FixtureSql reporting024 @('-c',"insert into public.courses(id,title,status,grade_id,subject_id) values(md5('c')::uuid,'Math','published','p2','math')")
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261217160000_course_editions_and_service_scope.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261217162000_earning_agreement_priority.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/master-implementation/phase-2/preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261217170000_reconciled_financial_periods.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261217171000_remedial_service_entitlements.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/master-implementation/phase-2/postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/service-entitlements.sql')
  Write-Output 'independent remedial, group and course entitlement SQL contract PASS'
  Invoke-FixtureSql reporting024 @('-c',"set fixture.interrupted='on'",'-f','tests/database/service-entitlements.sql')
  Write-Output 'Paid order activation after remedial readmission PASS'
  Invoke-FixtureSql reporting024 @('-f','tests/database/teacher-academic-baseline.sql')
  if ($CaptureCatalog) {
    Invoke-FixtureSql reporting024 @('--csv','-o',"$results/rc-before.csv",'-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/rc-catalog.sql')
  }
  foreach ($phase in @(
    '20261218090000_teacher_group_assignments','20261218091000_teacher_academic_boundaries',
    '20261218092000_teacher_profile_review','20261218093000_preserve_reordered_lesson_progress',
    '20261218180000_teacher_workspace'
  )) {
    Invoke-FixtureSql reporting024 @('-f',"supabase/migrations/$phase.sql")
    if ($CaptureCatalog -and $phase -like '2026121809*') {
      Invoke-FixtureSql reporting024 @('--csv','-o',"$results/$phase.csv",'-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/rc-catalog.sql')
    }
  }
  Invoke-FixtureSql reporting024 @('-f','tests/database/teacher-edition-compat.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/workflow-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218190000_teacher_group_editions.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218200000_teacher_service_workflows.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218210000_teacher_reviews_and_acceptance.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218220000_teacher_message_audience.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/workflow-postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/teacher-services.sql')
  Write-Output 'Teacher proposals, meeting window and group course access PASS'
  Invoke-FixtureSql reporting024 @('-f','tests/database/auto-group-baseline.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/operations-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218230000_approved_group_allocation.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/group-context-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219000100_teacher_group_context.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/group-context-postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/auto-group.sql')
  Write-Output 'Paid group approval, overflow, price and notifications PASS'
  Invoke-FixtureSql postgres @('-c','create database allocation_race template reporting024')
  Invoke-FixtureSql allocation_race @('-f','tests/database/auto-group-setup.sql')
  & node tests/database/allocation-concurrency.mjs $FixturePort
  if ($LASTEXITCODE -ne 0) { throw 'Concurrent group allocation failed' }
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218231000_private_lesson_material.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/private-lesson.sql')
  Write-Output 'Sequential lessons and private Storage policy PASS'
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218232000_session_provider_jobs.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/meeting-jobs.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218233000_presence_and_execution.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218234000_portal_private_files.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261218235000_session_requests_exports.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/batch05-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219010000_session_execution_scope.sql')
  # Exercise the executor contract after settlement cycles are installed.
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219011000_operational_reviews.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/operational-reviews.sql')
  Write-Output 'Excuses, family visibility, private notes, obligations and risk settings PASS'
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219012000_service_deadlines.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/service-deadlines.sql')
  Write-Output 'Ticket routing, escalation, closure, reopening and feedback PASS'
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219013000_assessment_approval.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219014000_meeting_artifacts.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/meeting-artifacts.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219015000_settlement_cycles.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219016000_group_submission_deadlines.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/submission-deadlines.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/batch05-postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/session-executor.sql')
  Write-Output 'Mapped provider events, replay and recording authorization PASS'; Write-Output 'Substitute scope, rescheduling, marks and actual payee PASS'
  Invoke-FixtureSql reporting024 @('-f','tests/database/presence-execution.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/portal-files.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/session-requests.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/operations-postflight.sql')
  Write-Output 'Session emergency request, independent decision, cancellation and replay PASS'
  Write-Output 'Chat files, receipt isolation and private qualifications PASS'
  Write-Output 'Attendance interval union, review, automatic earning and all absent review PASS'
  Write-Output 'Provider job locking and cancellation contract PASS'
  Invoke-FixtureSql reporting024 @('-f','tests/database/assurance-fixture.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/batch06-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219020000_teacher_assurance.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261220050000_student_assurance.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/student-assurance.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261220051000_family_requests.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/family-requests.sql')
  Invoke-FixtureSql reporting024 @('-c','alter table auth.users add column if not exists banned_until timestamptz, add column if not exists deleted_at timestamptz')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261221030000_teacher_parent_role.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261221040000_teacher_parent_review.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/teacher-parent.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261221050000_parent_direct_links.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261221051000_guardian_day_summary.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261221060000_guardian_permissions.sql')
  Invoke-FixtureSql reporting024 @('-c','alter table auth.users add column if not exists created_at timestamptz, add column if not exists raw_app_meta_data jsonb')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261221100000_student_registration_clearance.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261222010000_family_verification_documents.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/student-clearance.sql')
  Write-Output 'Reviewed family intake PASS'
  Write-Output 'Teacher parent activation, family review and finance isolation PASS'
  Invoke-FixtureSql postgres @('-c','create database family_race template reporting024')
  Invoke-FixtureSql family_race @('-f','tests/database/auto-group-setup.sql')
  & node tests/database/family-concurrency.mjs $FixturePort
  if ($LASTEXITCODE) { throw 'Concurrent family link contract failed' }
  Invoke-FixtureSql reporting024 @('-f','tests/database/teacher-assurance.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219021000_additional_specializations.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/additional-specializations.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219022000_content_compensation.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/production-pay.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219023000_payout_destinations.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219024000_remedial_assessment_pair.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/remedial-pair.sql')
  Invoke-FixtureSql reporting024 @('-c','alter table public.teacher_profiles add column if not exists full_name text, add column if not exists experience_years smallint, add column if not exists portrait_path text')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/identity-fee-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219025000_teacher_public_identity.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219030000_remedial_session_fees.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/identity-remedial-pay.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/v21-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219031000_term_bookings.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261221081000_family_cart_pricing.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/parent-intake.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219032000_assessment_and_commissions.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219033000_review_and_attendance.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/v21-reviews.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219034000_booking_approval_and_exam_policy.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/v21-postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261221070000_family_report_versions.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/assessment-commissions.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/v21-grades.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/closure-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219035000_booking_refund_lifecycle.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/term-bookings.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/booking-refunds.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219040000_remedial_operational_closure.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/remedial-closure.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219041000_service_calendar.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/service-calendar.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219042000_scoped_message_review.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/message-hold.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/collection-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219043000_booking_collection.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/collection-postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/booking-collection.sql')
  if ($CaptureCatalog) {
    Invoke-FixtureSql reporting024 @('--csv','-o',"$results/rc-catalog.csv",'-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/rc-catalog.sql')
  }
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/closure-postflight.sql')
  Invoke-FixtureSql reporting024 @('-c','alter table public.course_enrollments add column if not exists learner_name text, add column if not exists reviewed_by uuid, add column if not exists reviewed_at timestamptz')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/journey-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219044000_paid_booking_review.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/paid-booking-review.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219045000_remedial_session_booking.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/remedial-session-booking.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219050000_meeting_provider_review.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/meeting-provider-review.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219052000_held_file_review.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/held-file-review.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219053000_support_escalation.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/service-levels.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219054000_teacher_departure.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/teacher-departure.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/release-preservation.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/qualification-preflight.sql')
  Invoke-FixtureSql reporting024 @('-f','supabase/migrations/20261219055000_assign_customer_service_account.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/qualification-postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/release-preservation.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/customer-service-provisioning.sql')
  Invoke-FixtureSql postgres @('-c','create database collection_race template reporting024')
  Invoke-FixtureSql collection_race @('-f','tests/database/booking-collection-setup.sql')
  & node tests/database/refund-concurrency.mjs $FixturePort collection
  if ($LASTEXITCODE) { throw 'Concurrent collection contract failed' }
  Invoke-FixtureSql postgres @('-c','create database refund_race template reporting024')
  Invoke-FixtureSql refund_race @('-f','tests/database/auto-group-setup.sql')
  & node tests/database/refund-concurrency.mjs $FixturePort
  if ($LASTEXITCODE) { throw 'Concurrent refund contract failed' }
  Invoke-FixtureSql reporting024 @('-f','tests/database/auto-group.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/identity-fee-postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/batch06-postflight.sql')
  Invoke-FixtureSql reporting024 @('-f','tests/database/session-executor.sql')
  Invoke-FixtureSql postgres @('-c','create database transfer_race template reporting024')
  Invoke-FixtureSql transfer_race @('-f','supabase/migrations/20261219051000_payout_confirmation.sql')
  Invoke-FixtureSql transfer_race @('-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/journey-postflight.sql')
  Invoke-FixtureSql transfer_race @('-f','tests/database/qa-service-inventory.sql')
  if ($ConnectedOnly) {
    Invoke-FixtureSql postgres @('-c','create database qa85_connected template transfer_race')
    Invoke-FixtureSql qa85_connected @('-f','tests/database/connected-acceptance.sql')
    Invoke-FixtureSql postgres @('-c','create database guardian_move template qa85_connected')
    Invoke-FixtureSql guardian_move @('-v','stage_race=1','-f','tests/database/stage-payments.sql')
    & node tests/database/guardian-move.mjs $FixturePort
    if ($LASTEXITCODE) { throw 'Guardian and student move serialization failed' }
    Invoke-FixtureSql postgres @('-c','create database stage_race template qa85_connected')
    Invoke-FixtureSql stage_race @('-v','stage_race=1','-f','tests/database/stage-payments.sql')
    & node tests/database/family-race.mjs $FixturePort
    if ($LASTEXITCODE) { throw 'Family payment serialization failed' }
    Invoke-FixtureSql stage_race @('-f','tests/database/guardian-exit.sql')
    if ($CaptureCatalog) {
      Invoke-FixtureSql qa85_connected @('-A','-t','-o',"$results/acceptance-local.json",'-f','scripts/acceptance-fingerprints.sql')
      Invoke-FixtureSql stage_race @('-A','-t','-o',"$results/acceptance-final.json",'-f','scripts/acceptance-fingerprints.sql')
    }
    return
  }
  if ($CaptureCatalog) {
    Invoke-FixtureSql transfer_race @('--csv','-o',"$results/qualification-catalog.csv",'-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/rc-catalog.sql')
  }
  # The fixture uses psql conditionals for the connected QA cluster.
  Invoke-FixtureSql transfer_race @('-f','tests/database/auto-group-setup.sql')
  & node tests/database/settlement-concurrency.mjs $FixturePort transfers
  if ($LASTEXITCODE) { throw 'Concurrent transfer evidence test failed' }
  Invoke-FixtureSql reporting024 @('-f','tests/database/auto-group-setup.sql')
  & node tests/database/settlement-concurrency.mjs $FixturePort cycles
  if ($LASTEXITCODE) { throw 'Concurrent settlement cycle test failed' }

  # Intake uses a different Supabase service role fixture. Do not change the shared test cluster's roles.
  $intakePort = if ($FixturePort -eq 56424) { 56425 } else { 56424 }
  $extraArguments = if ($CaptureCatalog) { @('-CaptureCatalog') } else { @() }
  & powershell.exe -NoProfile -File $PSCommandPath -IntakeOnly -FixturePort $intakePort -PgBin $PgBin @extraArguments
  if ($LASTEXITCODE) { throw 'Isolated intake contracts failed' }

  Invoke-FixtureSql postgres @('-c', 'create database admin_protection')
  Invoke-FixtureSql admin_protection @('-f', 'tests/database/admin-protection-baseline.sql')
  Invoke-FixtureSql admin_protection @('-f', 'supabase/migrations/20261206120000_admin_last_admin_protection.sql')
  Invoke-FixtureSql admin_protection @('-f', 'tests/database/last-admin-protection.sql')
  Write-Output 'last-admin protection SQL contract PASS'

  Invoke-FixtureSql postgres @('-c', 'create database account_lifecycle')
  Invoke-FixtureSql account_lifecycle @('-f', 'tests/database/account-lifecycle-baseline.sql')
  Invoke-FixtureSql account_lifecycle @('-f', 'supabase/migrations/20261206120000_admin_last_admin_protection.sql')
  Invoke-FixtureSql account_lifecycle @('-f', 'supabase/migrations/20261206130000_account_lifecycle.sql')
  Invoke-FixtureSql account_lifecycle @('-f', 'supabase/migrations/20261206140000_account_lifecycle_create_audit.sql')
  Invoke-FixtureSql account_lifecycle @('-f', 'tests/database/account-lifecycle.sql')
  Write-Output 'account lifecycle SQL contract PASS'
  & node tests/database/admin-concurrency.mjs $FixturePort baseline
  if ($LASTEXITCODE -ne 0) { throw 'Admin baseline failed' }
  $package = 'docs/audits/master-production-readiness/sql/admin-role-update'
  $migration = 'supabase/migrations/20261217010000_guard_admin_role_updates.sql'
  if ((Get-FileHash $migration).Hash -ne (Get-FileHash "$package/migration.sql").Hash) {
    throw 'Admin SQL copy has diverged'
  }
  foreach ($file in "$package/preflight.sql", $migration, "$package/postflight.sql") {
    Invoke-FixtureSql account_lifecycle @('-f', $file)
  }
  & node tests/database/admin-concurrency.mjs $FixturePort guarded
  if ($LASTEXITCODE -ne 0) { throw 'Admin update contract failed' }
  Invoke-FixtureSql postgres @('-c','create database status_checks template account_lifecycle')
  foreach ($file in 'tests/database/status-fixture.sql','supabase/migrations/20261219060000_account_status_transitions.sql','tests/database/status-contract.sql') {
    Invoke-FixtureSql status_checks @('-f', $file)
  }
  & node tests/database/status-race.mjs $FixturePort
  if ($LASTEXITCODE -ne 0) { throw 'Account transition race failed' }
  # Exercise the current client signature after the legacy nine-argument contracts.
  Invoke-FixtureSql transfer_race @('-f','supabase/migrations/20261208140000_remedial_class_delete_and_teacher.sql')
  Invoke-FixtureSql transfer_race @('-f','tests/database/remedial-overload.sql')
  if ($CaptureCatalog) {
    foreach ($database in 'transfer_race','status_checks','editions_fixture','account_lifecycle') {
      Invoke-FixtureSql $database @('-A','-t','-o',"$results/rpc-$database.jsonl",'-f','docs/teacher-dashboard-v2/08_SQL_HANDOFF/75-rpc-catalog.sql')
    }
  }

  # Round trip only the synthetic accounts in the disposable loopback cluster.
  $clock = [Diagnostics.Stopwatch]::StartNew()
  $archive = Join-Path $fixture 'synthetic-lifecycle.dump'
  & "$PgBin/pg_dump.exe" -h 127.0.0.1 -p $FixturePort -U postgres -d account_lifecycle -Fc -f $archive
  if ($LASTEXITCODE) { throw 'Synthetic dump failed' }
  $roleDump = Join-Path $fixture 'synthetic-roles.sql'
  & "$PgBin/pg_dumpall.exe" -h 127.0.0.1 -p $FixturePort -U postgres --roles-only --no-role-passwords -f $roleDump
  if ($LASTEXITCODE) { throw 'Synthetic role dump failed' }
  try {
    & "$PSScriptRoot/check-archive-coverage.ps1" -Archive $archive -RolesFile $roleDump -PgBin $PgBin -SyntheticLifecycle
    $rejected = $false
    try { & "$PSScriptRoot/check-archive-coverage.ps1" -Archive $archive -RolesFile $roleDump -PgBin $PgBin }
    catch { if ($_.Exception.Message -notmatch 'lacks TABLE DATA for auth identities') { throw }; $rejected = $true }
    if (!$rejected) { throw 'Incomplete synthetic archive was accepted for production' }
    Write-Output 'Incomplete archive rejected PASS'
  } finally { Remove-Item -LiteralPath $roleDump }
  Invoke-FixtureSql postgres @('-c','create database restored_lifecycle')
  & "$PgBin/pg_restore.exe" -h 127.0.0.1 -p $FixturePort -U postgres -d restored_lifecycle --exit-on-error --single-transaction $archive
  if ($LASTEXITCODE) { throw 'Synthetic restore failed' }
  Invoke-FixtureSql restored_lifecycle @('-f','tests/database/verify-restored-admin.sql')
  Write-Output "Synthetic dump and restore PASS in $($clock.ElapsedMilliseconds) ms"
  Remove-Item -LiteralPath $archive
  Invoke-FixtureSql postgres @('-c', 'create database service_scope')
  Invoke-FixtureSql service_scope @('-f', 'tests/database/customer-service-scope.sql')
  Write-Output 'Customer service assignment, escalation, suspension and RLS PASS'
  Invoke-FixtureSql postgres @('-c', 'create database owner_transition')
  Invoke-FixtureSql owner_transition @('-f', 'tests/database/owner-transition-baseline.sql')
  Invoke-FixtureSql owner_transition @('-f', 'supabase/migrations/20261206120000_admin_last_admin_protection.sql')
  Invoke-FixtureSql owner_transition @('-f', 'tests/database/owner-transition.sql')
  Write-Output 'owner->admin full transition SQL contract PASS'
  if ($FixturePort -eq 56421) {
    Invoke-FixtureSql postgres @('-c', 'create database messaging')
    Invoke-FixtureSql messaging @('-f', 'tests/database/messaging-baseline.sql')
    Invoke-FixtureSql messaging @('-f', 'supabase/migrations/20261128150000_messaging.sql')
    $previousMessagingUrl = $env:LIVESCHOOL_MESSAGING_TEST_DATABASE_URL
    try {
      $env:LIVESCHOOL_MESSAGING_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:56421/messaging'
      & node --test tests/database/messaging.test.mjs
      if ($LASTEXITCODE -ne 0) { throw 'Messaging contract failed' }
    } finally { $env:LIVESCHOOL_MESSAGING_TEST_DATABASE_URL = $previousMessagingUrl }
  }
} finally {
  if ($started) {
    & "$PgBin/pg_ctl.exe" -D $data -m fast -w -t 120 stop
    if ($LASTEXITCODE -eq 0) { $started = $false }
    else {
      & "$PgBin/pg_ctl.exe" -D $data status
      if ($LASTEXITCODE -eq 3 -and
          !(Get-NetTCPConnection -State Listen -LocalPort $FixturePort -ErrorAction SilentlyContinue)) {
        $started = $false
      }
    }
  }
  $env:PGPASSWORD = $previousPassword
  if (Test-Path -LiteralPath $passwordFile) { Remove-Item -LiteralPath $passwordFile }
  if (!$started -and (Test-Path -LiteralPath $data)) {
    $resolved = (Resolve-Path -LiteralPath $data).Path
    if ($resolved -eq $data -and $resolved.StartsWith($results + '\native-contracts-', [StringComparison]::OrdinalIgnoreCase)) {
      Remove-Item -LiteralPath $resolved -Recurse
    }
  }
  if (!$started -and !(Test-Path -LiteralPath $data)) { Write-IsolationManifest 'removed' }
  if ($started) { throw "Disposable PostgreSQL did not stop. Fixture data remains in $fixture." }
}
