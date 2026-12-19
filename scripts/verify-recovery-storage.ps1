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
$config = @{}
foreach ($line in Get-Content '.env.local') {
  if ($line -match '^(NEXT_PUBLIC_SUPABASE_URL|SUPABASE_SECRET_KEY)=(.*)$') { $config[$Matches[1]]=$Matches[2].Trim().Trim('"').Trim("'") }
}
$origin = "https://$project.supabase.co"
if ($config.NEXT_PUBLIC_SUPABASE_URL.TrimEnd('/') -ne $origin -or !$config.SUPABASE_SECRET_KEY) { throw 'Environment mismatch' }
$handler = New-Object Net.Http.HttpClientHandler
$handler.AllowAutoRedirect = $false
$client = New-Object Net.Http.HttpClient($handler)
$client.DefaultRequestHeaders.Add('apikey',$config.SUPABASE_SECRET_KEY)
$client.MaxResponseContentBufferSize = 67108864
$target = New-Item -ItemType Directory -Path (Join-Path $dir ('storage-'+[guid]::NewGuid().ToString('N')))
$hash = [Security.Cryptography.SHA256]::Create()
$clock = [Diagnostics.Stopwatch]::StartNew()
$index = @()
try {
  foreach ($item in $list) {
    $parts = @($item.bucket_id) + @($item.name.Split('/'))
    if ($parts -contains '..' -or $parts -contains '.' -or $parts -contains '' -or !$item.metadata.eTag) { throw 'Invalid object metadata' }
    $url = "$origin/storage/v1/object/authenticated/" + (($parts | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/')
    try { $response = $client.GetAsync($url).GetAwaiter().GetResult() } catch { throw 'Storage request failed' }
    try {
      $code = [int]$response.StatusCode
      if ($code -ne 200) { throw "Storage status $code" }
      $bytes = $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
      if ($bytes.Length -ne [long]$item.metadata.size -or $response.Headers.ETag.Tag.Trim('"') -cne $item.metadata.eTag.Trim('"')) { throw 'Snapshot consistency check failed' }
      $name = $index.Count.ToString('D6')+'.dpapi'
      $file = Join-Path $target.FullName $name
      $tag = [Text.Encoding]::UTF8.GetBytes($project+'|'+$item.id)
      $digest = [BitConverter]::ToString($hash.ComputeHash($bytes)).Replace('-','')
      [IO.File]::WriteAllBytes($file,[Security.Cryptography.ProtectedData]::Protect($bytes,$tag,$scope))
      $restored = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$tag,$scope)
      if ([BitConverter]::ToString($hash.ComputeHash($restored)).Replace('-','') -ne $digest) { throw 'Byte verification failed' }
      $index += @{file=$name;object=$item.id;sha256=$digest;size=$bytes.Length}
    } finally { $response.Dispose() }
  }
  $map = Join-Path $target.FullName 'index.dpapi'
  $buf = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $index -Compress))
  [IO.File]::WriteAllBytes($map,[Security.Cryptography.ProtectedData]::Protect($buf,$entropy,$scope))
  [ordered]@{objects=$index.Count;bytes=($index | ForEach-Object {$_.size} | Measure-Object -Sum).Sum;ms=$clock.ElapsedMilliseconds;index_hash=(Get-FileHash $map).Hash} | ConvertTo-Json
} finally { $client.Dispose(); $hash.Dispose() }
