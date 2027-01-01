<#
Makes a repository folder out of modules, services, skins and extras, for others to add with Settings > Add from GitHub. It builds each
module's .dll, checks it against docs\app-standard.md and for private words, and publishes nothing.

  powershell -File tools\pack-module.ps1 -Out C:\somewhere\foyer-lists -Take service-lists
#>
param([Parameter(Mandatory)][string]$Out, [Parameter(Mandatory)][string[]]$Take)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\')
$Out = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Out).TrimEnd('\')
if (($Out + '\').StartsWith($root + '\', 'OrdinalIgnoreCase') -or ($root + '\').StartsWith($Out + '\', 'OrdinalIgnoreCase')) { throw 'Choose a folder outside the project.' }
if ((Test-Path $Out) -and (Get-ChildItem $Out -Force | Where-Object Name -ne '.git' | Select-Object -First 1)) { throw "$Out is not empty. Choose a new folder, or empty it yourself first." }
$Take = @($Take | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$try = Join-Path ([IO.Path]::GetTempPath()) ('foyer-pack-' + [guid]::NewGuid().ToString('N'))
try {
    # Foyer without these modules, for them to be built against.
    & "$PSScriptRoot\export-public.ps1" -Out "$try\foyer" -Without (@($Take | Where-Object { -not (Test-Path "$root\extras\$_") }) -join ',') -NoBuild | Out-Null
    dotnet build "$try\foyer\Foyer.csproj" -c Release -nologo -v q -o "$try\built" | Where-Object { $_ -match 'error' }
    if ($LASTEXITCODE) { throw 'Foyer itself did not build.' }
    foreach ($id in $Take) {
        $from = 'modules'; $kind = if (Test-Path "$root\modules\$id") { 'modules' } elseif (Test-Path "$root\extras\$id") { $from = 'extras'; 'modules' } elseif (Test-Path "$root\services\$id") { 'services' } elseif (Test-Path "$root\skins\$id") { 'skins' } else { throw "There is no module, service or skin called '$id'." }
        New-Item -ItemType Directory -Force "$Out\$kind" | Out-Null
        if ($kind -ne 'modules') { $from = $kind }
        Copy-Item "$root\$from\$id" "$Out\$kind\$id" -Recurse
        if ($kind -ne 'modules') { continue }
        New-Item -ItemType Directory -Force "$try\$id" | Out-Null
        @"
<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net8.0-windows</TargetFramework><UseWPF>true</UseWPF><Nullable>enable</Nullable><ImplicitUsings>enable</ImplicitUsings>
<AssemblyName>foyer-$id</AssemblyName><EnableDefaultCompileItems>false</EnableDefaultCompileItems><DebugType>none</DebugType><Deterministic>true</Deterministic><PathMap>$root=/foyer,$try=/build</PathMap></PropertyGroup>
<ItemGroup><Using Include="Foyer.Words" Static="true" /><Compile Include="$root\$from\$id\**\*.cs" /><Reference Include="$try\built\Foyer.dll" Private="false" /><FrameworkReference Include="Microsoft.AspNetCore.App" />
<PackageReference Include="Microsoft.Web.WebView2" Version="1.0.4443.33" /></ItemGroup></Project>
"@ | Set-Content "$try\$id\$id.csproj" -Encoding utf8
        dotnet build "$try\$id\$id.csproj" -c Release -nologo -v q -o "$try\$id\out" | Where-Object { $_ -match 'error' }
        if ($LASTEXITCODE) { throw "$id did not build. A module may use only what is public in Foyer." }
        Copy-Item "$try\$id\out\foyer-$id.dll" "$Out\modules\$id\"
    }
    New-Item -ItemType Directory -Force "$Out\docs" | Out-Null
    Copy-Item "$root\docs\foyer.schema.json" "$Out\docs\"
    $check = Start-Process "$try\built\Foyer.exe" -ArgumentList '--check', "`"$Out`"", "`"$try\report.txt`"" -Wait -PassThru
    if ($check.ExitCode) { Get-Content "$try\report.txt" -Encoding UTF8; throw 'It does not follow the standard: see docs\app-standard.md.' }
}
finally { if (Test-Path $try) { Remove-Item $try -Recurse -Force -Confirm:$false } }
@"
# For Foyer: $($Take -join ', ')

In Foyer, open Settings, find Add from GitHub, and paste this repository's address. Or copy the folders here into Foyer's own project and build it.
"@ | Set-Content "$Out\README.md" -Encoding utf8

. "$PSScriptRoot\private-words.ps1"
$found = @(Find-PrivateWords $root $Out)
$found
if ($found) { 'NOT READY: private words are in it, see above.'; exit 1 }
"READY: $Out holds $($Take -join ', '). Nothing has been published."
