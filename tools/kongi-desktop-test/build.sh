#!/bin/sh
# 리눅스에서 빌드: apt-get install mono-mcs nsis libmono-system-windows-forms4.0-cil python3-pil
set -e
cd "$(dirname "$0")"
mkdir -p out
python3 make_icon.py
mcs -target:winexe -platform:anycpu -optimize+ -codepage:utf8 -win32icon:kongi.ico \
  -r:System.Windows.Forms.dll -r:System.Drawing.dll -out:KongiTest.exe KongiTest.cs
makensis -V2 installer.nsi
cp KongiTest.exe kongi.ico out/ && mv KongiTest-Setup.exe out/
(cd out && rm -f KongiTest-portable.zip && mkdir -p z && cp KongiTest.exe kongi.ico z/ && cd z && zip -q ../KongiTest-portable.zip * && cd .. && rm -r z)
rm -f KongiTest.exe
ls -la out
