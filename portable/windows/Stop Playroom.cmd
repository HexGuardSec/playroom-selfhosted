@echo off
"%~dp0runtime\node.exe" "%~dp0app\portable\launcher.js" --stop
timeout /t 3 >nul
