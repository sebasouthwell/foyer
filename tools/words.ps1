<#
Brings languages\ up to date after texts in Foyer changed, or a language was added: collects every text from the source into
en.json, adds what another language still misses to its file with "", and drops what is no longer used. It then says what is
still to be written. To add a language, make languages\<code>.json with { "language": "Its own name", "words": {} } and run this.

  powershell -File tools\words.ps1
#>
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$env:FOYER_WORDS = 'write'
try { dotnet test "$root\tests" -nologo -v q --filter 'FullyQualifiedName~English_holds|FullyQualifiedName~Languages_fit' | Where-Object { $_ -match 'error|Failed|Assert|: ' } }
finally { Remove-Item Env:FOYER_WORDS }
Get-ChildItem $root -Recurse -Filter *.json | Where-Object { $_.Directory.Name -eq 'languages' -and $_.FullName -notmatch '\\(bin|obj|dist)\\' } | ForEach-Object {
    $lines = Get-Content $_.FullName -Encoding UTF8 | Where-Object { $_ -match '^    "' } # one text on each line
    [pscustomobject]@{ File = $_.FullName.Substring($root.Length + 1); Texts = @($lines).Count; Missing = @($lines | Where-Object { $_ -match '": "",?$' }).Count }
} | Format-Table -AutoSize
