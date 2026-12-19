#!/usr/bin/env bash
set -e

echo "============================================================"
echo "  SAFETICKET - SECURE TICKET RESALE PLATFORM (FULL-STACK)"
echo "============================================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed. Download LTS from https://nodejs.org"
  exit 1
fi

if [ ! -f "backend/.env" ]; then
  cp backend/.env.example backend/.env
  echo "[ACTION REQUIRED] Created backend/.env."
  echo "Please edit backend/.env to set DB_PASSWORD=your_mysql_password, then run ./START_MAC_LINUX.sh again."
  exit 0
fi

if [ ! -f "frontend/.env" ]; then
  cp frontend/.env.example frontend/.env
fi

if [ ! -d "backend/node_modules" ]; then
  echo "[1/4] Installing backend dependencies..."
  (cd backend && npm install)
fi

if [ ! -d "frontend/node_modules" ]; then
  echo "[2/4] Installing frontend dependencies..."
  (cd frontend && npm install)
fi

echo "[3/4] Initializing MySQL database & sample data..."
(cd backend && npm run seed)

echo "[4/4] Starting Backend (http://localhost:5000) and Frontend (http://localhost:5173)..."
(cd backend && npm run dev) &
BACK_PID=$!
sleep 2
(cd frontend && npm run dev) &
FRONT_PID=$!

trap "kill $BACK_PID $FRONT_PID 2>/dev/null" EXIT
echo "Open http://localhost:5173 in your browser. Press Ctrl+C to stop both servers."
wait
