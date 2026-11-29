$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if ((Get-Location).Path -ne $repo) { throw 'Run from the canonical repository root' }
if ((Get-Content -LiteralPath 'supabase/.temp/project-ref' -Raw).Trim() -ne 'ttldhvtrhsaiqxddcdwa') {
  throw 'Unexpected linked Supabase project'
}
$query = @"
with expected(jobname, max_age) as (
 values ('liveschool-exam-finalization',interval '3 minutes'),
        ('liveschool-exam-reminders',interval '15 minutes'),
        ('liveschool-finance-notices',interval '45 minutes'),
        ('liveschool-session-reminders',interval '15 minutes')
), status as (
 select e.jobname, e.max_age, j.active,
        max(r.end_time) filter(where r.status='succeeded') as last_success,
        count(*) filter(where r.status='failed' and r.start_time>now()-interval '24 hours') as failures_24h
 from expected e left join cron.job j using (jobname)
 left join cron.job_run_details r on r.jobid=j.jobid and r.start_time>now()-interval '24 hours'
 group by e.jobname,e.max_age,j.active
)
select jobname,coalesce(active,false) as active,last_success,failures_24h,
 coalesce(active and last_success>=now()-max_age and failures_24h=0,false) as healthy
from status order by jobname
"@
$payload = supabase db query --linked $query | Out-String
if ($LASTEXITCODE -ne 0) { throw 'Production job status read failed' }
$rows = @(($payload | ConvertFrom-Json).rows)
$rows | ConvertTo-Json -Depth 3
if ($rows.Count -ne 4 -or @($rows | Where-Object { !$_.healthy }).Count) { exit 1 }
