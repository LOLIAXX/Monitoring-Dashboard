[CmdletBinding()]
param(
    [ValidateRange(1, 65535)]
    [int]$BackendPort = 8010,

    [ValidateRange(1, 65535)]
    [int]$FrontendPort = 3010,

    [ValidateRange(10, 300)]
    [int]$StartupTimeoutSeconds = 60,

    [switch]$SkipDependencyInstall,

    [switch]$SmokeTest
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ExpectedService = "energy-monitoring-api"
$RootDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDirectory = Join-Path $RootDirectory "backend"
$FrontendDirectory = Join-Path $RootDirectory "frontend"
$RuntimeDirectory = Join-Path $RootDirectory ".runtime"
$BackendUrl = "http://127.0.0.1:$BackendPort"
$FrontendUrl = "http://127.0.0.1:$FrontendPort"

New-Item -ItemType Directory -Path $RuntimeDirectory -Force | Out-Null

function Test-PortOpen {
    param([int]$Port)

    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $result = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        return $result.AsyncWaitHandle.WaitOne(300, $false) -and $client.Connected
    }
    catch {
        return $false
    }
    finally {
        $client.Dispose()
    }
}

function Test-BackendHealth {
    param([string]$Url)

    try {
        $health = Invoke-RestMethod -Uri "$Url/health" -TimeoutSec 2
        return $health.status -eq "ok" -and $health.service -eq $ExpectedService
    }
    catch {
        return $false
    }
}

function Wait-ForHealth {
    param(
        [string]$Description,
        [scriptblock]$Probe
    )

    $deadline = [DateTime]::UtcNow.AddSeconds($StartupTimeoutSeconds)
    do {
        if (& $Probe) {
            return
        }
        Start-Sleep -Milliseconds 300
    } while ([DateTime]::UtcNow -lt $deadline)

    throw "$Description did not become healthy within $StartupTimeoutSeconds seconds."
}

function Show-LogTail {
    param([string]$Path)

    if (Test-Path -LiteralPath $Path) {
        Write-Host ""
        Write-Host "Last lines from $Path" -ForegroundColor Yellow
        Get-Content -LiteralPath $Path -Tail 30
    }
}

function Stop-OwnedProcess {
    param(
        [AllowNull()]
        [System.Diagnostics.Process]$Process,
        [string]$Name
    )

    if ($null -ne $Process -and -not $Process.HasExited) {
        Write-Host "Stopping $Name (PID $($Process.Id))..."
        Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue
    }
}

$backendProcess = $null
$frontendProcess = $null
$backendStdout = Join-Path $RuntimeDirectory "backend.stdout.log"
$backendStderr = Join-Path $RuntimeDirectory "backend.stderr.log"
$frontendStdout = Join-Path $RuntimeDirectory "frontend.stdout.log"
$frontendStderr = Join-Path $RuntimeDirectory "frontend.stderr.log"

try {
    $pythonPath = Join-Path $BackendDirectory ".venv\Scripts\python.exe"
    if (-not (Test-Path -LiteralPath $pythonPath)) {
        if ($SkipDependencyInstall) {
            throw "Backend virtual environment is missing: $pythonPath"
        }

        $systemPython = (Get-Command python -ErrorAction Stop).Source
        Write-Host "Creating backend virtual environment..." -ForegroundColor Cyan
        & $systemPython -m venv (Join-Path $BackendDirectory ".venv")
    }

    & $pythonPath -c "import fastapi, uvicorn" 2>$null
    if ($LASTEXITCODE -ne 0) {
        if ($SkipDependencyInstall) {
            throw "Backend dependencies are missing. Run pip install -r backend\requirements.txt."
        }
        Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
        & $pythonPath -m pip install -r (Join-Path $BackendDirectory "requirements.txt")
        if ($LASTEXITCODE -ne 0) {
            throw "Backend dependency installation failed."
        }
    }

    $nextPath = Join-Path $FrontendDirectory "node_modules\next\dist\bin\next"
    if (-not (Test-Path -LiteralPath $nextPath)) {
        if ($SkipDependencyInstall) {
            throw "Frontend dependencies are missing. Run npm install in frontend."
        }
        Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
        & (Get-Command npm.cmd -ErrorAction Stop).Source install --prefix $FrontendDirectory
        if ($LASTEXITCODE -ne 0) {
            throw "Frontend dependency installation failed."
        }
    }

    if (Test-PortOpen -Port $BackendPort) {
        if (-not (Test-BackendHealth -Url $BackendUrl)) {
            throw "Backend port $BackendPort is occupied by an unexpected or stale service. Stop it or choose -BackendPort with a free port."
        }
        Write-Host "Using healthy backend already running at $BackendUrl" -ForegroundColor Green
    }
    else {
        Remove-Item -LiteralPath $backendStdout, $backendStderr -Force -ErrorAction SilentlyContinue
        Write-Host "Starting backend at $BackendUrl..." -ForegroundColor Cyan
        $backendStart = @{
            FilePath = $pythonPath
            ArgumentList = @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$BackendPort")
            WorkingDirectory = $BackendDirectory
            RedirectStandardOutput = $backendStdout
            RedirectStandardError = $backendStderr
            WindowStyle = "Hidden"
            PassThru = $true
        }
        $backendProcess = Start-Process @backendStart

        try {
            Wait-ForHealth -Description "Backend" -Probe { Test-BackendHealth -Url $BackendUrl }
        }
        catch {
            Show-LogTail -Path $backendStderr
            throw
        }
        Write-Host "Backend health check passed." -ForegroundColor Green
    }

    $proxyBaseUrl = "$FrontendUrl/api/backend"
    $proxyHealthUrl = "$proxyBaseUrl/health"
    if (Test-PortOpen -Port $FrontendPort) {
        if (-not (Test-BackendHealth -Url $proxyBaseUrl)) {
            throw "Frontend port $FrontendPort is occupied, but its backend proxy is not healthy. Stop the stale frontend or choose -FrontendPort with a free port."
        }
        Write-Host "Frontend and proxy are already healthy at $FrontendUrl" -ForegroundColor Green
    }
    else {
        $nodePath = (Get-Command node.exe -ErrorAction Stop).Source
        Remove-Item -LiteralPath $frontendStdout, $frontendStderr -Force -ErrorAction SilentlyContinue

        $previousBackendUrl = $env:BACKEND_URL
        try {
            $env:BACKEND_URL = $BackendUrl
            Write-Host "Starting frontend at $FrontendUrl (proxy to $BackendUrl)..." -ForegroundColor Cyan
            $frontendStart = @{
                FilePath = $nodePath
                ArgumentList = @($nextPath, "dev", "-H", "127.0.0.1", "-p", "$FrontendPort")
                WorkingDirectory = $FrontendDirectory
                RedirectStandardOutput = $frontendStdout
                RedirectStandardError = $frontendStderr
                WindowStyle = "Hidden"
                PassThru = $true
            }
            $frontendProcess = Start-Process @frontendStart
        }
        finally {
            $env:BACKEND_URL = $previousBackendUrl
        }

        try {
            Wait-ForHealth -Description "Frontend backend proxy" -Probe {
                Test-BackendHealth -Url $proxyBaseUrl
            }
        }
        catch {
            Show-LogTail -Path $frontendStderr
            Show-LogTail -Path $frontendStdout
            throw
        }
        Write-Host "Frontend proxy health check passed." -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "Solico is ready:" -ForegroundColor Green
    Write-Host "  Frontend: $FrontendUrl"
    Write-Host "  Backend:  $BackendUrl"
    Write-Host "  Verified: $proxyHealthUrl"

    if ($SmokeTest) {
        Write-Host "Smoke test passed; stopping services started by this launcher."
        return
    }

    $ownedProcesses = @(@($backendProcess, $frontendProcess) | Where-Object { $null -ne $_ })
    if ($ownedProcesses.Count -eq 0) {
        Write-Host "Both services were already running; nothing new was started."
        return
    }

    Write-Host ""
    Write-Host "Press Ctrl+C to stop services started by this launcher."
    while (@($ownedProcesses | Where-Object { -not $_.HasExited }).Count -eq $ownedProcesses.Count) {
        Start-Sleep -Seconds 1
    }

    $stopped = $ownedProcesses | Where-Object { $_.HasExited } | Select-Object -First 1
    throw "A managed service exited unexpectedly (PID $($stopped.Id), exit code $($stopped.ExitCode)). Check .runtime logs."
}
finally {
    Stop-OwnedProcess -Process $frontendProcess -Name "frontend"
    Stop-OwnedProcess -Process $backendProcess -Name "backend"
}
