@echo off
title Screen Pet
set "APPDIR=%~dp0"
set "APPDIR=%APPDIR:~0,-1%"
cd /d "%APPDIR%"
set "ELECTRON=%APPDIR%\node_modules\electron\dist\electron.exe"

where node >nul 2>nul
if errorlevel 1 goto nonode
if exist "%ELECTRON%" goto run

echo Setting up your pet. This only happens the first time.
echo It downloads a big file, so it can take a few minutes...
call npm install --no-fund --no-audit
if errorlevel 1 goto failed
node "%APPDIR%\node_modules\electron\install.js"
if not exist "%ELECTRON%" goto failed

choice /m "Put a pet icon on your desktop, so you can start it from there"
if errorlevel 2 goto run
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Screen Pet.lnk'); $s.TargetPath=$env:ELECTRON; $s.Arguments=[char]34+$env:APPDIR+[char]34; $s.WorkingDirectory=$env:APPDIR; $s.IconLocation=$env:APPDIR+'\assets\icon.ico'; $s.Save()"

:run
start "" "%ELECTRON%" "%APPDIR%"
exit /b 0

:nonode
echo You need Node.js first. Get the LTS version from https://nodejs.org
echo Install it, then double-click this file again.
pause
exit /b 1

:failed
echo Setup did not work. Check your internet and try again.
pause
exit /b 1
