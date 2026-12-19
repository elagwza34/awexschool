param([string]$Archive)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path "$PSScriptRoot/..").Path
if ($repo -ne 'D:\Projects-code\liveschool' -or (Get-Location).Path -ne $repo -or (git rev-parse --show-toplevel) -ne 'D:/Projects-code/liveschool') { throw 'Wrong workspace' }
$project = 'ttldhvtrhsaiqxddcdwa'
if ((Get-Content supabase/.temp/project-ref -Raw).Trim() -ne $project) { throw 'Wrong linked project' }
Add-Type -AssemblyName System.Security
$dir = Join-Path $env:USERPROFILE 'LiveSchool-Backups'
if (!(Test-Path $dir)) { [void](New-Item -Type Directory $dir) }
if ((Get-Item $dir).Attributes -band [IO.FileAttributes]::ReparsePoint -or $dir.StartsWith($repo)) { throw 'Unsafe backup path' }
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$entropy = [Text.Encoding]::UTF8.GetBytes($project)
$timer = [Diagnostics.Stopwatch]::StartNew()
$capturing = !$Archive
if (!$Archive) {
  $folder = New-Item -ItemType Directory -Path (Join-Path $dir ('app-' + [datetime]::UtcNow.ToString('yyyyMMddTHHmmssZ')))
  $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  & icacls.exe $folder.FullName /inheritance:r /grant:r "*${sid}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' | Out-Null
  if ($LASTEXITCODE) { throw 'ACL failure' }
  $Archive = Join-Path $folder.FullName 'rows.dpapi'
  $ErrorActionPreference = 'Continue'
  $raw = & supabase.cmd db query --linked --project-ref $project -f docs/master-implementation/phase-2/snapshot.sql -o json 2>$null
  $ErrorActionPreference = 'Stop'
  if ($LASTEXITCODE) { throw 'Read-only snapshot query failed' }
  $bytes = [Text.Encoding]::UTF8.GetBytes(($raw -join [Environment]::NewLine))
  [IO.File]::WriteAllBytes($Archive,[Security.Cryptography.ProtectedData]::Protect($bytes,$entropy,$scope))
}
Write-Output $Archive
$bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($Archive),$entropy,$scope)
try { $rows = ([Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json).rows } catch { throw 'Invalid envelope' }
if (($capturing -and $rows.Count -ne 89) -or $rows.Count -notin @(85,89) -or ($rows.relation|Sort-Object -Unique).Count -ne $rows.Count) { throw 'Incomplete archive' }
$restoreTimer = [Diagnostics.Stopwatch]::StartNew()
$bin = 'C:\Program Files\PostgreSQL\17\bin'
$port = 56429
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw 'Port in use' }
$work = Join-Path (Split-Path $Archive) ('verify-' + [guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory $work)
$data = Join-Path $work 'pgdata'
$pw = Join-Path $work 'pw'
$original = $env:PGPASSWORD
$started = $false
try {
  $env:PGPASSWORD = [guid]::NewGuid().ToString('N')
  [IO.File]::WriteAllText($pw,$env:PGPASSWORD)
  & "$bin/initdb.exe" -D $data -U postgres --auth=scram-sha-256 --pwfile=$pw --no-locale --encoding=UTF8 --no-sync | Out-Null
  if ($LASTEXITCODE) { throw 'initdb failed' }
  Remove-Item -LiteralPath $pw
  & "$bin/pg_ctl.exe" -D $data -l "$work/server.log" -o "-F -h 127.0.0.1 -p $port -c log_min_error_statement=panic" -w start
  if ($LASTEXITCODE) { throw 'Local start failed' }
  $started = $true
  $sql = @('begin;', 'create temp table recovered(relation text primary key,expected int,digest text,payload jsonb);')
  foreach($row in $rows) {
    $b64 = $row.encoded -replace '\s',''
    if ($row.relation -cnotmatch '^[a-z_]+\.[a-z_]+$' -or $b64 -cnotmatch '^[A-Za-z0-9+/]+=*$' -or $row.digest -cnotmatch '^[a-f0-9]{32}$') { throw 'Malformed archive' }
    $sql += "insert into recovered values('$($row.relation)',$([int]$row.records),'$($row.digest)',convert_from(decode('$b64','base64'),'UTF8')::jsonb);"
  }
  $sql += @('create temp table restored as select relation,ordinality,value from recovered cross join lateral jsonb_array_elements(payload) with ordinality;'
  )
  $shapeRoot = Join-Path $repo 'docs/master-implementation/phase-2'
  $tables = Get-Content "$shapeRoot/table-shapes.json" -Raw | ConvertFrom-Json
  $keys = Get-Content "$shapeRoot/key-constraints.json" -Raw | ConvertFrom-Json
  if ($tables.Count -ne 85 -or $keys.Count -ne 261) { throw 'Incomplete structural evidence' }
  if ($rows.Count -eq 89) {
    $delta = Get-Content "$repo/docs/teacher-dashboard-v2/08_SQL_HANDOFF/recovery-shape-delta.json" -Raw | ConvertFrom-Json
    $tables = @($tables | Where-Object { $_.relation -notin $delta.tables.relation }) + @($delta.tables)
    $keys = @($keys) + @($delta.keys)
    if ($tables.Count -ne 89 -or $keys.Count -ne 275) { throw 'Incomplete release schema evidence' }
  }
  $sql += "set local time zone 'UTC'; create schema auth; create schema finance; create schema academic; create schema liveschool_internal; create schema storage; create schema supabase_migrations;"
  $sql += "create type storage.buckettype as enum ('STANDARD','ANALYTICS','VECTOR');"
  foreach ($table in $tables) {
    $name = $table.relation
    if ($name -cnotmatch '^[a-z_]+\.[a-z_]+$' -or $name -notin $rows.relation) { throw 'Unknown table' }
    $columns = foreach ($c in $table.columns) {
      if ($c.name -cnotmatch '^[a-z_0-9]+$' -or $c.type -notin @('uuid','integer','timestamp with time zone','jsonb','bigint','text','numeric(10,2)','numeric','boolean','numeric(5,2)','character varying(255)','smallint','date','time without time zone','text[]','storage.buckettype')) { throw 'Unknown column shape' }
      $required = if ($c.required) { ' not null' } else { '' }
      '"'+$c.name+'" '+$c.type+$required
    }
    $sql += "create table $name ($($columns -join ','));"
    $sql += "insert into $name select * from jsonb_populate_recordset(null::$name,(select payload from recovered where relation='$name'));"
    $sql += "do `$check`$ begin if exists((select to_jsonb(t) from $name t except all select value from restored where relation='$name') union all (select value from restored where relation='$name' except all select to_jsonb(t) from $name t)) then raise exception 'row mismatch'; end if; end `$check`$;"
  }
  foreach ($key in ($keys | Sort-Object { $_.contype -eq 'f' })) {
    if ($key.relation -notin $tables.relation -or $key.constraint_name -notmatch '^[a-z_0-9]+$' -or
        $key.definition -cnotmatch '^(?:FOREIGN KEY|PRIMARY KEY|UNIQUE)(?: NULLS NOT DISTINCT)? \([a-z_0-9", ]+\)(?: REFERENCES [a-z_0-9.]+\([a-z_0-9, ]+\)(?: ON (?:DELETE|UPDATE) (?:CASCADE|SET NULL|RESTRICT|NO ACTION))*)?$') { throw 'Unexpected key shape' }
    $sql += "alter table $($key.relation) add constraint `"$($key.constraint_name)`" $($key.definition);"
  }
  $sql += @(
    'select count(*),sum(expected),count(*) filter(where expected<>n or digest<>md5(coalesce(rebuilt,''[]''::jsonb)::text)) from recovered left join lateral (select count(*) n,jsonb_agg(value order by ordinality) rebuilt from restored where restored.relation=recovered.relation) x on true;', 'rollback;')
  $ErrorActionPreference = 'Continue'
  $check = $sql | & "$bin/psql.exe" -X -qAt -v ON_ERROR_STOP=1 -w -h 127.0.0.1 -U postgres -d postgres -p $port 2>$null
  $ErrorActionPreference = 'Stop'
  if ($LASTEXITCODE -or $check -notmatch ('^'+$rows.Count+'\|\d+\|0$')) { throw 'Payload verification failed' }
  $result = [ordered]@{project=$project; captured=$rows[0].captured; sha256=(Get-FileHash $Archive).Hash; tables=$rows.Count; records=[int]$check.Split('|')[1]; mismatches=0; mode='isolated typed row reconstruction'; keys_verified=$keys.Count; schema_restored=$false;storage_bytes=$false;restore_ms=$restoreTimer.ElapsedMilliseconds;total_ms=$timer.ElapsedMilliseconds}
  $result | ConvertTo-Json | Set-Content -Encoding ascii -LiteralPath (Join-Path (Split-Path $Archive) 'manifest.json')
  $result | ConvertTo-Json
} finally {
  if ($started) { & "$bin/pg_ctl.exe" -D $data -m fast -w stop | Out-Null; if (!$LASTEXITCODE) { $started=$false } }
  $env:PGPASSWORD = $original
  if (!$started -and (Resolve-Path $work).Path -eq $work -and $work.StartsWith($dir+'\') -and (Split-Path $work -Leaf) -match '^verify-[a-f0-9]{32}$') { Remove-Item -LiteralPath $work -Recurse -Force }
}
