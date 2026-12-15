param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]] $RemainingArgs
)

$ErrorActionPreference = 'Stop'

$certDir = Join-Path $PSScriptRoot '..\certs\local-https'
foreach ($name in @('bureaucracy.crt', 'bureaucracy.key', 'bureaucracy-ca.crt')) {
    if (-not (Test-Path (Join-Path $certDir $name))) {
        throw 'HTTPS certificates are missing. Run certs\local-https\generate.ps1 first.'
    }
}

if ([string]::IsNullOrEmpty($env:APP_ENV)) {
    $env:APP_ENV = 'development'
}

Push-Location $PSScriptRoot
try {
    $watchFiles = '[.](go|html|css|webp|graphqls|wsdl|csv|sql)$|^(go[.](mod|sum)|[.]env)$'
    & go run github.com/bokwoon95/wgo@v0.7.2 run -file $watchFiles -xdir '^[.]bin$' . @RemainingArgs
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
