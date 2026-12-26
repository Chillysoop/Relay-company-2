@echo off
setlocal
title Relay Company 2
set "GAME=%USERPROFILE%\Games\Relay Company 2"
set "REPO=https://github.com/Chillysoop/Relay-company-2.git"
set "PATH=%PATH%;%ProgramFiles%\Git\cmd;%ProgramFiles%\nodejs"
where git >nul 2>nul || goto nogit
where node >nul 2>nul || goto nonode
if exist "%GAME%\.git" goto update

echo Installing Relay Company 2. This happens once and takes a minute or two.
git clone --quiet --branch main "%REPO%" "%GAME%" || goto noclone
goto play

:update
echo Checking for updates...
git -C "%GAME%" -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=15 pull --quiet --ff-only origin main || echo Could not update. Starting the version you have.

:play
node "%GAME%\desktop\launch.mjs" || goto failed
exit /b 0

:nogit
echo Git was not found. Install it from https://git-scm.com and try again.
goto failed
:nonode
echo Node.js was not found. Install it from https://nodejs.org and try again.
goto failed
:noclone
echo The game could not be downloaded. Check your connection and try again.
:failed
echo.
pause
exit /b 1
