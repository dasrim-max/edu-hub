; 콩이 설치 테스트 — 관리자 권한 없이 사용자 폴더에 설치
Unicode true
!include "MUI2.nsh"
Name "콩이 설치 테스트"
OutFile "KongiTest-Setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\KongiTest"
!define MUI_ICON "kongi.ico"
!define MUI_UNICON "kongi.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\KongiTest.exe"
!define MUI_FINISHPAGE_RUN_TEXT "콩이 설치 테스트 바로 실행"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\KongiTest"

Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File "KongiTest.exe"
  File "kongi.ico"
  WriteUninstaller "$INSTDIR\지우기.exe"
  CreateDirectory "$SMPROGRAMS\콩이 설치 테스트"
  CreateShortcut "$SMPROGRAMS\콩이 설치 테스트\콩이 설치 테스트.lnk" "$INSTDIR\KongiTest.exe" "" "$INSTDIR\kongi.ico"
  CreateShortcut "$SMPROGRAMS\콩이 설치 테스트\지우기.lnk" "$INSTDIR\지우기.exe"
  CreateShortcut "$DESKTOP\콩이 설치 테스트.lnk" "$INSTDIR\KongiTest.exe" "" "$INSTDIR\kongi.ico"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "콩이 설치 테스트"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "0.1"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "쌤허브"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\kongi.ico"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\지우기.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  nsExec::Exec 'taskkill /im KongiTest.exe /f'
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "KongiInstallTest"
  DeleteRegKey HKCU "${UNKEY}"
  Delete "$DESKTOP\콩이 설치 테스트.lnk"
  RMDir /r "$SMPROGRAMS\콩이 설치 테스트"
  RMDir /r "$LOCALAPPDATA\KongiTest"
  Delete "$INSTDIR\KongiTest.exe"
  Delete "$INSTDIR\kongi.ico"
  Delete "$INSTDIR\지우기.exe"
  RMDir "$INSTDIR"
SectionEnd
