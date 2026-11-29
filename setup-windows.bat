@echo off
REM ==========================================================================
REM SETUP OTOMATIS APLIKASI PELAYANAN DESA UNTUK WINDOWS
REM Letakkan file ini di folder yang sama dengan aplikasi-pelayanan-desa.zip
REM lalu klik dua kali untuk menjalankan.
REM ==========================================================================

setlocal EnableDelayedExpansion
chcp 65001 > nul
title Setup Aplikasi Pelayanan Desa

echo ==========================================================
echo   SETUP APLIKASI PELAYANAN DESA - WINDOWS
echo ==========================================================
echo.

REM --- Cek git ---
where git >nul 2>nul
if errorlevel 1 (
    echo [X] Git belum terinstall.
    echo     Install via: winget install --id Git.Git -e
    echo     Atau download dari https://git-scm.com/download/win
    pause
    exit /b 1
)
echo [OK] Git ditemukan.
git --version

REM --- Cek node ---
where node >nul 2>nul
if errorlevel 1 (
    echo [X] Node.js belum terinstall.
    echo     Install via: winget install --id OpenJS.NodeJS.LTS -e
    echo     Atau download dari https://nodejs.org/
    pause
    exit /b 1
)
echo [OK] Node.js ditemukan.
node --version
echo.

REM --- Tentukan folder tujuan ---
set "DEST=%USERPROFILE%\Desktop\aplikasi-pelayanan-desa"

REM --- Jika folder belum ada: clone dari GitHub ---
if not exist "%DEST%" (
    echo [1/5] Cloning repository ke Desktop...
    cd /d "%USERPROFILE%\Desktop"
    git clone https://github.com/hermantia130804-ctrl/aplikasi-pelayanan-desa.git
    if errorlevel 1 (
        echo [X] Clone gagal. Cek koneksi internet.
        pause
        exit /b 1
    )
) else (
    echo [1/5] Folder sudah ada. Mengambil update terbaru...
    cd /d "%DEST%"
    git pull origin main
)
echo.

REM --- Masuk ke folder aplikasi ---
cd /d "%DEST%"

REM --- Cek file .env ---
if not exist ".env" (
    echo [2/5] File .env belum ada.
    echo     Buat file .env di dalam folder ini, isi DATABASE_URL dari Neon:
    echo       https://console.neon.tech/app/projects/wild-rice-18985594
    echo.
    echo     Contoh isi .env:
    echo       DATABASE_URL="postgresql://neondb_owner:PASSWORD@HOST-pooler.neon.tech/neondb?sslmode=require"
    echo.
    echo     Setelah file .env dibuat, jalankan ulang script ini.
    pause
    exit /b 1
)
echo [OK] File .env ditemukan.
echo.

REM --- Install dependencies ---
echo [3/5] Menginstall dependencies npm...
call npm install
if errorlevel 1 (
    echo [X] npm install gagal.
    pause
    exit /b 1
)
echo.

REM --- Push skema ke database Neon ---
echo [4/5] Push skema Prisma ke database Neon...
call npx prisma db push
if errorlevel 1 (
    echo [X] prisma db push gagal. Cek nilai DATABASE_URL di file .env.
    pause
    exit /b 1
)
echo.

REM --- Generate Prisma Client ---
echo [5/5] Generate Prisma Client...
call npx prisma generate
echo.

echo ==========================================================
echo   SETUP SELESAI!
echo ==========================================================
echo.
echo Untuk menjalankan aplikasi:
echo   cd "%DEST%"
echo   npm run dev
echo.
echo Lalu buka browser ke http://localhost:3000
echo.
pause
