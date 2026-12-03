@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe py -3.11 -m venv .venv || goto fail
.venv\Scripts\python.exe -c "import fastapi, uvicorn" 2>nul
if errorlevel 1 (
  .venv\Scripts\python.exe -m pip install --upgrade pip || goto fail
  .venv\Scripts\python.exe -m pip install -r requirements.txt || goto fail
)
echo Naija AI Translator running at http://127.0.0.1:8000
.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000
exit /b 0
:fail
echo Setup failed. Install Python 3.11 and check your internet connection.
pause
exit /b 1
