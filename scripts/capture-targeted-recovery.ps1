param([ValidateSet('81-recovery','82-security-recovery','82-additive-recovery','85-group-recovery')][string]$ScopeName='81-recovery')
$ErrorActionPreference='Stop'
$ref='ttldhvtrhsaiqxddcdwa'
if ((Get-Content supabase/.temp/project-ref) -ne $ref) { throw 'Project mismatch' }
Add-Type -AssemblyName System.Security
$root=Join-Path $env:USERPROFILE 'LiveSchool-Backups'
if (!(Test-Path $root)) { throw 'Protected backup directory missing' }
$raw=(& supabase db query --linked --project-ref $ref --file "docs/teacher-dashboard-v2/08_SQL_HANDOFF/$ScopeName.sql" -o json | Out-String)
if($LASTEXITCODE){throw 'Capture failed'}
$row=($raw | ConvertFrom-Json).rows[0]
if(!$row.routines -or !$row.policies -or !$row.dependencies){throw 'Incomplete metadata'}
$file=Join-Path $root ('targeted-'+[guid]::NewGuid().ToString('N')+'.dpapi')
$bytes=[Text.Encoding]::UTF8.GetBytes($raw)
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
[IO.File]::WriteAllBytes($file,[Security.Cryptography.ProtectedData]::Protect($bytes,$null,$scope))
$check=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,$scope)
if([Text.Encoding]::UTF8.GetString($check) -cne $raw){throw 'Recovery readback failed'}
[IO.Path]::GetFileName($file)
(Get-FileHash $file).Hash
$row | Select-Object actor,attempts,links,postings,session_digest,request_digest,attendance_digest,audit_count,exam_hash,version_hash,marks_hash,homework_hash
