$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error 'BBBSudoku requires Node.js 20 or newer. Install Node.js, then run this launcher again.'
    exit 1
}
Write-Host 'Starting BBBSudoku. Open http://localhost:4173 in your browser.'
node server.mjs