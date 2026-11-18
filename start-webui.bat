@echo off
title Personal Local AI System
echo ========================================================
echo   Launching Personal Local AI System (Ollama + WebUI)
echo ========================================================
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-webui.ps1"
pause
