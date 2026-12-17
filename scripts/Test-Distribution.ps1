$ErrorActionPreference='Stop'
$repoRoot=Split-Path $PSScriptRoot -Parent
$testRoot=Join-Path $repoRoot ('artifacts/distribution-check-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $testRoot | Out-Null
function Expect-Rejection([scriptblock]$Action){$failed=$false;try{& $Action}catch{$failed=$true};if(-not $failed){throw 'Expected invalid package to be rejected.'}}
try{
    $package=Join-Path $testRoot 'package';New-Item -ItemType Directory -Path (Join-Path $package 'wwwroot/icons') -Force | Out-Null
    foreach($name in @('GitCosmos.exe','GitCosmos.ico','coreclr.dll','wwwroot/index.html','wwwroot/manifest.webmanifest','wwwroot/icons/gitcosmos-192.png','wwwroot/icons/gitcosmos-512.png','gitcosmos.distribution.json','LICENSE')){Set-Content -LiteralPath (Join-Path $package $name) -Value 'fixture'}
    $files=@(Get-ChildItem -LiteralPath $package -Recurse -File|ForEach-Object{@{path=$_.FullName.Substring($package.Length+1);length=$_.Length;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash}})
    $manifest=@{name='GitCosmos';runtime='win-x64';selfContained=$true;files=$files}
    $manifestPath=Join-Path $package 'package-manifest.json'
    $manifest|ConvertTo-Json -Depth 5|Set-Content -LiteralPath $manifestPath
    & (Join-Path $PSScriptRoot 'Verify-Package.ps1') -PackageDirectory $package
    Add-Content -LiteralPath (Join-Path $package 'GitCosmos.exe') -Value 'tampered'
    Expect-Rejection {& (Join-Path $PSScriptRoot 'Verify-Package.ps1') -PackageDirectory $package}
    $manifest.files=@(@{path='../outside';length=0;sha256='0'})
    $manifest|ConvertTo-Json -Depth 5|Set-Content -LiteralPath $manifestPath
    Expect-Rejection {& (Join-Path $PSScriptRoot 'Verify-Package.ps1') -PackageDirectory $package}
    foreach($script in @('Publish.ps1','Verify-Package.ps1','Write-ThirdPartyNotices.ps1','New-AppIcons.ps1','New-InstallerArtwork.ps1','Test-GitPrerequisite.ps1','../installer/Detect-Git.ps1')){
        $tokens=$null;$errors=$null
        [Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $script),[ref]$tokens,[ref]$errors)|Out-Null
        if($errors.Count){throw "PowerShell syntax error: $script"}
    }
    & (Join-Path $PSScriptRoot 'Test-GitPrerequisite.ps1')
    $installer=Get-Content -LiteralPath (Join-Path $repoRoot 'installer/GitCosmos.iss') -Raw
    $run=[regex]::Match($installer,'(?ms)^\[Run\]\s*\r?\n(?<entries>.*?)(?=^\[|\z)').Groups['entries'].Value
    $launch=@($run -split '\r?\n' | Where-Object {$_ -match 'Description:\s*"\{cm:LaunchGitCosmos\}"'})
    if($launch.Count -ne 1){throw 'Expected one optional post-install GitCosmos launch action.'}
    foreach($required in @('Filename: "{app}\GitCosmos.exe"','Parameters: "--desktop"','WorkingDir: "{app}"','postinstall','skipifsilent','runasoriginaluser')){
        if(-not $launch[0].Contains($required)){throw "Post-install action must start the application: $required"}
    }
    foreach($label in @('english.LaunchGitCosmos=Run GitCosmos','brazilianportuguese.LaunchGitCosmos=Executar GitCosmos','spanish.LaunchGitCosmos=Ejecutar GitCosmos')){
        if(-not $installer.Contains($label)){throw "Post-install launch label missing: $label"}
    }
    Write-Host 'Distribution integrity rejection cases, script syntax and installer launch contract passed.'
}finally{
    $resolved=[IO.Path]::GetFullPath($testRoot)
    $artifacts=[IO.Path]::GetFullPath((Join-Path $repoRoot 'artifacts'))+[IO.Path]::DirectorySeparatorChar
    if(-not $resolved.StartsWith($artifacts)){throw 'Unsafe test cleanup path.'}
    if((Get-Item -LiteralPath $resolved).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Unsafe test cleanup link.'}
    Remove-Item -LiteralPath $resolved -Recurse -Force
}
