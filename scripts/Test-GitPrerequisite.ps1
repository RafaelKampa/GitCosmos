$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
. (Join-Path $repoRoot 'installer/Detect-Git.ps1')
function Assert-Condition([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
foreach ($version in @('git version 2.38.0.windows.1','git version 2.56.1.windows.2','git version 3.0.0')) {
    Assert-Condition (Test-CompatibleGitVersion $version) "Compatible version rejected: $version"
}
foreach ($version in @('', 'other 3.0', 'git version 2.37.9', 'git version 1.99.0', 'git version 999999999999999.0')) {
    Assert-Condition (-not (Test-CompatibleGitVersion $version)) "Invalid version accepted: $version"
}
$candidates = @(Get-GitCandidatePaths -Directories @('relative','C:relative','C:\one','"C:\two"','C:\one','') -Exists { $true })
Assert-Condition (($candidates -join '|') -eq 'C:\one\git.exe|C:\two\git.exe') 'Detection must use unique absolute paths.'
Assert-Condition (@(Get-GitCandidatePaths -Directories @('C:\missing') -Exists { $false }).Count -eq 0) 'Missing files must be excluded.'
Assert-Condition (@(Get-GitCandidatePaths -Directories @(1..9 | ForEach-Object { "C:\candidate$_" }) -Exists { $true }).Count -eq 6) 'Detection must be bounded.'
$script:probed = [Collections.Generic.List[string]]::new()
$found = Find-CompatibleGit -Paths @('old','valid','unused') -Probe {
    param($candidate)
    $script:probed.Add($candidate)
    if ($candidate -eq 'valid') { 'git version 2.38.1.windows.1' } else { 'git version 2.37.0' }
}
Assert-Condition ($found -eq 'valid' -and ($script:probed -join ',') -eq 'old,valid') 'Detection must stop at the first compatible Git.'
Assert-Condition ((Find-CompatibleGit -Paths @() -Probe { throw 'Must not run' }) -eq '') 'An empty machine must report missing Git.'
Assert-Condition ((Find-CompatibleGit -Paths @('invalid') -Probe { '' }) -eq '') 'A failed version probe must not be compatible.'
$definition = Get-Content -LiteralPath (Join-Path $repoRoot 'installer/GitDownload.iss') -Raw
Assert-Condition ($definition -match '#define GitDownloadURL "https://github.com/git-for-windows/git/releases/download/v[0-9.]+\.windows\.\d+/Git-[0-9.]+-64-bit\.exe"') 'Git must use a pinned official release URL.'
Assert-Condition ($definition -match '#define GitDownloadSHA256 "[a-f0-9]{64}"') 'A SHA-256 is required.'
$installer = Get-Content -LiteralPath (Join-Path $repoRoot 'installer/GitCosmos.iss') -Raw
foreach ($contract in @("GitPage.Values[0] := False;", "GitCompatible or WizardSilent", "GitDownloadPage.Add('{#GitDownloadURL}', 'git-for-windows.exe', '{#GitDownloadSHA256}')", 'if not GitPage.Values[0] then Exit;', '/CURRENTUSER /NORESTART /SP-', 'GitCompatible := HasCompatibleGit;', 'WizardImageFile=WizardImage.bmp', 'WizardSmallImageFile=WizardSmallImage.bmp')) {
    Assert-Condition ($installer.Contains($contract)) "Missing installer contract: $contract"
}
Add-Type -AssemblyName System.Drawing
foreach ($imageName in @('WizardImage','WizardSmallImage')) {
    $image = [Drawing.Image]::FromFile((Join-Path $repoRoot "installer/$imageName.bmp"))
    try { Assert-Condition ($image.Width -gt 0 -and $image.Height -gt 0) "Invalid artwork: $imageName" }
    finally { $image.Dispose() }
}
Write-Host 'Git prerequisite detection, download contracts and installer artwork passed. No Git was downloaded or installed.'
