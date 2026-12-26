@echo off
set REPO=C:\Users\aerok\projects\Treasuries
set LOG=%REPO%\logs\bond-holidays.log
set NODE="C:\Program Files\nodejs\node.exe"

if not exist "%REPO%\logs" mkdir "%REPO%\logs"

echo [%DATE% %TIME%] Starting bond holidays update >> "%LOG%"
cd /d "%REPO%"
%NODE% --env-file=.env "%REPO%\scripts\updateBondHolidays.js" >> "%LOG%" 2>&1
set RC=%ERRORLEVEL%
echo [%DATE% %TIME%] Exited with code %RC% >> "%LOG%"
echo. >> "%LOG%"
exit /b %RC%
