@echo off
cd /d "%~dp0"
echo Dashboard: http://127.0.0.1:17836/
node panel-server.cjs
pause
