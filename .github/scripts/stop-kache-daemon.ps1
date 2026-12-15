$ErrorActionPreference = 'Stop'

# Stop any running kache daemon for the active cache directory and wait for its
# background writer process to exit before archiving the store.
# Supports both kache v2+ (`daemon status --json` + IPC `d.state.json`) and
# legacy `daemon.state.json` inside `KACHE_CACHE_DIR`.
if ([string]::IsNullOrWhiteSpace($env:RUSTC_WRAPPER)) {
  exit 0
}

$cacheDir = $env:KACHE_CACHE_DIR
$statePath = if (-not [string]::IsNullOrWhiteSpace($cacheDir)) {
  Join-Path $cacheDir 'daemon.state.json'
} else { '' }
$daemonRunning = $false

if ([string]::IsNullOrWhiteSpace($statePath) -or -not (Test-Path -LiteralPath $statePath -PathType Leaf)) {
  $statusRaw = & $env:RUSTC_WRAPPER daemon status --json 2>$null | Out-String
  if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($statusRaw)) {
    try {
      $statusObj = $statusRaw | ConvertFrom-Json
      if ($statusObj.daemon_running -eq $true) {
        $daemonRunning = $true
        if (-not [string]::IsNullOrWhiteSpace($statusObj.socket)) {
          $ipcState = Join-Path (Split-Path -Parent $statusObj.socket) 'd.state.json'
          if (Test-Path -LiteralPath $ipcState -PathType Leaf) {
            $statePath = $ipcState
          }
        }
      } else {
        exit 0
      }
    } catch {
      exit 0
    }
  } else {
    exit 0
  }
}

$cacheWriter = $null
if (-not [string]::IsNullOrWhiteSpace($statePath) -and (Test-Path -LiteralPath $statePath -PathType Leaf)) {
  $daemonState = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
  if ($daemonState.pid) {
    $cacheWriter = Get-Process -Id $daemonState.pid -ErrorAction SilentlyContinue
  }
}

& $env:RUSTC_WRAPPER daemon stop
if ($LASTEXITCODE -ne 0) {
  throw "kache daemon stop failed (exit $LASTEXITCODE)"
}

if ($cacheWriter) {
  if (-not $cacheWriter.WaitForExit(45000)) {
    throw 'kache cache writer did not exit within 45 seconds'
  }
} elseif ($daemonRunning) {
  $deadline = [DateTime]::UtcNow.AddSeconds(45)
  while ([DateTime]::UtcNow -lt $deadline) {
    $pollRaw = & $env:RUSTC_WRAPPER daemon status --json 2>$null | Out-String
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($pollRaw)) { break }
    try {
      $pollObj = $pollRaw | ConvertFrom-Json
      if ($pollObj.daemon_running -ne $true) { break }
    } catch {
      break
    }
    Start-Sleep -Milliseconds 500
  }
}
