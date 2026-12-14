$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$buildRoot = Join-Path $repoRoot 'artifacts/test-build/backend'
$reportRoot = Join-Path $repoRoot ('artifacts/coverage/backend/' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $buildRoot, $reportRoot | Out-Null
$testLock = $null
Push-Location $repoRoot
try {
    try { $testLock = [IO.File]::Open((Join-Path $buildRoot '.test.lock'), [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
    catch [IO.IOException] { throw 'Another Test.ps1 execution is using the isolated test output. Wait for it to finish before starting another run.' }
    # Coverlet rewrites assemblies in place. Keep test binaries and obj files away from normal builds and the running API.
    dotnet restore tests/GitCosmos.Application.Tests/GitCosmos.Application.Tests.csproj --artifacts-path $buildRoot --disable-parallel /p:UseAppHost=false
    if ($LASTEXITCODE -ne 0) { throw 'Backend test dependency restoration failed.' }
    # Recreate pristine assemblies even when a previous collection was interrupted.
    dotnet build tests/GitCosmos.Application.Tests/GitCosmos.Application.Tests.csproj --artifacts-path $buildRoot --no-restore --no-incremental -m:1 /p:UseAppHost=false
    if ($LASTEXITCODE -ne 0) { throw 'Backend test build failed.' }
    Write-Output "Backend test reports: $reportRoot"
    dotnet test tests/GitCosmos.Application.Tests/GitCosmos.Application.Tests.csproj --artifacts-path $buildRoot --no-build --no-restore -m:1 /p:UseAppHost=false --logger 'console;verbosity=normal' --logger 'trx;LogFileName=backend.trx' --blame-hang --blame-hang-timeout 3m --blame-hang-dump-type none --collect:'XPlat Code Coverage' --settings tests/GitCosmos.Application.Tests/coverage.runsettings --results-directory $reportRoot
    if ($LASTEXITCODE -ne 0) { throw "Backend tests failed or stalled. Check $reportRoot/backend.trx and the *Sequence*.xml files under $reportRoot." }
    & "$PSScriptRoot/Check-Coverage.ps1" -ReportDirectory $reportRoot
    Push-Location src/frontend
    try {
        npm run test:coverage
        if ($LASTEXITCODE -ne 0) { throw 'Frontend tests or coverage failed.' }
    } finally { Pop-Location }
} finally { if ($null -ne $testLock) { $testLock.Dispose() }; Pop-Location }
