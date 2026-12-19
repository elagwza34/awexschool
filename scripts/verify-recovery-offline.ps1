param([Parameter(Mandatory)][ValidatePattern('^app-\d{8}T\d{6}Z$')][string]$Snapshot)
$ErrorActionPreference = 'Stop'
$project = 'ttldhvtrhsaiqxddcdwa'
if ((Get-Location).Path -ne 'D:\Projects-code\liveschool' -or (git rev-parse --show-toplevel) -ne 'D:/Projects-code/liveschool' -or
    (Get-Content supabase/.temp/project-ref -Raw).Trim() -ne $project) { throw 'Unexpected workspace or project' }
Add-Type -AssemblyName System.Security
Add-Type -AssemblyName System.Net.Http
$root = Join-Path $env:USERPROFILE 'LiveSchool-Backups'
$dir = Join-Path $root $Snapshot
$archive = Join-Path $dir 'rows.dpapi'
foreach ($path in $root,$dir,$archive) {
  if ((Get-Item -LiteralPath $path).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unsafe backup path' }
}
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
foreach ($entry in (Get-Acl -LiteralPath $dir).Access) {
  if ($entry.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin @($sid,'S-1-5-18')) { throw 'Unexpected backup ACL' }
}
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$entropy = [Text.Encoding]::UTF8.GetBytes($project)
$manifest = Get-Content (Join-Path $dir 'manifest.json') -Raw | ConvertFrom-Json
if ($manifest.project -ne $project -or $manifest.sha256 -ne (Get-FileHash $archive).Hash -or $manifest.mismatches -ne 0) { throw 'Unverified row snapshot' }
try {
  $raw = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($archive),$entropy,$scope)
  $objects = (([Text.Encoding]::UTF8.GetString($raw) | ConvertFrom-Json).rows | Where-Object relation -eq 'storage.objects')
  $list = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($objects.encoded)) | ConvertFrom-Json
  if (!$list.Count -or $list.Count -ne $objects.records) { throw 'count' }
} catch { throw ('Invalid encrypted Storage inventory at line ' + $_.InvocationInfo.ScriptLineNumber) }

$bundles = @(Get-ChildItem -LiteralPath $dir -Directory -Filter 'storage-*')
if ($bundles.Count -ne 1) { throw 'Expected one Storage backup' }
$base = $bundles[0].FullName
function Read-RecoveryBytes([string]$file,[byte[]]$tag) {
  $path = Join-Path $base $file
  foreach ($p in $base,$path) {
    if ((Get-Item -LiteralPath $p).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unsafe recovery path' }
  }
  return ,([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($path),$tag,$scope))
}
$index = [Text.Encoding]::UTF8.GetString((Read-RecoveryBytes 'index.dpapi' $entropy)) | ConvertFrom-Json
if ($index.Count -ne $list.Count) { throw 'Index count mismatch' }
$hash = [Security.Cryptography.SHA256]::Create()
try {
  foreach ($entry in $index) {
    if ($entry.file -notmatch '^[0-9]{6}\.dpapi$' -or $entry.object -notin $list.id) { throw 'Invalid index' }
    $bytes = Read-RecoveryBytes $entry.file ([Text.Encoding]::UTF8.GetBytes($project+'|'+$entry.object))
    if ($bytes.Length -ne $entry.size -or [BitConverter]::ToString($hash.ComputeHash($bytes)).Replace('-','') -ne $entry.sha256) { throw 'Object mismatch' }
  }
  if (@($index.object | Sort-Object -Unique).Count -ne $list.Count) { throw 'Duplicate index entry' }
  Write-Output ("Verified encrypted snapshot and {0} Storage objects offline" -f $index.Count)
} finally { $hash.Dispose() }
