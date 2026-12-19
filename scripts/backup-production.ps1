param(
  [Parameter(Mandatory)][string]$BackupRoot,
  [string]$PgBin = 'C:/Program Files/PostgreSQL/17/bin'
)
$ErrorActionPreference = 'Stop'

$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if ((Get-Location).Path -ne $repo) { throw 'Run from the canonical repository root' }
$project = 'ttldhvtrhsaiqxddcdwa'
if ((Get-Content -LiteralPath 'supabase/.temp/project-ref' -Raw).Trim() -ne $project) {
  throw 'Unexpected linked Supabase project'
}
if (!$env:PGPASSFILE -or $env:PGPASSWORD) {
  throw 'Configure an access-restricted PGPASSFILE and clear PGPASSWORD'
}
$passwordFile = (Resolve-Path -LiteralPath $env:PGPASSFILE).Path
$root = Get-Item -LiteralPath (Resolve-Path -LiteralPath $BackupRoot).Path
if (!$root.PSIsContainer -or ($root.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw 'Use an existing local backup directory'
}
foreach ($path in @($root.FullName, $passwordFile)) {
  if ($path -eq $repo -or $path.StartsWith($repo + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Keep backup artifacts and credentials outside the repository'
  }
}
$rootCertificate = 'system'
if ($env:PGSSLROOTCERT -and $env:PGSSLROOTCERT -ne 'system') {
  $certificate = Get-Item -LiteralPath (Resolve-Path -LiteralPath $env:PGSSLROOTCERT).Path
  if ($certificate.PSIsContainer) { throw 'PGSSLROOTCERT must name the Supabase root certificate file' }
  $rootCertificate = $certificate.FullName.Replace('\', '\\').Replace("'", "\'")
}
$connection = "host=aws-0-eu-west-1.pooler.supabase.com port=5432 dbname=postgres user=postgres.$project sslmode=verify-full sslrootcert='$rootCertificate' connect_timeout=10"
$identity = & "$PgBin/psql.exe" -X -w -qAt -v ON_ERROR_STOP=1 $connection -c "select current_database() || ':' || exists (select 1 from supabase_migrations.schema_migrations where version='20261128180000')"
if ($LASTEXITCODE -ne 0 -or $identity -ne 'postgres:true') { throw 'Database identity check failed' }

$started = [DateTime]::UtcNow.ToString('o')
$timestamp = [DateTime]::UtcNow.ToString("yyyyMMddTHHmmssZ")
$snapshot = New-Item -ItemType Directory -Path (Join-Path $root.FullName "liveschool-$timestamp")
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
& icacls.exe $snapshot.FullName /inheritance:r /grant:r "*${sid}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Failed to secure the backup directory' }
$database = Join-Path $snapshot.FullName 'database.dump'
$roles = Join-Path $snapshot.FullName 'roles.sql'
& "$PgBin/pg_dump.exe" -w --format=custom "--dbname=$connection" "--file=$database"
if ($LASTEXITCODE -ne 0) { throw 'Database archive failed. This directory has no completion manifest.' }
& "$PgBin/pg_dumpall.exe" -w --roles-only --no-role-passwords "--dbname=$connection" "--file=$roles"
if ($LASTEXITCODE -ne 0) { throw 'Role export failed. This directory has no completion manifest.' }
& "$PSScriptRoot/check-archive-coverage.ps1" -Archive $database -RolesFile $roles -PgBin $PgBin
$artifacts = @($database, $roles | ForEach-Object {
  $file = Get-Item -LiteralPath $_
  [ordered]@{ name = $file.Name; bytes = $file.Length; sha256 = (Get-FileHash -LiteralPath $_).Hash }
})
[ordered]@{
  project = $project
  started_utc = $started
  completed_utc = [DateTime]::UtcNow.ToString('o')
  artifacts = $artifacts
  storage_objects_included = $false
  restore_verified = $false
} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $snapshot.FullName 'manifest.json') -Encoding ascii
Write-Output 'Database archive and role export completed with catalog verification'
