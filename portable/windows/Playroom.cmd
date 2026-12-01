@echo off
rem Starts Playroom on this computer only, without keeping a window open
set "PLAYROOM_DIR=%~dp0"
powershell.exe -NoProfile -WindowStyle Hidden -Command "Start-Process -WindowStyle Hidden -FilePath ($env:PLAYROOM_DIR + 'runtime\node.exe') -ArgumentList ([char]34 + $env:PLAYROOM_DIR + 'app\portable\launcher.js' + [char]34)"
