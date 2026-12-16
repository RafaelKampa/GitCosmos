[CmdletBinding()]
param([Parameter(Mandatory)][string]$PackageDirectory)
$ErrorActionPreference='Stop'
$repoRoot=Split-Path $PSScriptRoot -Parent
$destination=Join-Path $PackageDirectory 'licenses'
New-Item -ItemType Directory -Force -Path $destination | Out-Null
$lines=[Collections.Generic.List[string]]::new()
$lines.Add('# Dependency notices')
$lines.Add('Dependency inventory used by this build, including build-time packages. See the copied license files and upstream projects for applicable terms. Git is not bundled.')
$inventory=node -e 'const lock=require(process.argv[1]);console.log(JSON.stringify(Object.entries(lock.packages).filter(([path])=>path).map(([path,info])=>({path,...info}))));' (Join-Path $repoRoot 'src/frontend/package-lock.json')
if($LASTEXITCODE -ne 0){throw 'Cannot read npm dependency inventory.'}
foreach($entry in ($inventory | ConvertFrom-Json)){
    if($entry.dev){continue}
    $name=$entry.path -replace '^.*node_modules/',''
    $identifier=($entry.path -replace '[^A-Za-z0-9.-]','_')
    $lines.Add("- npm $name $($entry.version): $($entry.license)")
    $folder=Join-Path $repoRoot ('src/frontend/'+$entry.path)
    foreach($file in @(Get-ChildItem -LiteralPath $folder -File | Where-Object {$_.Name -match '^(licen[sc]e|copying|copyright|notice)(\.|$)'})){
        Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $destination ($identifier+'-'+$file.Name))
    }
}
$assets=Get-Content -LiteralPath (Join-Path $repoRoot 'src/backend/GitCosmos.API/obj/project.assets.json') -Raw | ConvertFrom-Json
foreach($library in $assets.libraries.PSObject.Properties){
    if($library.Value.type -ne 'package'){continue}
    $folder=$null
    foreach($root in $assets.packageFolders.PSObject.Properties.Name){$candidate=Join-Path $root $library.Value.path;if(Test-Path -LiteralPath $candidate){$folder=$candidate;break}}
    if(-not $folder){throw "Dependency package not found: $($library.Name)"}
    $spec=Get-ChildItem -LiteralPath $folder -Filter '*.nuspec' -File | Select-Object -First 1
    if(-not $spec){throw "Dependency metadata not found: $($library.Name)"}
    [xml]$metadata=Get-Content -LiteralPath $spec.FullName -Raw
    $license=$metadata.package.metadata.license
    $lines.Add("- NuGet $($library.Name): $($license.InnerText) $($metadata.package.metadata.projectUrl)")
    $files=@(Get-ChildItem -LiteralPath $folder -File | Where-Object {$_.Name -match '^(licen[sc]e|copying|copyright|notice|third[-_]?party[-_]?notices)(\.|$)'})
    if($license.type -eq 'file'){
        $licensePath=[IO.Path]::GetFullPath((Join-Path $folder $license.InnerText))
        if(-not $licensePath.StartsWith([IO.Path]::GetFullPath($folder)+[IO.Path]::DirectorySeparatorChar)){throw 'Unsafe dependency license path.'}
        $files+=Get-Item -LiteralPath $licensePath
    }
    foreach($file in $files | Sort-Object FullName -Unique){Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $destination (($library.Name -replace '[^A-Za-z0-9.-]','_')+'-'+$file.Name))}
}
$runtime=Get-Content -LiteralPath (Join-Path $PackageDirectory 'GitCosmos.runtimeconfig.json') -Raw | ConvertFrom-Json
foreach($framework in $runtime.runtimeOptions.includedFrameworks){
    $id=$framework.name.ToLowerInvariant()+'.runtime.win-x64'
    $folder=$null
    foreach($root in $assets.packageFolders.PSObject.Properties.Name){$candidate=Join-Path $root ($id+'/'+$framework.version);if(Test-Path -LiteralPath $candidate){$folder=$candidate;break}}
    if(-not $folder){throw "Runtime license source not found: $id $($framework.version)"}
    $lines.Add("- Runtime $id $($framework.version): MIT and accompanying third-party notices")
    foreach($file in Get-ChildItem -LiteralPath $folder -File | Where-Object {$_.Name -match '^(LICENSE|THIRD-PARTY-NOTICES)\.'}){Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $destination ($id+'-'+$file.Name))}
}
$lines | Set-Content -LiteralPath (Join-Path $PackageDirectory 'THIRD-PARTY-NOTICES.md') -Encoding utf8
