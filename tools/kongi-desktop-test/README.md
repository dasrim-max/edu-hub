# 콩이 설치 테스트 (0.1)

학교 컴퓨터에 **바탕화면 펫 프로그램**을 설치·실행할 수 있는지 확인하는 작은 프로그램이다.
실제 콩이 프로그램을 만들기 전에, 관리자 권한·백신·Windows 보호(SmartScreen)·자동 실행·인터넷 연결이 막히는지 본다.

- 하는 일: 바탕화면 오른쪽 아래에 유령이 떠 있다(항상 위, 끌어서 옮기기). 누르면 확인 결과 창, 오른쪽 단추 메뉴로 자동 실행 켜기·숨기기·끝내기. 트레이 아이콘.
- 확인 항목: 실행, 설치 위치, 관리자 권한, Windows 판, .NET, WebView2, 모니터 수, 내 폴더 저장, 자동 실행 등록, ssamhub.com 연결.
- 깔 것 없음: Windows 10/11 에 들어 있는 .NET Framework 4.x 로 돈다.

## 나눠 주는 두 가지

| 파일 | 설명 |
|---|---|
| `KongiTest-Setup.exe` | 설치 파일. 관리자 권한 없이 `%LOCALAPPDATA%\Programs\KongiTest` 에 설치, 시작 메뉴·바탕화면 바로 가기, "앱 및 기능"에서 지우기 |
| `KongiTest-portable.zip` | 설치 없이 압축을 풀고 `KongiTest.exe` 실행 |

서명하지 않은 프로그램이라 처음 실행할 때 "Windows의 PC 보호" 창이 뜰 수 있다 → "추가 정보" → "실행". 이 창이 뜨는지, 백신이 막는지가 확인할 점이다.

## 빌드 (리눅스)

```bash
apt-get install -y mono-mcs nsis libmono-system-windows-forms4.0-cil python3-pil zip
./build.sh   # out/ 에 만들어짐
```
