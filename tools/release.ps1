<#
Makes a release of the version in Foyer.csproj: a clean public copy (export-public.ps1), built with .NET inside it, and an
installer. It is all kept in -Out, and nothing leaves this PC unless -Publish is given.

  powershell -File tools\release.ps1 -Out C:\somewhere\release
  powershell -File tools\release.ps1 -Out C:\somewhere\release -Publish

-Credits adds lines to the end of the commit's message.
-Publish puts the copy in the GitHub repository as one commit, tags it v<version>, and makes a release with the installer and
that version's part of CHANGELOG.md. Foyer finds new versions there. It needs git and gh, signed in.
To make a release: change <Version> in Foyer.csproj, write what is new in CHANGELOG.md, run this, try the installer, publish.
#>
param([Parameter(Mandatory)][string]$Out, [switch]$Publish, [string]$AppId, [string]$Credits)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\')
$Out = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Out).TrimEnd('\')
$project = [xml](Get-Content "$root\Foyer.csproj" -Raw -Encoding UTF8)
$version = "$($project.Project.PropertyGroup.Version)".Trim(); $url = "$($project.Project.PropertyGroup.RepositoryUrl)".Trim()
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Foyer.csproj needs a <Version> such as 1.2.0.' }
if ($url -notmatch '^https://github\.com/[\w.-]+/[\w.-]+$') { throw 'Foyer.csproj needs a <RepositoryUrl> on GitHub.' }
$repo = $url.Substring(19)
$m = [regex]::Match((Get-Content "$root\CHANGELOG.md" -Raw -Encoding UTF8), "(?ms)^## $([regex]::Escape($version))\b[^\n]*\n(.*?)(?=^## |\z)")
if (-not $m.Success -or -not $m.Groups[1].Value.Trim()) { throw "CHANGELOG.md does not say what is new in $version." }
function Run([string]$what, [scriptblock]$do) { & $do; if ($LASTEXITCODE -ne 0) { throw "$what failed." } }

$setup = "$Out\Foyer-Setup-$version.exe"
if (-not ($Publish -and (Test-Path $setup) -and (Test-Path "$Out\foyer"))) {
    if ((Test-Path $Out) -and (Get-ChildItem $Out -Force | Select-Object -First 1)) { throw "$Out is not empty. Choose a new folder, or empty it yourself first." }
    New-Item -ItemType Directory -Force $Out | Out-Null
    Run 'Making the public copy' { powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\export-public.ps1" -Out "$Out\foyer" -NoBuild }
    $work = "$Out\work"; New-Item -ItemType Directory -Force $work | Out-Null
    # The optional extras, built from the public copy. extras.json with their fingerprints goes into Foyer, and the files go beside the installer.
    Run 'Packing the extras' { powershell -NoProfile -ExecutionPolicy Bypass -File "$Out\foyer\tools\pack-extras.ps1" -Out "$Out\extras" -Json "$Out\foyer\extras.json" }
    . "$PSScriptRoot\private-words.ps1"
    Expand-Archive "$Out\extras\*.zip" "$work\extras"; $found = @(Find-PrivateWords $root "$work\extras" @('*.dll', '*.js', '*.json')); if ($found) { $found; throw 'Private words are in the extras, see above.' }
    # The public copy has to pass, not only this one. Its build output goes elsewhere, so that none of it is published.
    Run 'Testing' { dotnet test "$Out\foyer\tests" -nologo -v q --artifacts-path "$work\tests" }
    # With .NET inside, so that there is nothing else to install.
    Run 'Building' { dotnet publish "$Out\foyer\Foyer.csproj" -c Release -r win-x64 --self-contained true -nologo -v q -o "$work\Foyer" "-p:BaseIntermediateOutputPath=$work\obj\" "-p:DebugType=none" }
    Copy-Item "$root\foyer.ico" "$work\foyer.ico"
    # The licences of what is inside, which have to go with it.
    $to = "$work\Foyer\licences"; New-Item -ItemType Directory -Force $to | Out-Null
    Copy-Item "$root\LICENSE" "$to\Foyer.txt"; Copy-Item "$root\docs\licences\*" $to
    $packages = ((dotnet nuget locals global-packages -l) -replace '^.*?:\s*', '').Trim().TrimEnd('\')
    $web = ([xml](Get-Content "$root\Foyer.csproj" -Raw)).SelectSingleNode("//PackageReference[@Include='Microsoft.Web.WebView2']").Version
    foreach ($n in 'LICENSE', 'NOTICE') { Copy-Item "$packages\microsoft.web.webview2\$web\$n.txt" "$to\WebView2-$n.txt" }
    foreach ($f in (Get-Content "$work\Foyer\Foyer.runtimeconfig.json" -Raw | ConvertFrom-Json).runtimeOptions.includedFrameworks) {
        $files = @(Get-ChildItem "$packages\$($f.name.ToLower()).runtime.win-x64\$($f.version)" -File | Where-Object Name -match '^(LICENSE|THIRD-PARTY-NOTICES)')
        if (-not $files) { throw "No licence found for $($f.name)." }
        foreach ($x in $files) { Copy-Item $x.FullName "$to\$($f.name)-$($x.BaseName).txt" }
    }
    . "$PSScriptRoot\private-words.ps1"
    $found = @(Find-PrivateWords $root "$work\Foyer" @('Foyer.dll', '*.js', '*.json', '*.html', '*.css')); if ($found) { $found; throw 'Private words are in the built files, see above.' }

    # Inno Setup, as packed on NuGet: this exact version, checked, and signed by its maker. It is not installed.
    $zip = "$work\inno.zip"; [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
    (New-Object Net.WebClient).DownloadFile('https://api.nuget.org/v3-flatcontainer/tools.innosetup/6.7.3/tools.innosetup.6.7.3.nupkg', $zip)
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne 'F780898E402FF80612CC8D9FCB8C6E02932BD1CB4C900FFDAA31F9341CFB49F4') { throw 'Inno Setup is not the file it should be.' }
    Expand-Archive $zip "$work\inno"; $iscc = "$work\inno\tools\ISCC.exe"
    if ((Get-AuthenticodeSignature $iscc).Status -ne 'Valid') { throw 'Inno Setup is not signed as it should be.' }
    $more = @(); if ($AppId) { $more = "/DAppId=$AppId" } # another identity, for trying it beside a real one
    Run 'Making the installer' { & $iscc /Qp "/DVersion=$version" "/DUrl=$url" "/DFrom=$work\Foyer" "/DTo=$Out" $more "$PSScriptRoot\installer.iss" }
    Remove-Item $work -Recurse -Force -Confirm:$false
    [IO.File]::WriteAllText("$Out\notes.md", $m.Groups[1].Value.Trim() + "`n")
}
"Foyer $version`: $setup ($([int]((Get-Item $setup).Length / 1MB)) MB), SHA-256 $((Get-FileHash $setup -Algorithm SHA256).Hash.ToLower())"
if (-not $Publish) { 'Nothing was published. Try the installer, then run this again with -Publish and the same -Out.'; return }

$ErrorActionPreference = 'Continue' # git writes ordinary messages where errors go
$git = "$Out\git"; if (Test-Path $git) { throw "$git is in the way. Remove it first." }
Run 'Fetching the repository' { git clone -q --depth 1 $url $git }
if (git -C $git ls-remote --tags origin "v$version") { throw "Version $version is out already. Raise <Version> in Foyer.csproj." }
Get-ChildItem $git -Force | Where-Object Name -ne '.git' | Remove-Item -Recurse -Force -Confirm:$false
Get-ChildItem "$Out\foyer" -Force | Where-Object { $_.Name -notin 'bin', 'obj' } | Copy-Item -Destination $git -Recurse
$login = gh api user --jq .login; $id = gh api user --jq .id; if (-not $id) { throw 'gh is not signed in.' }
Run 'Adding the files' { git -C $git add -A }
# The address GitHub gives everyone for this, so that no real one is published.
git -C $git -c "user.name=$login" -c "user.email=$id+$login@users.noreply.github.com" commit -q -m ("Foyer $version`n`n$Credits".Trim())
# With gh's sign-in, and not whatever git may have kept.
Run 'Pushing' { git -C $git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -q origin HEAD }
Run 'Making the release' { gh release create "v$version" $setup @(Get-ChildItem "$Out\extras\*.zip" | ForEach-Object FullName) --repo $repo --target (git -C $git rev-parse HEAD) --title "Foyer $version" --notes-file "$Out\notes.md" }
"Published: $url/releases/tag/v$version"
