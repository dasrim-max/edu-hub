; 할 일 콩이 설치 파일 — 관리자 권한 없이 %LOCALAPPDATA%\Programs\KongiTodo 에 설치
; (tools/kongi-desktop-test 에서 학교 PC 설치를 확인한 방식과 같음). build.sh 가 부른다.
Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!ifndef VERSION
  !define VERSION "0.1.0"
!endif
Name "할 일 콩이"
Caption "할 일 콩이 ${VERSION} 설치"   ; 창 제목에 판 번호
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
; 설치 첫 화면·끝 화면 왼쪽 그림: 기본 봇 '강낭콩 콩이'(scripts/make-installer-art.cjs 로 만듦)
!define MUI_WELCOMEFINISHPAGE_BITMAP "build\installer-side.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "build\installer-side.bmp"
!define MUI_WELCOMEPAGE_TITLE "할 일 콩이 ${VERSION} 설치"
!define MUI_WELCOMEPAGE_TEXT "선생님 화면 위에서 할 일을 챙겨 주는 콩이를 설치해요.$\r$\n$\r$\n· 관리자 권한 없이 이 사용자에게만 설치돼요.$\r$\n· 할 일과 학급 명단은 이 컴퓨터에만 저장돼요.$\r$\n· 전에 쓰던 콩이가 켜져 있으면 잠깐 끄고 새 판으로 바꿔요(할 일은 그대로).$\r$\n$\r$\n[다음]을 누르면 설치를 시작해요."
!define MUI_FINISHPAGE_TITLE "할 일 콩이 ${VERSION} 설치가 끝났어요"
!define MUI_FINISHPAGE_TEXT "바탕 화면과 시작 메뉴에 '할 일 콩이'가 생겼어요.$\r$\n콩이를 오른쪽 클릭하거나 작업 표시줄 알림 영역의 콩이 아이콘에서 설정을 열 수 있어요."
!define MUI_FINISHPAGE_RUN "$INSTDIR\KongiTodo.exe"
!define MUI_FINISHPAGE_RUN_TEXT "할 일 콩이 바로 켜기"
!insertmacro MUI_PAGE_WELCOME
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
  ; 아이콘 파일 이름에 판 번호를 붙인다(0.6.4): 같은 이름(icon.ico)이면 Windows 가 예전 아이콘 그림을 기억해 두고
  ; 바로가기에 계속 보여 줘서, 아이콘을 바꿔도(0.6.3 강낭콩 콩이) 바탕 화면에는 예전 그림이 남았다
  File "/oname=kongi-${VERSION}.ico" "build\icon.ico"
  WriteUninstaller "$INSTDIR\지우기.exe"
  Delete "$SMPROGRAMS\할 일 콩이.lnk"
  Delete "$DESKTOP\할 일 콩이.lnk"
  CreateShortcut "$SMPROGRAMS\할 일 콩이.lnk" "$INSTDIR\KongiTodo.exe" "" "$INSTDIR\kongi-${VERSION}.ico"
  CreateShortcut "$DESKTOP\할 일 콩이.lnk" "$INSTDIR\KongiTodo.exe" "" "$INSTDIR\kongi-${VERSION}.ico"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "할 일 콩이"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "할 일 콩이"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\kongi-${VERSION}.ico"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\지우기.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ; 바탕 화면·탐색기에 아이콘이 바뀌었다고 알려 바로 새 그림으로(SHCNE_ASSOCCHANGED)
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; 자동 업데이트(0.5.9~): 콩이가 /S(조용히)로 부른 설치면 끝난 뒤 콩이를 다시 켠다
  IfSilent 0 +2
    Exec '"$INSTDIR\KongiTodo.exe" --updated'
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
