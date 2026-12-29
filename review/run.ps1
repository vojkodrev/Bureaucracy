param(
    [string]$CodexPath = '%LOCALAPPDATA%/OpenAI/Codex/bin'
)

$ErrorActionPreference = 'Stop'
$repository = Split-Path -Parent $PSScriptRoot
$reports = Join-Path $PSScriptRoot 'reports'
$null = New-Item -ItemType Directory -Force -Path $reports
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmmss_fff'
$report = Join-Path $reports "report-$stamp.md"
$draft = Join-Path $reports "$stamp.pending"
$log = Join-Path $reports "$stamp.log"

try {
    $CodexPath = [Environment]::ExpandEnvironmentVariables($CodexPath)
    if (Test-Path -LiteralPath $CodexPath -PathType Container) {
        $codexExecutable = Get-ChildItem -LiteralPath $CodexPath -Filter 'codex.exe' -File -Recurse |
            Sort-Object -Property LastWriteTimeUtc -Descending |
            Select-Object -First 1
        if (!$codexExecutable) {
            throw "No codex.exe found under '$CodexPath'."
        }
        $CodexPath = $codexExecutable.FullName
    }

    $prompt = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'instructions.md')

    $codexArguments = @(
        '-a', 'never', 'exec', '-C', $repository, '--ephemeral', '--sandbox', 'read-only',
        '--model', 'gpt-6.3-astra', '-c', 'model_reasoning_effort=medium',
        '--color', 'never', '--output-last-message', $draft, '-'
    )
    $previousEncoding = $OutputEncoding
    try {
        $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
        # Windows PowerShell wraps native stderr records even during successful runs.
        $ErrorActionPreference = 'Continue'
        $prompt | & $CodexPath @codexArguments 2>&1 | Out-File -LiteralPath $log -Encoding utf8 -Width 4096
        $codexExitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = 'Stop'
        $OutputEncoding = $previousEncoding
    }
    if ($codexExitCode -ne 0 -or !(Test-Path -LiteralPath $draft -PathType Leaf)) {
        throw "Codex did not produce a report (exit code $codexExitCode). See $log."
    }
    Move-Item -LiteralPath $draft -Destination $report
    Write-Output $report
}
catch {
    Add-Content -LiteralPath $log -Value $_.Exception.Message
    throw
}
finally {
    if (Test-Path -LiteralPath $draft) { Remove-Item -LiteralPath $draft }
}
