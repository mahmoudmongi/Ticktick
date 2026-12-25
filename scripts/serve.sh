#!/usr/bin/env bash
# Runs the built app on 12000 (work-1) and the dev server on 12001 (work-2).
set -u
cd "$(dirname "$0")/.."
mkdir -p .logs
if [ ! -d dist ]; then npm run build >> .logs/build.log 2>&1 || exit 1; fi
pkill -f "vite preview --port 12000" 2>/dev/null
pkill -f "vite --port 12001" 2>/dev/null
nohup npx vite preview --port 12000 --strictPort > .logs/preview.log 2>&1 &
nohup npx vite --port 12001 --strictPort > .logs/dev.log 2>&1 &
sleep 4
curl -s -o /dev/null -w "12000:%{http_code} " http://127.0.0.1:12000/ || true
curl -s -o /dev/null -w "12001:%{http_code}\n" http://127.0.0.1:12001/ || true
