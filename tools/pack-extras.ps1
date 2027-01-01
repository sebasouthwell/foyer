<#
Packs what is in extras\ into files that Foyer can download, and writes the list with their fingerprints (src\Modules\Extras.cs).
tools\release.ps1 runs it.

  powershell -File tools\pack-extras.ps1 -Out C:\somewhere\extras -Json C:\somewhere\extras.json
#>
param([Parameter(Mandatory)][string]$Out, [Parameter(Mandatory)][string]$Json)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\')
New-Item -ItemType Directory -Force $Out | Out-Null
$list = @(foreach ($d in Get-ChildItem "$root\extras" -Directory) {
    $it = Get-Content "$($d.FullName)\foyer.json" -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($it.id -ne $d.Name) { throw "The id in $($d.Name)\foyer.json is not the folder's name." }
    $try = Join-Path ([IO.Path]::GetTempPath()) ('foyer-extra-' + [guid]::NewGuid().ToString('N'))
    try {
        $said = powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\pack-module.ps1" -Out $try -Take $d.Name
        if ($LASTEXITCODE) { $said | Out-Host; throw "$($d.Name) could not be packed." }
        $zip = Join-Path $Out "$($it.id)-$($it.version).zip"; if (Test-Path $zip) { throw "$zip is there already." }
        Compress-Archive "$try\modules" $zip
    }
    finally { if (Test-Path $try) { Remove-Item $try -Recurse -Force -Confirm:$false } }
    [ordered]@{ id = $it.id; name = $it.name; version = $it.version; description = $it.description; file = Split-Path $zip -Leaf; size = (Get-Item $zip).Length; sha256 = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() }
})
[IO.File]::WriteAllText($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Json), (ConvertTo-Json $list -Depth 4) + "`n")
foreach ($x in $list) { "$($x.file), $([int]($x.size / 1KB)) KB, SHA-256 $($x.sha256)" }
