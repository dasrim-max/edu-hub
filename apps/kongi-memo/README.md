# 콩이 메모 (`/kongi-memo/`)

폰에서 한 줄 적으면 PC 할 일 콩이에 들어가는 쌤허브 앱(교사 개인용, 업무). 쌤허브 포털 저장소 안의 앱.

- 앱 버전: **v1.0** (`js/app.js` 의 `APP_VERSION`) · 쌤허브 공통 규칙 기준 날짜: **2026-12-12**
- 규칙·API·잠그기: `docs/콩이-동기화-서버.md` · 설계: `tools/kongi/폰메모함-동기화-설계.md`

| 파일 | 하는 일 |
|---|---|
| `index.html`, `css/kongi-memo.css` | 화면(폰: 한 줄 넣기·내 할 일 / PC: 폰 연결 QR·연결된 기기) |
| `js/app.js` | 화면 고르기·연결·넣기·받기·완료 체크·모아 보내기·설치 안내 |
| `js/api.js` | 서버 함수 `kongi-sync` 부르기 |
| `js/kcrypto.js` | 잠그기(AES-GCM, 복구 코드 → 열쇠). PC 콩이도 같은 파일을 쓴다. 시험 `node apps/kongi-memo/js/kcrypto.test.mjs` |
| `js/quick.mjs`, `js/deadline.mjs` | 빌드 때 `tools/kongi/` 에서 복사(한 줄 읽기 원본은 콩이 쪽) |
| `manifest.webmanifest`, `sw.js`, `img/` | 웹앱 설치(아이콘 192·180·512·maskable), 화면 파일 저장, 앱 카드 첫 화면 사진 `img/shot.png`(600×800) |

로컬 확인: `node scripts/build-site.mjs && node scripts/serve.mjs` → `http://localhost:8080/kongi-memo/?view=phone`(폰 화면), `?view=pc`(PC 화면). 서버 함수는 실제 DB 적용·배포 뒤에 동작한다.
