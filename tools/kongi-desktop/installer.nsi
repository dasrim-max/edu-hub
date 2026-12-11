; 할 일 콩이 설치 파일 — 관리자 권한 없이 %LOCALAPPDATA%\Programs\KongiTodo 에 설치
; (tools/kongi-desktop-test 에서 학교 PC 설치를 확인한 방식과 같음). build.sh 가 부른다.
Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!ifndef VERSION
  !define VERSION "0.1.0"
!endif
Name "할 일 콩이"
OutFile "dist\KongiTodo-Setup-${VERSION}.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\KongiTodo"
BrandingText "할 일 콩이 ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "할 일 콩이"
VIAddVersionKey "FileDescription" "할 일 콩이 설치"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "© 2026 할 일 콩이"
!define MUI_ICON "build\icon.ico"
!define MUI_UNICON "build\icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\KongiTodo.exe"
!define MUI_FINISHPAGE_RUN_TEXT "할 일 콩이 바로 켜기"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\KongiTodo"

Section
  SetShellVarContext current
  ; 켜져 있으면 끄고 새 판으로 바꾼다(할 일은 %APPDATA%\KongiTodo 에 있어 그대로)
  nsExec::Exec 'taskkill /im KongiTodo.exe /f'
  Sleep 800
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "out\win-unpacked\*.*"
  File "build\icon.ico"
  WriteUninstaller "$INSTDIR\지우기.exe"
  CreateShortcut "$SMPROGRAMS\할 일 콩이.lnk" "$INSTDIR\KongiTodo.exe" "" "$INSTDIR\icon.ico"
  CreateShortcut "$DESKTOP\할 일 콩이.lnk" "$INSTDIR\KongiTodo.exe" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "할 일 콩이"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "할 일 콩이"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\지우기.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  nsExec::Exec 'taskkill /im KongiTodo.exe /f'
  Sleep 800
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "KongiTodo"
  DeleteRegKey HKCU "${UNKEY}"
  Delete "$DESKTOP\할 일 콩이.lnk"
  Delete "$SMPROGRAMS\할 일 콩이.lnk"
  ; 할 일(%APPDATA%\KongiTodo)은 남긴다: 다시 깔면 그대로 이어서 쓴다
  RMDir /r "$INSTDIR"
SectionEnd
