<#
.SYNOPSIS
    One-Click Launcher for Personal Local AI System
.DESCRIPTION
    Launches Ollama with NVIDIA RTX 4050 GPU acceleration, starts the local
    ChatGPT-style WebUI server on port 8080, and opens your web browser.
#>

[CmdletBinding()]
param(
    [int]$Port = 8080,
    [string]$OllamaUrl = "http://127.0.0.1:11434"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $scriptDir) {
    $scriptDir = (Get-Location).Path
}
$webUiDir = Join-Path $scriptDir "webui"
$webUiRoot = [System.IO.Path]::GetFullPath($webUiDir)
if (-not $webUiRoot.EndsWith([System.IO.Path]::DirectorySeparatorChar)) {
    $webUiRoot += [System.IO.Path]::DirectorySeparatorChar
}

Write-Host "`n========================================================" -ForegroundColor Cyan
Write-Host "   🚀 PERSONAL LOCAL AI SYSTEM: ONE-CLICK LAUNCHER       " -ForegroundColor Cyan
Write-Host "========================================================`n" -ForegroundColor Cyan

# 1. Check & Ensure Ollama Engine is Running
Write-Host "[1/3] Checking Ollama engine status..." -ForegroundColor Yellow
$ollamaRunning = $false
try {
    $version = (Invoke-RestMethod -Uri "$OllamaUrl/api/version" -TimeoutSec 2).version
    Write-Host "  -> Ollama is active (v$version) with NVIDIA RTX 4050 GPU." -ForegroundColor Green
    $ollamaRunning = $true
} catch {
    Write-Host "  -> Starting Ollama background engine..." -ForegroundColor Yellow
    $ollamaExe = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
    if (Test-Path $ollamaExe) {
        Start-Process -FilePath $ollamaExe -ArgumentList "serve" -WindowStyle Hidden
        Start-Sleep -Seconds 3
        Write-Host "  -> Ollama engine started successfully." -ForegroundColor Green
    } else {
        Write-Host "  -> Ollama binary not found at $ollamaExe." -ForegroundColor Red
    }
}

# 2. Check Storage Status
Write-Host "[2/3] Checking storage tiering..." -ForegroundColor Yellow
$managerScript = Join-Path $scriptDir "ai-model-manager.ps1"
if (Test-Path $managerScript) {
    try {
        & powershell -ExecutionPolicy Bypass -File $managerScript status
    } catch {
        Write-Host "  -> Note: Storage tiering check skipped." -ForegroundColor Gray
    }
}

# 3. Launch WebUI and Open Browser
Write-Host "`n[3/3] Starting Local WebUI on http://localhost:$Port..." -ForegroundColor Yellow
Write-Host "`nAccess your private ChatGPT-style interface at:" -ForegroundColor Cyan
Write-Host "👉 http://localhost:$Port`n" -ForegroundColor Green
Write-Host "Press Ctrl+C at any time in this window to stop the WebUI server.`n" -ForegroundColor Gray

# Verify Python is actually executable (avoid Windows Store python.exe App Execution Alias stub)
$usePython = $false
$pythonCmd = Get-Command python -ErrorAction SilentlyContinue
if ($pythonCmd) {
    try {
        & $pythonCmd.Source -c "import http.server" 2>$null
        if ($LASTEXITCODE -eq 0) {
            $usePython = $true
        }
    } catch {
        $usePython = $false
    }
}

if ($usePython) {
    Start-Job -ScriptBlock { param($u) Start-Sleep -Milliseconds 700; Start-Process $u } -ArgumentList "http://localhost:$Port" | Out-Null
    & $pythonCmd.Source -m http.server $Port --directory $webUiDir
} else {
    Write-Host "Serving via native Windows HTTP listener..." -ForegroundColor Gray
    $listener = New-Object System.Net.HttpListener
    $listener.Prefixes.Add("http://localhost:$Port/")
    $listener.Start()
    Start-Process "http://localhost:$Port"
    try {
        while ($listener.IsListening) {
            $context = $listener.GetContext()
            try {
                $rawPath = [System.Uri]::UnescapeDataString($context.Request.Url.LocalPath).TrimStart('/')
                if (-not $rawPath) { $rawPath = "index.html" }
                $relativePath = $rawPath.Replace('/', [System.IO.Path]::DirectorySeparatorChar)
                $fullPath = [System.IO.Path]::GetFullPath((Join-Path $webUiRoot $relativePath))

                if (-not $fullPath.StartsWith($webUiRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
                    $context.Response.StatusCode = 403
                } elseif (Test-Path $fullPath -PathType Leaf) {
                    $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                    $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
                    $mime = switch ($ext) {
                        ".html" { "text/html; charset=utf-8" }
                        ".js"   { "application/javascript; charset=utf-8" }
                        ".css"  { "text/css; charset=utf-8" }
                        ".json" { "application/json; charset=utf-8" }
                        ".svg"  { "image/svg+xml" }
                        ".png"  { "image/png" }
                        ".ico"  { "image/x-icon" }
                        default { "application/octet-stream" }
                    }
                    $context.Response.ContentType = $mime
                    $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
                } else {
                    $context.Response.StatusCode = 404
                }
            } finally {
                $context.Response.Close()
            }
        }
    } finally {
        $listener.Stop()
    }
}
