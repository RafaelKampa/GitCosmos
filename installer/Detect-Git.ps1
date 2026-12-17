param([string]$ResultFile = '')
$ErrorActionPreference = 'Stop'

function Test-CompatibleGitVersion([string]$Output) {
    if ($Output -notmatch '^git version (\d+)\.(\d+)(?:\.\d+)?') { return $false }
    [version]$version = $null
    if (-not [version]::TryParse(($Matches[1] + '.' + $Matches[2]), [ref]$version)) { return $false }
    return $version -ge [version]'2.38'
}

function Get-GitCandidatePaths {
    param([string[]]$Directories = (@($env:PATH -split [IO.Path]::PathSeparator) + @(
        (Join-Path $env:ProgramFiles 'Git\cmd'),
        (Join-Path ${env:ProgramFiles(x86)} 'Git\cmd'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd')
    )), [scriptblock]$Exists = { param($candidate) Test-Path -LiteralPath $candidate -PathType Leaf })
    $Directories | Where-Object { $_ -and [IO.Path]::IsPathRooted($_.Trim('"')) -and $_.Trim('"') -match '^(?:[A-Za-z]:[\\/]|\\\\)' } |
        ForEach-Object { Join-Path $_.Trim('"') 'git.exe' } |
        Select-Object -Unique | Where-Object { & $Exists $_ } | Select-Object -First 6
}

function Read-GitVersion([string]$Path) {
    $process = [Diagnostics.Process]::new()
    $process.StartInfo = [Diagnostics.ProcessStartInfo]::new()
    $process.StartInfo.FileName = $Path
    $process.StartInfo.Arguments = '--version'
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.CreateNoWindow = $true
    $process.StartInfo.RedirectStandardOutput = $true
    try {
        if (-not $process.Start()) { return '' }
        $buffer = [char[]]::new(512)
        $read = $process.StandardOutput.ReadAsync($buffer, 0, $buffer.Length)
        if (-not $process.WaitForExit(5000)) {
            # Only this version-probe process is terminated, never an existing Git.
            $process.Kill()
            return ''
        }
        if ($process.ExitCode -ne 0 -or -not $read.Wait(1000)) { return '' }
        return [string]::new($buffer, 0, $read.Result)
    } catch { return '' } finally { $process.Dispose() }
}

function Find-CompatibleGit {
    param([string[]]$Paths = @(Get-GitCandidatePaths), [scriptblock]$Probe = { param($candidate) Read-GitVersion $candidate })
    foreach ($candidate in $Paths) {
        if (Test-CompatibleGitVersion (& $Probe $candidate)) { return $candidate }
    }
    return ''
}

if ($ResultFile) {
    try { $status = if (Find-CompatibleGit) { 'compatible' } else { 'missing' } }
    catch { $status = 'unknown' }
    [IO.File]::WriteAllText($ResultFile, $status, [Text.Encoding]::ASCII)
}
