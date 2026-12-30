<#
Makes a clean copy of Foyer that is fit to share, and checks it. It publishes nothing and changes nothing here.

  powershell -File tools\export-public.ps1 -Out C:\somewhere\foyer
  powershell -File tools\export-public.ps1 -Out C:\somewhere\foyer -Without service-lists,remfluent

Left out always: local.json, private.json, build output and hidden folders except .github. Left out by choice: the modules and services
named in -Without, or in private.json when -Without is not given: { "without": ["service-lists"], "words": ["my-domain"] }.
The copy is then searched for private words (yours, plus this PC's and account's names and whatever is in local.json) and
for files that hold someone's data, and built. It fails if anything is found or the build breaks.
#>
param([Parameter(Mandatory)][string]$Out, [string[]]$Without, [switch]$NoBuild)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\')
$Out = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Out).TrimEnd('\')
if (($Out + '\').StartsWith($root + '\', 'OrdinalIgnoreCase') -or ($root + '\').StartsWith($Out + '\', 'OrdinalIgnoreCase')) { throw 'Choose a folder outside the project.' }
if ((Test-Path $Out) -and (Get-ChildItem $Out -Force | Select-Object -First 1)) { throw "$Out is not empty. Choose a new folder, or empty it yourself first." }

$private = $null; $file = Join-Path $root 'private.json'
if (Test-Path $file) { $private = Get-Content $file -Raw -Encoding UTF8 | ConvertFrom-Json }
if (-not $PSBoundParameters.ContainsKey('Without')) { $Without = @($private.without) }
$Without = @($Without | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
foreach ($w in $Without) { if (-not (Test-Path "$root\modules\$w") -and -not (Test-Path "$root\services\$w") -and -not (Test-Path "$root\skins\$w")) { throw "There is no module, service or skin called '$w'." } }

$skip = @('bin', 'obj', 'dist', 'local.json', 'private.json')
$files = Get-ChildItem $root -Recurse -File -Force | Where-Object {
    $rel = $_.FullName.Substring($root.Length + 1); $parts = $rel -split '\\'
    -not ($skip -contains $parts[0]) -and -not ($parts[0].StartsWith('.') -and $rel -ne '.gitignore' -and $parts[0] -ne '.github') -and -not ($parts[0] -eq 'tests' -and @('bin', 'obj') -contains $parts[1]) -and
    -not ($parts.Count -gt 2 -and @('modules', 'services', 'skins') -contains $parts[0] -and $Without -contains $parts[1])
}
foreach ($f in $files) {
    $to = Join-Path $Out $f.FullName.Substring($root.Length + 1)
    New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
    Copy-Item -LiteralPath $f.FullName $to
}

. "$PSScriptRoot\private-words.ps1"
$found = @(Find-PrivateWords $root $Out)
$found

$broken = $false
if (-not $NoBuild) {
    $try = Join-Path ([IO.Path]::GetTempPath()) ('foyer-export-' + [guid]::NewGuid().ToString('N'))
    dotnet build (Join-Path $Out 'Foyer.csproj') -c Release -nologo -v q -o "$try\out" "-p:BaseIntermediateOutputPath=$try\obj\" | Where-Object { $_ -match 'error' } | Sort-Object -Unique
    $broken = $LASTEXITCODE -ne 0
    if (Test-Path $try) { Remove-Item $try -Recurse -Force -Confirm:$false }
}
"$($files.Count) files copied to $Out. Left out: $(if ($Without) { $Without -join ', ' } else { 'nothing by choice' })."
if ($found) { 'NOT READY: private words or data are still in it, see above.' }
if ($broken) { 'NOT READY: the copy does not build.' }
if ($found -or $broken) { exit 1 }
if ($NoBuild) { 'No private words found. Not built.' } else { 'READY: no private words or data found, and it builds.' }
