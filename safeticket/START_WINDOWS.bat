@echo off
title SafeTicket - One-Click Launcher
echo ============================================================
echo   SAFETICKET - SECURE TICKET RESALE PLATFORM (FULL-STACK)
echo   React Frontend + Node.js/Express Backend + MySQL Database
echo ============================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is NOT installed yet!
    echo Please download and install Node.js LTS from https://nodejs.org
    pause
    exit /b 1
)

if not exist "backend\.env" (
    copy "backend\.env.example" "backend\.env" >nul
    echo [ACTION REQUIRED] Created backend\.env for you!
    echo Please open backend\.env in Notepad or VS Code,
    echo set DB_PASSWORD=your_mysql_password, save it, and double-click this script again.
    notepad "backend\.env"
    pause
    exit /b 0
)

if not exist "frontend\.env" (
    copy "frontend\.env.example" "frontend\.env" >nul
)

if not exist "backend\node_modules" (
    echo [1/4] Installing Node.js backend packages...
    cd backend
    call npm install
    cd ..
)

if not exist "frontend\node_modules" (
    echo [2/4] Installing React frontend packages...
    cd frontend
    call npm install
    cd ..
)

echo [3/4] Setting up MySQL database (schema + sample data)...
cd backend
call npm run seed
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Could not connect to MySQL!
    echo Check that MySQL Server is running and DB_PASSWORD in backend\.env is correct.
    cd ..
    pause
    exit /b 1
)
cd ..

echo [4/4] Starting Backend (Port 5000) and Frontend (Port 5173)...
start "SafeTicket Backend (Node.js)" cmd /k "cd backend && npm run dev"
timeout /t 3 /nobreak >nul
start "SafeTicket Frontend (React)" cmd /k "cd frontend && npm run dev"
timeout /t 3 /nobreak >nul
start http://localhost:5173

echo.
echo SafeTicket is now running at http://localhost:5173
echo Demo Login Password for all accounts: Password@123
echo   Admin:  admin@safeticket.in
echo   Seller: seller@safeticket.in
echo   Buyer:  buyer@safeticket.in
pause
