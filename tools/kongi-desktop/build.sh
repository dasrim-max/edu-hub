#!/bin/sh
# 할 일 콩이 Windows 설치 파일 만들기(리눅스, wine 필요 없음)
#   apt-get install -y nsis   (처음 한 번)
#   npm install               (처음 한 번)
#   ./build.sh                → dist/KongiTodo-Setup-<판>.exe
set -e
cd "$(dirname "$0")"
VERSION=$(node -p "require('./package.json').version")
node scripts/sync.mjs
npx electron-builder --win dir --x64
mkdir -p dist
makensis -V2 -DVERSION="$VERSION" installer.nsi
ls -la dist
