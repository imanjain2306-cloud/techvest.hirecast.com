@echo off
echo ========================================
echo TechVest LinkedIn Automation Tool
echo ========================================
echo.

REM Check if .env exists
if not exist .env (
    echo [ERROR] .env file not found!
    echo.
    echo Please create .env file from .env.example:
    echo   1. Copy .env.example to .env
    echo   2. Fill in your credentials
    echo.
    pause
    exit /b 1
)

echo [INFO] Checking Node.js installation...
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed!
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

echo [OK] Node.js is installed
echo.

echo [INFO] Checking dependencies...
if not exist node_modules (
    echo [INFO] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install dependencies!
        pause
        exit /b 1
    )
    echo [OK] Dependencies installed
    echo.
)

echo [INFO] Checking Playwright installation...
if not exist node_modules\playwright\.local-browsers (
    echo [INFO] Installing Playwright browsers (this may take a few minutes)...
    call npx playwright install chromium
    if errorlevel 1 (
        echo [ERROR] Failed to install Playwright browsers!
        pause
        exit /b 1
    )
    echo [OK] Playwright browsers installed
    echo.
)

echo ========================================
echo Starting Server...
echo ========================================
echo.
echo Server will be available at: http://localhost:3000
echo Press Ctrl+C to stop the server
echo.

call npm start
