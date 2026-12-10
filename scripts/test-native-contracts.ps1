param(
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

function Invoke-FixtureSql([string]$Database, [string[]]$SqlArguments) {
  & "$PgBin/psql.exe" -h 127.0.0.1 -p $FixturePort -U postgres -d $Database -X -q -v ON_ERROR_STOP=1 @SqlArguments
  if ($LASTEXITCODE -ne 0) { throw "Isolated psql failed for $Database" }
}

try {
  $env:PGPASSWORD = [guid]::NewGuid().ToString('N')
  [IO.File]::WriteAllText($passwordFile, $env:PGPASSWORD)
  & "$PgBin/initdb.exe" -D $data -U postgres --auth=scram-sha-256 --pwfile=$passwordFile --no-locale --encoding=UTF8
  if ($LASTEXITCODE -ne 0) { throw 'Isolated initdb failed' }
  Remove-Item -LiteralPath $passwordFile
  & "$PgBin/pg_ctl.exe" -D $data -l (Join-Path $fixture 'postgres.log') -o "-h 127.0.0.1 -p $FixturePort" -w start
  if ($LASTEXITCODE -ne 0) { throw 'Isolated PostgreSQL startup failed' }
  $started = $true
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
  foreach ($contract in 'finance-core', 'exam-core', 'reporting-activity') {
    Invoke-FixtureSql reporting024 @('-f', "tests/database/$contract.sql")
    Write-Output "$contract SQL contract PASS"
  }
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261208120000_delete_learning_group.sql')
  Invoke-FixtureSql reporting024 @('-f', 'tests/database/delete-learning-group.sql')
  Write-Output 'learning-group deletion SQL contract PASS'
  Invoke-FixtureSql postgres @('-c', 'create database learning_group_seats')
  Invoke-FixtureSql learning_group_seats @('-f', 'tests/database/learning-group-seats.sql')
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
  Invoke-FixtureSql reporting024 @('-f', 'supabase/migrations/20261206150000_remedial_join_requests.sql')
  Write-Output 'remedial join requests migration PASS'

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

  Invoke-FixtureSql postgres @('-c', 'create database owner_transition')
  Invoke-FixtureSql owner_transition @('-f', 'tests/database/owner-transition-baseline.sql')
  Invoke-FixtureSql owner_transition @('-f', 'supabase/migrations/20261206120000_admin_last_admin_protection.sql')
  Invoke-FixtureSql owner_transition @('-f', 'tests/database/owner-transition.sql')
  Write-Output 'owner->admin full transition SQL contract PASS'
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
  if ($started) { throw "Disposable PostgreSQL did not stop. Fixture data remains in $fixture." }
}
