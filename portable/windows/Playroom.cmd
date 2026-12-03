@echo off
rem Starts Playroom on this computer only, with an icon near the clock
rem "Playroom.cmd --background" starts it without opening the browser
set "PLAYROOM_DIR=%~dp0"
set "PLAYROOM_BG=%~1"
powershell.exe -NoProfile -WindowStyle Hidden -Command "& ([scriptblock]::Create([IO.File]::ReadAllText($env:PLAYROOM_DIR + 'app\portable\tray.ps1')))"
