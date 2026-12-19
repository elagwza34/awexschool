param(
  [Parameter(Mandatory)][string]$Archive,
  [Parameter(Mandatory)][string]$RolesFile,
  [string]$PgBin = 'C:/Program Files/PostgreSQL/17/bin',
  [switch]$SyntheticLifecycle
)
$ErrorActionPreference = 'Stop'
# Offline inspection only. Never connect to a database or execute archive contents.
$dump = Get-Item -LiteralPath $Archive
$roles = Get-Item -LiteralPath $RolesFile
if (!$dump.Length -or !$roles.Length) { throw 'Empty archive or role file' }
$entries = & "$PgBin/pg_restore.exe" --list $dump.FullName
if ($LASTEXITCODE) { throw 'Archive listing failed' }
$tables = @('auth users','public profiles','public account_roles')
if (!$SyntheticLifecycle) {
  $tables += @('auth identities','storage buckets','storage objects','public chat_messages','public in_app_notifications')
}
foreach ($table in $tables) {
  if (!($entries -match (" TABLE DATA " + [regex]::Escape($table) + " "))) {
    throw "Archive lacks TABLE DATA for $table"
  }
}
foreach ($role in @('anon','authenticated','service_role')) {
  if (!(Select-String -LiteralPath $roles.FullName -Pattern ('^CREATE ROLE "?' + $role + '"?;') -Quiet)) {
    throw "Missing role definition for $role"
  }
}
if (Select-String -LiteralPath $roles.FullName -Pattern '\sPASSWORD\s+[''\$]' -Quiet) {
  throw 'Role file may contain password material'
}
# Read and decompress every section without restoring or retaining SQL output.
& "$PgBin/pg_restore.exe" --file=NUL $dump.FullName
if ($LASTEXITCODE) { throw 'Archive stream verification failed' }
Write-Output "Archive stream and $($tables.Count) required table entries verified. Restore and Storage bytes remain unverified."
