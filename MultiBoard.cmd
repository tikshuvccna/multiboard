@echo off
setlocal
title MultiBoard Launcher
rem Clears VS Code's ELECTRON_RUN_AS_NODE which prevents Electron from starting
set ELECTRON_RUN_AS_NODE=
cd /d "%~dp0"

if exist "%~dp0node_modules\electron\dist\electron.exe" goto :run

echo.
echo [MultiBoard] First-time setup: checking Node.js and installing dependencies...
where npm >nul 2>&1
if errorlevel 1 (
  echo.
  echo [ERROR] Node.js / npm is not installed on this computer.
  echo Please install Node.js LTS from: https://nodejs.org
  echo Then run MultiBoard.cmd again.
  echo.
  pause
  exit /b 1
)

call npm install
if errorlevel 1 (
  echo.
  echo [ERROR] npm install failed. Check the message above.
  echo.
  pause
  exit /b 1
)

if not exist "%~dp0node_modules\electron\dist\electron.exe" (
  echo.
  echo [ERROR] Electron executable was not found after npm install.
  echo.
  pause
  exit /b 1
)

:run
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
endlocal
