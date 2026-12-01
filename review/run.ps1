param(
    [string]$CodexPath = 'codex'
)

$ErrorActionPreference = 'Stop'
$repository = Split-Path -Parent $PSScriptRoot
$reports = Join-Path $PSScriptRoot 'reports'
$null = New-Item -ItemType Directory -Force -Path $reports
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmmss_fff'
$report = Join-Path $PSScriptRoot "report-$stamp.md"
$draft = Join-Path $reports "$stamp.pending"
$log = Join-Path $reports "$stamp.log"

try {
    $extensions = '.go', '.ts', '.tsx', '.js', '.jsx', '.py', '.cs', '.sql', '.ps1', '.sh', '.rb', '.html', '.css', '.graphqls'
    $excludedDirectories = 'node_modules', 'vendor', 'dist', 'build', 'bin', 'obj', 'runtime', 'review', 'test', 'tests', '__tests__', '__pycache__'
    $directories = [System.Collections.Generic.Stack[string]]::new()
    $directories.Push($repository)
    $sourceFiles = while ($directories.Count -gt 0) {
        foreach ($entry in Get-ChildItem -LiteralPath ($directories.Pop())) {
            if ($entry.Name.StartsWith('.') -or ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                continue
            }
            if ($entry.PSIsContainer) {
                if ($entry.Name -notin $excludedDirectories) { $directories.Push($entry.FullName) }
            }
            elseif ($entry.Extension -in $extensions -and
                    $entry.Name -notmatch '(^test_|_test\.|\.(test|spec)\.|Tests?\.cs$|\.d\.ts$|^generated\.go$|\.min\.)') {
                $entry.FullName.Substring($repository.Length + 1).Replace('\', '/')
            }
        }
    }
    if (!$sourceFiles) { throw 'No eligible source files found in the project.' }
    $startingFile = $sourceFiles | Get-Random
    $instructions = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'instructions.md')
    $prompt = @"
$instructions

Start the review at this project-relative source file:
$startingFile
"@

    $codexArguments = @(
        '-a', 'never', 'exec', '-C', $repository, '--ephemeral', '--sandbox', 'read-only',
        '--model', 'gpt-6.2-sol', '-c', 'model_reasoning_effort=medium',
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
