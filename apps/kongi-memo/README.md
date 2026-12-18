# 콩이 메모 (`/kongi-memo/`)

**할 일 콩이(PC 프로그램) 연동용 앱.** 폰에서 한 줄 적으면 PC 할 일 콩이에 들어가고, 🎤 음성·긴 입력도 제목 + 세부(📝 메모·📋 단계)로 나눠 보내고, PC 콩이의 할 일을 폰에서 보고 완료 체크하고 고치기·지우기도 한다(v1.8, PC 로 가는 중인 메모도 PC 가 받기 전에 고치기·지우기 v1.8.2, 단계가 있는 할 일은 단계마다 체크, 펼친 곳은 PC 콩이와 같은 차례, 자료 제출 체크는 PC 에서만 — 폰은 안내, 교사 개인용, 업무). **휴대폰·태블릿 전용** — PC 에서 열면 안내만(폰 연결 QR·연결된 기기는 PC 콩이 📱 폰 · 동기화). 화면 모양은 PC 할 일 콩이 목록과 같게(분류 탭·상태 칸·＋ 한 줄 넣기·줄 카드). 쌤허브 포털 저장소 안의 앱.

- 앱 버전: **v1.9** (`js/app.js` 의 `APP_VERSION`) · 쌤허브 공통 규칙 기준 날짜: **2026-12-18**(12-14 뒤 공통 변경은 이 앱에 할 일 없음)
- **v1.9** (2026-12-18): 📅 달력 — 목록 위 이번 주 띠(옆으로 밀면 다른 주, 날짜를 누르면 그날 할 일만) + 분류 탭 옆 [☰ | 📅] 작은 월 달력(색 점 + 그날 할 일). 날짜를 고른 채 날짜 없이 적으면 그 날로 들어감. 단계는 단계 날짜마다 "몇 번째 단계"(PC 콩이 0.6.8 달력과 같게)
- 규칙·API·잠그기: `docs/콩이-동기화-서버.md` · 설계: `tools/kongi/폰메모함-동기화-설계.md`

| 파일 | 하는 일 |
|---|---|
| `index.html`, `css/kongi-memo.css` | 화면(연결 전: QR 찍기·복구 코드 / 폰·태블릿: 분류 탭·상태 칸·한 줄 넣기·내 할 일 / PC: 안내만) |
| `js/app.js` | 화면 고르기·연결(앱 안 QR 찍기·복구 코드)·넣기·받기(열려 있으면 1분마다)·완료 체크(단계별)·고치기·지우기(v1.8)·모아 보내기·설치 안내(연결 직후 카드) |
| `js/vendor/jsqr.min.js` | 앱 안 QR 읽기(jsQR 1.4.0, Apache-2.0, `jsqr.LICENSE.txt`). `BarcodeDetector` 가 없는 사파리용, [📷 QR 찍기]를 누를 때만 불러옴 |
| `js/api.js` | 서버 함수 `kongi-sync` 부르기 |
| `js/kcrypto.js` | 잠그기(AES-GCM, 복구 코드 → 열쇠). PC 콩이도 같은 파일을 쓴다. 시험 `node apps/kongi-memo/js/kcrypto.test.mjs` |
| `js/quick.mjs`, `js/deadline.mjs` | 빌드 때 `tools/kongi/` 에서 복사(한 줄 읽기 원본은 콩이 쪽) |
| `manifest.webmanifest`, `sw.js`, `img/` | 웹앱 설치(아이콘 192·180·512·maskable), 화면 파일 저장, 앱 카드 첫 화면 사진 `img/shot.png`(600×800) |

로컬 확인: `node scripts/build-site.mjs && node scripts/serve.mjs` → `http://localhost:8080/kongi-memo/?view=phone`(폰 화면), `?view=pc`(PC 안내 화면). 휴대폰·태블릿(아이패드·안드로이드 태블릿 포함)은 폭과 상관없이 폰 화면. 서버 함수는 실제 DB 적용·배포 뒤에 동작한다.

## 아이폰 홈 화면 앱
아이폰은 "홈 화면에 추가"한 앱과 사파리가 저장 공간을 나누지 않아, 사파리에서 받은 열쇠·출입증이 앱에 없다. 홈 화면 앱을 처음 열면 연결 전 화면의 **[📷 QR 찍기]**(앱 안 카메라)로 PC 콩이의 QR 을 한 번 더 찍거나 **[복구 코드 넣기]**(24글자) → 쌤허브 로그인 → 이 기기 출입증. 실제 아이폰에서 홈 화면 앱 안 카카오 로그인이 끝까지 되는지는 기기로 확인해야 한다.

## 여는 중·연결 화면의 콩이 (v1.5)

- 콩이 5마리(컴퓨터 고양이·햄찌·쪽지 유령·달력 고양이·마녀 유령)가 열 때마다 돌아가며 한 마리씩 나온다. 그림은 `img/bots/*.svg`(원본 `tools/kongi/index.html`).
- 여는 중: 무대 안에서 왼쪽↔오른쪽으로 걸어 다님("콩이 메모를 여는 중이에요" → 로그인 뒤 "쌤허브에 연결하는 중이에요"). 연결 화면 카드 위에도 같은 콩이가 살짝 흔들림. 움직임 줄이기 설정이면 가만히 있음.
- 순서는 이 기기에 `hub:local:kongi-memo:bot` 숫자로 기억(`index.html` 안의 짧은 스크립트).
- 캐릭터 사용 규칙: `DESIGN.md` 규칙 6(디자인 v3.0). 운영 교사 확인 2026-12-14("5마리 돌아가며"). 그림 안 색은 SVG 안, 화면 틀은 `--as-*` 만.

## PC 안내 화면의 받기 단추 (v1.3)
- 단추는 늘 공개 저장소 **dasrim-max/kongi-download** 의 최신 릴리스 파일 `releases/latest/download/KongiTodo-Setup.exe`.
- 새 판 올리기: kongi-download → Releases → Draft a new release → 태그 `v0.5.3` → 설치 파일을 **`KongiTodo-Setup.exe` 이름으로** 올림 → Publish. 그다음 쌤허브 관리자 화면 "할 일 콩이 Windows 받기 링크"에 버전과 그 판 링크(`…/releases/download/v0.5.3/KongiTodo-Setup.exe`)를 저장하면 단추에 버전이 보이고 지난 판이 쌓인다.
- 미리 보기 사진 `img/preview-pc.png`(PC 콩이 `tools/kongi` 목록 칸)·`img/preview-memo.png`(휴대폰 콩이 메모). 화면이 크게 바뀌면 **GitHub → Actions → "콩이 미리 보기 사진" → [Run workflow]** 로 다시 찍는다(`scripts/kongi-shots.mjs`, 견본 할 일만 쓰고 서버는 부르지 않음, 달라졌으면 PR 이 만들어짐). 이 컴퓨터에서는 `node scripts/kongi-shots.mjs`.
