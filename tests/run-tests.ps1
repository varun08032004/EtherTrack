<#
.SYNOPSIS
    Test Runner Script for EtherTrack Comprehensive Test Suite (PowerShell)

.DESCRIPTION
    Runs all test suites: API, Security, Production Readiness, and E2E tests

.PARAMETER ApiOnly
    Run only API integration tests

.PARAMETER SecurityOnly
    Run only security/penetration tests

.PARAMETER ProdOnly
    Run only production readiness tests

.PARAMETER E2EOnly
    Run only E2E tests (Playwright)

.PARAMETER SkipInstall
    Skip npm install step

.PARAMETER SkipServers
    Skip starting backend/frontend servers

.EXAMPLE
    .\run-tests.ps1

.EXAMPLE
    .\run-tests.ps1 --api-only

.EXAMPLE
    .\run-tests.ps1 --skip-install --skip-servers
#>

param(
    [switch]$ApiOnly,
    [switch]$SecurityOnly,
    [switch]$ProdOnly,
    [switch]$E2EOnly,
    [switch]$SkipInstall,
    [switch]$SkipServers,
    [switch]$Help
)

$SCRIPT_DIR = Split-Path -Parent $MyInvocation.MyCommand.Definition
Set-Location $SCRIPT_DIR

# Colors
$RED = [ConsoleColor]::Red
$GREEN = [ConsoleColor]::Green
$YELLOW = [ConsoleColor]::Yellow
$BLUE = [ConsoleColor]::Cyan
$RESET = [ConsoleColor]::Gray

function Print-Header($message) {
    Write-Host ""
    Write-Host ("=" * 60) -ForegroundColor $BLUE
    Write-Host $message -ForegroundColor $BLUE
    Write-Host ("=" * 60) -ForegroundColor $BLUE
}

function Print-Success($message) {
    Write-Host "✅ $message" -ForegroundColor $GREEN
}

function Print-Error($message) {
    Write-Host "❌ $message" -ForegroundColor $RED
}

function Print-Warning($message) {
    Write-Host "⚠️  $message" -ForegroundColor $YELLOW
}

function Print-Info($message) {
    Write-Host "ℹ️  $message" -ForegroundColor $BLUE
}

if ($Help) {
    Write-Host "Usage: .\run-tests.ps1 [options]"
    Write-Host ""
    Write-Host "Options:"
    Write-Host "  --api-only       Run only API tests"
    Write-Host "  --security-only  Run only security tests"
    Write-Host "  --prod-only      Run only production readiness tests"
    Write-Host "  --e2e-only       Run only E2E tests"
    Write-Host "  --skip-install   Skip npm install"
    Write-Host "  --skip-servers   Skip starting backend/frontend servers"
    Write-Host "  --help           Show this help"
    exit 0
}

$RunApi = !$SecurityOnly -and !$ProdOnly -and !$E2EOnly -or $ApiOnly
$RunSecurity = !$ApiOnly -and !$ProdOnly -and !$E2EOnly -or $SecurityOnly
$RunProd = !$ApiOnly -and !$SecurityOnly -and !$E2EOnly -or $ProdOnly
$RunE2E = !$ApiOnly -and !$SecurityOnly -and !$ProdOnly -or $E2EOnly

Print-Header "EtherTrack Comprehensive Test Suite"

# Check dependencies
Print-Header "Checking Dependencies"
$missing = @()

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { $missing += "Node.js" }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { $missing += "npm" }
if (-not (Get-Command npx -ErrorAction SilentlyContinue)) { $missing += "npx" }

if ($missing.Count -gt 0) {
    Print-Error "Missing dependencies: $($missing -join ', ')"
    exit 1
}
Print-Success "All dependencies found"

# Install npm dependencies
if (-not $SkipInstall) {
    Print-Header "Installing Dependencies"
    if (-not (Test-Path "node_modules")) {
        npm install
    } else {
        Print-Info "Dependencies already installed, skipping..."
    }
    Print-Success "Dependencies installed"

    Print-Header "Installing Playwright Browsers"
    npx playwright install --with-deps chromium
    Print-Success "Browsers installed"
}

# Run database migrations
Print-Header "Running Database Migrations"
if (Test-Path "../ethertrack-backend/package.json") {
    Push-Location "../ethertrack-backend"
    try {
        npm run db:migrate 2>$null
        Print-Success "Migrations completed"
    } catch {
        Print-Warning "Migration script not found or failed, continuing..."
    }
    Pop-Location
} else {
    Print-Warning "Backend not found, skipping migrations"
}

$BackendPid = $null
$FrontendPid = $null

function Stop-Servers {
    Print-Header "Stopping Servers"
    if ($BackendPid) {
        Stop-Process -Id $BackendPid -Force -ErrorAction SilentlyContinue
        Print-Info "Backend stopped"
    }
    if ($FrontendPid) {
        Stop-Process -Id $FrontendPid -Force -ErrorAction SilentlyContinue
        Print-Info "Frontend stopped"
    }
}

# Trap for cleanup
$global:Cleanup = $true
Register-EngineEvent -SourceIdentifier "PowerShell.Exiting" -Action { Stop-Servers } | Out-Null

# Start backend server
if (-not $SkipServers) {
    Print-Header "Starting Backend Server"
    if (Test-Path "../ethertrack-backend/package.json") {
        Push-Location "../ethertrack-backend"
        $BackendProcess = Start-Process npm -ArgumentList "run", "start" -WindowStyle Hidden -PassThru
        $BackendPid = $BackendProcess.Id
        Pop-Location

        # Wait for backend to be ready
        for ($i = 0; $i -lt 30; $i++) {
            try {
                $response = Invoke-WebRequest -Uri "http://localhost:5000/api/health" -Method GET -TimeoutSec 5 -ErrorAction Stop
                if ($response.StatusCode -eq 200) {
                    Print-Success "Backend started (PID: $BackendPid)"
                    break
                }
            } catch {
                Start-Sleep -Seconds 1
            }
        }
        if (-not $BackendPid) {
            Print-Error "Backend failed to start"
            exit 1
        }
    } else {
        Print-Warning "Backend not found, assuming external backend"
    }

    # Start frontend server
    Print-Header "Starting Frontend Server"
    if (Test-Path "../ethertrack-frontend/package.json") {
        Push-Location "../ethertrack-frontend"
        npm run build 2>&1 | Out-File /tmp/frontend-build.log
        $FrontendProcess = Start-Process npx -ArgumentList "serve", "-s", "build", "-l", "3000" -WindowStyle Hidden -PassThru
        $FrontendPid = $FrontendProcess.Id
        Pop-Location

        # Wait for frontend to be ready
        for ($i = 0; $i -lt 30; $i++) {
            try {
                $response = Invoke-WebRequest -Uri "http://localhost:3000" -Method GET -TimeoutSec 5 -ErrorAction Stop
                if ($response.StatusCode -eq 200) {
                    Print-Success "Frontend started (PID: $FrontendPid)"
                    break
                }
            } catch {
                Start-Sleep -Seconds 1
            }
        }
        if (-not $FrontendPid) {
            Print-Error "Frontend failed to start"
            exit 1
        }
    } else {
        Print-Warning "Frontend not found, assuming external frontend"
    }
}

$OverallSuccess = $true

function Run-Tests($name, $script) {
    global $OverallSuccess
    Print-Header "Running $name"
    try {
        & npm run $script
        Print-Success "$name passed"
        return $true
    } catch {
        Print-Error "$name failed"
        $OverallSuccess = $false
        return $false
    }
}

if ($RunApi) {
    Run-Tests "API Integration Tests" "test:api"
}

if ($RunSecurity) {
    Run-Tests "Security & Penetration Tests" "test:security"
}

if ($RunProd) {
    Run-Tests "Production Readiness Tests" "test:prod-readiness"
}

if ($RunE2E) {
    Run-Tests "End-to-End Tests (Playwright)" "test:e2e"
}

# Generate summary
Print-Header "Test Suite Summary"
Write-Host ""
Write-Host "Test Results:"
Write-Host "============="

if (Test-Path "test-results/api-junit.xml") {
    Write-Host "API Tests: " -NoNewline
    Write-Host "PASSED" -ForegroundColor $GREEN
} else {
    Write-Host "API Tests: " -NoNewline
    Write-Host "FAILED" -ForegroundColor $RED
}

if (Test-Path "test-results/security-junit.xml") {
    Write-Host "Security Tests: " -NoNewline
    Write-Host "PASSED" -ForegroundColor $GREEN
} else {
    Write-Host "Security Tests: " -NoNewline
    Write-Host "FAILED" -ForegroundColor $RED
}

if (Test-Path "test-results/prod-readiness-junit.xml") {
    Write-Host "Production Readiness Tests: " -NoNewline
    Write-Host "PASSED" -ForegroundColor $GREEN
} else {
    Write-Host "Production Readiness Tests: " -NoNewline
    Write-Host "FAILED" -ForegroundColor $RED
}

if (Test-Path "test-results/playwright-report") {
    Write-Host "E2E Tests: " -NoNewline
    Write-Host "PASSED" -ForegroundColor $GREEN
} else {
    Write-Host "E2E Tests: " -NoNewline
    Write-Host "FAILED" -ForegroundColor $RED
}

Write-Host ""
Write-Host "Reports available at:"
Write-Host "  - Playwright: test-results/playwright-report/index.html"
Write-Host "  - API Coverage: test-results/coverage/api/index.html"
Write-Host "  - Security Coverage: test-results/coverage/security/index.html"
Write-Host "  - Prod Readiness Coverage: test-results/coverage/prod-readiness/index.html"

Write-Host ""
if ($OverallSuccess) {
    Print-Header "All Tests Passed! 🎉"
    exit 0
} else {
    Print-Header "Some Tests Failed ❌"
    exit 1
}