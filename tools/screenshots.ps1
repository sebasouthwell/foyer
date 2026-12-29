<#
Replaces the README's pictures on GitHub with the .jpg and .png files in a folder.

  powershell -File tools\screenshots.ps1 -From C:\somewhere\pictures            (shows what it would do)
  powershell -File tools\screenshots.ps1 -From C:\somewhere\pictures -Publish

They are kept on the branch "screenshots", which is made anew each time and so has a single commit: a picture that is left out or
replaced is gone from the branch's history. Give the whole set. GitHub's copies of old pictures can take a few minutes to
go, and it may keep the old commit for a while for anyone who has its exact id. It needs git and gh, signed in.
#>
param([Parameter(Mandatory)][string]$From, [switch]$Publish)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$url = ([xml](Get-Content (Join-Path $root 'Foyer.csproj') -Raw)).SelectSingleNode('//RepositoryUrl').InnerText
$pictures = @(Get-ChildItem $From -File | Where-Object Extension -in '.jpg', '.png')
$named = @([regex]::Matches((Get-Content (Join-Path $root 'README.md') -Raw), '/screenshots/([\w-]+\.(?:jpg|png))') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
if (-not $pictures) { throw "There are no pictures in $From." }
$missing = @($named | Where-Object { $_ -notin $pictures.Name }); if ($missing) { throw "The README also shows $($missing -join ', '). Add them, or take them out of the README first." }
"$($pictures.Count) pictures for the branch screenshots of $url`: $($pictures.Name -join ', ')"
if (-not $Publish) { 'Nothing was published. Run it again with -Publish.'; return }

$ErrorActionPreference = 'Continue' # git writes ordinary messages where errors go
$git = Join-Path ([IO.Path]::GetTempPath()) ('foyer-pictures-' + [guid]::NewGuid().ToString('N'))
$login = gh api user --jq .login; $id = gh api user --jq .id; if (-not $id) { throw 'gh is not signed in.' }
try {
    git init -q -b screenshots $git
    $pictures | Copy-Item -Destination $git
    git -C $git add -A
    git -C $git -c "user.name=$login" -c "user.email=$id+$login@users.noreply.github.com" commit -q -m 'Pictures for the README'
    git -C $git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -q --force $url screenshots
    if ($LASTEXITCODE -ne 0) { throw 'Pushing did not work.' }
} finally { if (Test-Path $git) { Remove-Item $git -Recurse -Force -Confirm:$false } }
"Published: $url/tree/screenshots"
