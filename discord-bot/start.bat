@echo off
title Soccer Trivia Bot
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo You need Node.js first. Get the LTS version from https://nodejs.org
  echo Install it, then double-click this file again.
  pause
  exit /b 1
)
if not exist "node_modules\discord.js" (
  echo Setting up. This only happens the first time...
  call npm install --no-fund --no-audit
  if errorlevel 1 (
    echo Setup did not work. Check your internet and try again.
    pause
    exit /b 1
  )
)
node bot.js
pause
