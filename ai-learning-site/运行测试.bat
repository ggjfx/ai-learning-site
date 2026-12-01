@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === AI Learn Site - full test ===
node tests\all.mjs
echo.
pause
