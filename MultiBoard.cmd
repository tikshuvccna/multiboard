@echo off
rem Starts MultiBoard. (VS Code terminals set ELECTRON_RUN_AS_NODE, which must be cleared.)
set ELECTRON_RUN_AS_NODE=
cd /d "%~dp0"
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
