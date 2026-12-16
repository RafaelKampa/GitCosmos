[CmdletBinding()]
param([Parameter(Mandatory)][string]$PackageDirectory)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($PackageDirectory)
if(@(Get-ChildItem -LiteralPath $root -Recurse -Force | Where-Object {$_.Attributes -band [IO.FileAttributes]::ReparsePoint}).Count){throw 'Package contains a link.'}
$manifest=Get-Content -LiteralPath (Join-Path $root 'package-manifest.json') -Raw | ConvertFrom-Json
if ($manifest.name -ne 'GitCosmos' -or $manifest.runtime -ne 'win-x64' -or -not $manifest.selfContained -or -not $manifest.files) { throw 'Invalid package manifest.' }
$seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach($entry in $manifest.files){
    $path=[IO.Path]::GetFullPath((Join-Path $root $entry.path))
    if(-not $path.StartsWith($root+[IO.Path]::DirectorySeparatorChar) -or -not $seen.Add($path) -or -not (Test-Path -LiteralPath $path -PathType Leaf)){throw 'Invalid manifest path.'}
    $file=Get-Item -LiteralPath $path
    if($file.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Package contains a link.'}
    if($file.Length -ne $entry.length -or (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $entry.sha256){throw "Package hash mismatch: $($entry.path)"}
}
$actual=@(Get-ChildItem -LiteralPath $root -Recurse -File | Where-Object {$_.Name -ne 'package-manifest.json'})
if($actual.Count -ne $seen.Count){throw 'Package contains files absent from its manifest.'}
foreach($required in @('GitCosmos.exe','GitCosmos.ico','coreclr.dll','wwwroot/index.html','wwwroot/manifest.webmanifest','wwwroot/icons/gitcosmos-192.png','wwwroot/icons/gitcosmos-512.png','gitcosmos.distribution.json','LICENSE')){if(-not $seen.Contains([IO.Path]::GetFullPath((Join-Path $root $required)))){throw "Required package file missing: $required"}}
Write-Host 'Package hashes and required files verified.'
