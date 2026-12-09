$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
Push-Location $repoRoot
try {
    dotnet test tests/GitCosmos.Application.Tests/GitCosmos.Application.Tests.csproj --no-restore -m:1 /p:UseAppHost=false --logger 'console;verbosity=normal' --logger 'trx;LogFileName=backend.trx' --blame-hang --blame-hang-timeout 3m --blame-hang-dump-type none --collect:'XPlat Code Coverage' --settings tests/GitCosmos.Application.Tests/coverage.runsettings --results-directory artifacts/coverage/backend
    if ($LASTEXITCODE -ne 0) { throw 'Backend tests failed or stalled. Check the console, artifacts/coverage/backend/backend.trx and the *Sequence*.xml files under artifacts/coverage/backend.' }
    & "$PSScriptRoot/Check-Coverage.ps1"
    Push-Location src/frontend
    try {
        npm run test:coverage
        if ($LASTEXITCODE -ne 0) { throw 'Frontend tests or coverage failed.' }
    } finally { Pop-Location }
} finally { Pop-Location }
