[CmdletBinding()]
param(
    [ValidatePattern('^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$')][string]$Version = '0.1.0',
    [string]$InnoSetupCompiler = '',
    [switch]$SkipInstaller
)
$ErrorActionPreference = 'Stop'
$repoRoot = [IO.Path]::GetFullPath((Split-Path $PSScriptRoot -Parent))
$releaseRoot = Join-Path $repoRoot 'artifacts/releases'
foreach($directory in @((Join-Path $repoRoot 'artifacts'),$releaseRoot,(Join-Path $repoRoot 'src'),(Join-Path $repoRoot 'src/backend'),(Join-Path $repoRoot 'src/backend/GitCosmos.API'))){
    if((Test-Path -LiteralPath $directory) -and ((Get-Item -LiteralPath $directory).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Build directories must not be links.'}
}
$target = Join-Path $releaseRoot $Version
if (Test-Path -LiteralPath $target) { throw "Release directory already exists: $target. Use a new version or remove that artifact explicitly." }
if (-not $SkipInstaller) {
    if (-not $InnoSetupCompiler) {
        $candidates = @((Get-Command ISCC.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
            "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 7\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe")
        $InnoSetupCompiler = $candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1
    }
    if (-not $InnoSetupCompiler -or -not (Test-Path -LiteralPath $InnoSetupCompiler -PathType Leaf)) { throw 'Install the official Inno Setup compiler or pass -InnoSetupCompiler. Use -SkipInstaller to build only the portable package.' }
}
New-Item -ItemType Directory -Force -Path $releaseRoot | Out-Null
$stage = Join-Path $releaseRoot ('.staging-' + [guid]::NewGuid().ToString('N'))
$publishLock = [IO.File]::Open((Join-Path $releaseRoot '.publish.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
try {
    if(Test-Path -LiteralPath $target){throw 'Release directory already exists.'}
    New-Item -ItemType Directory -Path $stage | Out-Null
    Push-Location (Join-Path $repoRoot 'src/frontend')
    try { npm run build; if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' } } finally { Pop-Location }
    $webRoot = [IO.Path]::GetFullPath((Join-Path $repoRoot 'src/backend/GitCosmos.API/wwwroot'))
    if (-not $webRoot.StartsWith($repoRoot + [IO.Path]::DirectorySeparatorChar) -or ((Test-Path -LiteralPath $webRoot) -and ((Get-Item -LiteralPath $webRoot).Attributes -band [IO.FileAttributes]::ReparsePoint))) { throw 'Unsafe generated web root.' }
    if (Test-Path -LiteralPath $webRoot) { Remove-Item -LiteralPath $webRoot -Recurse -Force }
    New-Item -ItemType Directory -Path $webRoot | Out-Null
    Copy-Item -Path (Join-Path $repoRoot 'src/frontend/dist/*') -Destination $webRoot -Recurse -Force
    $package = Join-Path $stage 'GitCosmos'
    dotnet publish (Join-Path $repoRoot 'src/backend/GitCosmos.API/GitCosmos.API.csproj') -c Release -r win-x64 --self-contained true -m:1 /p:DistributionBuild=true /p:UseAppHost=true /p:PublishTrimmed=false /p:PublishSingleFile=false /p:DebugType=None /p:DebugSymbols=false "/p:Version=$Version" "/p:InformationalVersion=$Version" --output $package
    if ($LASTEXITCODE -ne 0) { throw 'Self-contained publish failed.' }
    if (-not (Test-Path -LiteralPath (Join-Path $package 'GitCosmos.exe')) -or -not (Test-Path -LiteralPath (Join-Path $package 'coreclr.dll'))) { throw 'Incomplete self-contained Windows package.' }
    Copy-Item -LiteralPath (Join-Path $repoRoot 'LICENSE') -Destination $package
    Copy-Item -LiteralPath (Join-Path $repoRoot 'installer/GitCosmos.ico') -Destination $package
    Copy-Item -LiteralPath (Join-Path $repoRoot 'docs/distribution.md') -Destination (Join-Path $package 'DISTRIBUTION.md')
    & (Join-Path $PSScriptRoot 'Write-ThirdPartyNotices.ps1') -PackageDirectory $package
    @{ name='GitCosmos'; version=$Version; runtime='win-x64'; selfContained=$true } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $package 'gitcosmos.distribution.json') -Encoding utf8
    $files = @(Get-ChildItem -LiteralPath $package -Recurse -File | ForEach-Object {
        if ($_.Name -match '\.db($|-)|^\.env|^appsettings\.Development\.json$') { throw "Local data must not be packaged: $($_.Name)" }
        @{path=$_.FullName.Substring($package.Length+1).Replace('\','/');length=$_.Length;sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()}
    })
    @{name='GitCosmos';version=$Version;runtime='win-x64';selfContained=$true;files=$files} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $package 'package-manifest.json') -Encoding utf8
    & (Join-Path $PSScriptRoot 'Verify-Package.ps1') -PackageDirectory $package
    Compress-Archive -Path (Join-Path $package '*') -DestinationPath (Join-Path $stage "GitCosmos-$Version-win-x64.zip")
    if (-not $SkipInstaller) {
        & (Join-Path $PSScriptRoot 'New-InstallerArtwork.ps1')
        $numericVersion=($Version -split '-',2)[0]
        & $InnoSetupCompiler '/Q' "/DPackageDir=$package" "/DAppVersion=$Version" "/DNumericVersion=$numericVersion" "/DReleaseDir=$stage" (Join-Path $repoRoot 'installer/GitCosmos.iss')
        if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed.' }
    }
    Get-ChildItem -LiteralPath $stage -File | Where-Object { $_.Extension -in '.zip','.exe' } | ForEach-Object { $hash=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant(); "$hash  $($_.Name)" } | Set-Content -LiteralPath (Join-Path $stage 'SHA256SUMS.txt') -Encoding ascii
    Move-Item -LiteralPath $stage -Destination $target
    Write-Host "Artifacts created at $target. Nothing was installed or published."
} finally {
    try {
    $resolved = [IO.Path]::GetFullPath($stage)
    if ($resolved.StartsWith([IO.Path]::GetFullPath($releaseRoot) + [IO.Path]::DirectorySeparatorChar) -and (Test-Path -LiteralPath $resolved)) {
        if ((Get-Item -LiteralPath $resolved).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing to delete a staging junction.' }
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
    } finally { $publishLock.Dispose() }
}
