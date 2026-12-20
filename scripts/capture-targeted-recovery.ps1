param([ValidateSet('81-recovery','82-security-recovery','82-additive-recovery','85-group-recovery','recovery-metadata')][string]$ScopeName='81-recovery')
$ErrorActionPreference='Stop'
$ref='ttldhvtrhsaiqxddcdwa'
if ((Get-Content supabase/.temp/project-ref) -ne $ref) { throw 'Project mismatch' }
Add-Type -AssemblyName System.Security
$root=Join-Path $env:USERPROFILE 'LiveSchool-Backups'
if (!(Test-Path $root)) { throw 'Protected backup directory missing' }
$sql = if ($ScopeName -eq 'recovery-metadata') { 'scripts/recovery-metadata.sql' } else { "docs/teacher-dashboard-v2/08_SQL_HANDOFF/$ScopeName.sql" }
$raw=(& supabase db query --linked --project-ref $ref --file $sql -o json | Out-String)
if($LASTEXITCODE){throw 'Capture failed'}
try { $row=($raw | ConvertFrom-Json).rows[0] } catch { throw 'Invalid metadata envelope' }
if(!$row.routines -or !$row.policies -or !$row.dependencies){throw 'Incomplete metadata'}
$file=Join-Path $root ('targeted-'+[guid]::NewGuid().ToString('N')+'.dpapi')
$bytes=[Text.Encoding]::UTF8.GetBytes($raw)
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
[IO.File]::WriteAllBytes($file,[Security.Cryptography.ProtectedData]::Protect($bytes,$null,$scope))
$check=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,$scope)
if([Text.Encoding]::UTF8.GetString($check) -cne $raw){throw 'Recovery readback failed'}
[IO.Path]::GetFileName($file)
(Get-FileHash $file).Hash
if ($ScopeName -eq 'recovery-metadata') {
  foreach ($section in 'tables','columns','routines','policies','constraints','indexes','triggers','dependencies','ledger','extensions') {
    if (!$row.$section.Count) { throw "Missing section $section" }
    Write-Output "$section $($row.$section.Count)"
  }
} else {
  $row | Select-Object actor,attempts,links,postings,session_digest,request_digest,attendance_digest,audit_count,exam_hash,version_hash,marks_hash,homework_hash
}
