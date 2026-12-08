@echo off
title sooq store
cd /d "%~dp0"
echo.
echo   Starting the store... open http://localhost:3000
echo.
node server.js
pause
