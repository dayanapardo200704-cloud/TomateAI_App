@echo off
title TomateAI - Proyecto Tomate Grupo 4
cd /d "%~dp0"
echo Iniciando TomateAI en modo autonomo local...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
if errorlevel 1 (
    echo.
    echo No se pudo iniciar el servidor local. Verifique que PowerShell este habilitado.
    pause
)
