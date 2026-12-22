
param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$Arguments
)

$ErrorActionPreference = "Stop"

$Host.UI.RawUI.WindowTitle = "Taskloom"

Set-Location $PSScriptRoot

# --------------------------------------------------
# Configuration
# --------------------------------------------------

$BackendPort = 8003
$UiPort = 5173

function Write-Info($Message) {
    Write-Host "[INFO] $Message" -ForegroundColor Cyan
}

function Write-WarningMessage($Message) {
    Write-Host "[!] $Message" -ForegroundColor Yellow
}

function Exit-WithError($Message) {
    Write-Host "[ERROR] $Message" -ForegroundColor Red
    exit 1
}

# --------------------------------------------------
# Check prerequisites
# --------------------------------------------------

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Exit-WithError "Python was not found on PATH."
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Exit-WithError "Node.js / npm was not found on PATH."
}

# --------------------------------------------------
# Check Ollama
# --------------------------------------------------

try {
    Invoke-WebRequest `
        -Uri "http://localhost:11434/api/tags" `
        -TimeoutSec 3 `
        -UseBasicParsing | Out-Null
}
catch {
    Write-WarningMessage "Ollama is not responding on http://localhost:11434"
    Write-WarningMessage 'SDLC agents may fail until you run "ollama serve".'
}

# --------------------------------------------------
# Install frontend dependencies
# --------------------------------------------------

$FrontendPath = Join-Path $PSScriptRoot "frontend"

if (-not (Test-Path (Join-Path $FrontendPath "node_modules"))) {

    Write-Info "Installing frontend dependencies..."

    Push-Location $FrontendPath

    try {
        npm install

        if ($LASTEXITCODE -ne 0) {
            Exit-WithError "npm install failed."
        }
    }
    finally {
        Pop-Location
    }
}

# --------------------------------------------------
# Development mode
# --------------------------------------------------

if ($Arguments.Count -gt 0 -and $Arguments[0] -eq "dev") {

    if ($Arguments.Count -gt 1) {
        $BackendPort = [int]$Arguments[1]
    }

    $UiPort = 5173 + $BackendPort - 8003

    $env:TASKLOOM_PORT = "$BackendPort"
    $env:TASKLOOM_UI_PORT = "$UiPort"

    Write-Info "Starting Taskloom Backend on port $BackendPort..."

    $BackendProcess = Start-Process `
        -FilePath "cmd.exe" `
        -ArgumentList "/k", "python main.py --port $BackendPort --no-browser" `
        -WorkingDirectory $PSScriptRoot `
        -PassThru

    # Wait for backend health
    Write-Info "Waiting for backend to become ready..."

    $MaxTries = 30
    $Tries = 0
    $BackendReady = $false

    while ($Tries -lt $MaxTries) {

        try {
            Invoke-WebRequest `
                -Uri "http://127.0.0.1:$BackendPort/api/health" `
                -TimeoutSec 2 `
                -UseBasicParsing | Out-Null

            $BackendReady = $true
            break
        }
        catch {
            $Tries++
            Start-Sleep -Seconds 1
        }
    }

    if ($BackendReady) {

        Write-Host ""
        Write-Host "Backend is ready!" -ForegroundColor Green
        Write-Host "Backend: http://127.0.0.1:$BackendPort"
        Write-Host "Dashboard: http://localhost:$UiPort"
        Write-Host ""

    }
    else {

        Write-WarningMessage "Backend did not start on port $BackendPort."
        Write-WarningMessage "Check the Taskloom Backend window for errors."
        Write-WarningMessage "Dashboard API requests may return 500."

    }

    # Start Vite
    Write-Info "Starting Vite development server..."

    Push-Location $FrontendPath

    try {
        npm run dev
    }
    finally {
        Pop-Location
    }

    exit 0
}

# --------------------------------------------------
# Normal mode - Build frontend
# --------------------------------------------------

Write-Info "Building the dashboard..."

Push-Location $FrontendPath

try {
    npm run build

    if ($LASTEXITCODE -ne 0) {
        Exit-WithError "Frontend build failed."
    }
}
finally {
    Pop-Location
}

# --------------------------------------------------
# Start backend
# --------------------------------------------------

Write-Info "Starting Taskloom..."

python main.py @Arguments

exit $LASTEXITCODE
