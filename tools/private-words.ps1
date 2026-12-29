# Used by export-public.ps1 and pack-module.ps1: finds private words, and files that Foyer keeps people's data in.
# private.json's "allow" lists whole phrases that may be shared although a private word is in them, such as the repository's address.
function Find-PrivateWords([string]$root, [string]$Out, [string[]]$Only) {
    $private = $null
    if (Test-Path "$root\private.json") { $private = Get-Content "$root\private.json" -Raw -Encoding UTF8 | ConvertFrom-Json }
    $words = @($env:USERNAME, $env:COMPUTERNAME, $env:USERPROFILE) + @($private.words)
    # Values in local.json count whole, and web addresses by their host name too.
    if (Test-Path "$root\local.json") {
        foreach ($p in (Get-Content "$root\local.json" -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties) {
            if ($p.Value -isnot [string] -or $p.Value.Length -lt 4) { continue }
            $words += $p.Value; $u = $p.Value -as [uri]; if ($u -and $u.IsAbsoluteUri -and $u.Host) { $words += $u.Host }
        }
    }
    $words = @($words | Where-Object { $_ -and $_.Length -ge 4 } | Sort-Object -Unique)
    $allow = @($private.allow | Where-Object { $_ })
    $data = 'library.json', 'lists.json', 'catalogue.json', 'series.json', 'foyer.log', 'local.json', 'private.json', 'Cookies', 'Login Data'
    foreach ($f in Get-ChildItem $Out -Recurse -File -Force) {
        $rel = $f.FullName.Substring($Out.Length + 1)
        if ($rel.StartsWith('.git\')) { continue }
        if ($Only -and -not ($Only | Where-Object { $f.Name -like $_ })) { continue }
        if ($data -contains $f.Name -or $f.Name -like 'library.json*' -or $f.Extension -eq '.token') { "DATA     $rel" }
        foreach ($w in $words) { if ($rel.IndexOf($w, [StringComparison]::OrdinalIgnoreCase) -ge 0) { "PRIVATE  file name: $rel" } }
        if (@('.png', '.ico', '.woff2') -contains $f.Extension) { continue }
        if ($f.Extension -eq '.dll') {
            # Text in a program is kept in either of two ways.
            $b = [IO.File]::ReadAllBytes($f.FullName); $text = [Text.Encoding]::UTF8.GetString($b) + [Text.Encoding]::Unicode.GetString($b) + [Text.Encoding]::Unicode.GetString($b, 1, $b.Length - 1)
            foreach ($a in $allow) { $text = $text.Replace($a, '') }
            foreach ($w in $words) { if ($text.IndexOf($w, [StringComparison]::OrdinalIgnoreCase) -ge 0) { "PRIVATE  $rel  $w" } }
        }
        else {
            Select-String -LiteralPath $f.FullName -SimpleMatch -Pattern $words | ForEach-Object {
                $line = $_.Line; foreach ($a in $allow) { $line = $line.Replace($a, '') }
                foreach ($w in $words) { if ($line.IndexOf($w, [StringComparison]::OrdinalIgnoreCase) -ge 0) { "PRIVATE  ${rel}:$($_.LineNumber)  $w" } }
            }
        }
    }
}
