@echo off
cd /d "%~dp0"
echo Read-only scan. Add --send only to authorize sending routine replies.
node onepass.cjs %1
pause
