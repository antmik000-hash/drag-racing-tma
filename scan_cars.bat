@echo off
chcp 65001 >nul
cd /d "%~dp0"
node scan_cars.js
pause
