@echo off
rem Starts MediSense on this computer: http://localhost:3000
rem Two windows open, one for the backend and one for the website. Close them to stop.
setlocal
cd /d "%~dp0"

where npm >nul 2>nul || (echo Node.js is missing. Install it from https://nodejs.org and run this again. & goto fail)

if not exist "backend\venv\Scripts\python.exe" (
  echo Creating the Python environment...
  python -m venv backend\venv || (echo Python 3.11 or newer is missing. Install it from https://python.org and run this again. & goto fail)
)

echo [1/4] Installing backend packages...
backend\venv\Scripts\python.exe -m pip install --quiet --disable-pip-version-check -r backend\requirements.txt || goto fail

echo [2/4] Creating the demo accounts...
pushd backend
venv\Scripts\python.exe -m app.seed || (popd & goto fail)
popd

echo [3/4] Installing website packages. The first time takes a few minutes...
pushd frontend
call npm install --no-audit --no-fund || (popd & goto fail)
popd

echo [4/4] Starting...
start "MediSense backend" /d "%~dp0backend" cmd /k venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
start "MediSense website" /d "%~dp0frontend" cmd /k npm run dev

rem Give both servers a moment, then open the login page.
timeout /t 10 /nobreak >nul
start "" http://localhost:3000/login
exit /b 0

:fail
echo.
echo MediSense did not start. The message above says why.
pause
exit /b 1
