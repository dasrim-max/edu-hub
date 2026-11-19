# edu-hub (쌤허브) 작업 규칙

## UI 규칙

- UI 파일은 `packages/shared/ui/` 에 있다(사이트 주소 `/shared/ui/`). 화면을 만들거나 고치기 전에 `packages/shared/ui/DESIGN.md` 를 먼저 읽는다. 사용법은 `packages/shared/ui/README.md`.
  - 공통 CSS·JS·이미지(`css/`, `js/theme.js`·`ui.js`·`idle.js`, `img/`)는 포털과 모든 앱이 `/shared/ui/…` 로 불러온다.
  - `packages/shared/ui/*.html` 과 화면별 JS 는 디자인 시안(원본)이다. 실제 포털 화면은 `apps/portal/*.html` 이고, 실제 데이터 연결은 `apps/portal/js/` 의 ES 모듈이 맡는다.
- 모든 화면은 `<head>` 에서 `js/theme.js` 를 CSS 보다 먼저 불러오고, CSS 는 `tokens.css` → `components.css` → 화면 CSS 순서로 불러온다. 글꼴은 Pretendard(jsDelivr 고정 버전) + Google Fonts(Do Hyeon, Silkscreen).
- 색·글꼴·간격·모서리는 `packages/shared/ui/css/tokens.css` 의 `--ss-*` 변수만 쓴다(배경 위 글자는 `--ss-on-bg`). 새 색이나 새 글꼴을 만들지 않는다.
- 버튼, 입력, 알림, 패널, 모달, 배지는 `packages/shared/ui/css/components.css` 의 `ss-` 클래스를 쓴다.
  필요한 컴포넌트가 없으면 components.css 에 추가하고(규칙은 `:where()` 로 감싼다) README 표에 적는다.
- 인라인 스타일을 쓰지 않는다. 동작은 `data-ss-*` 속성으로 `packages/shared/ui/js/ui.js` 에 연결한다.
- 홈 앱 목록 방식은 `<html data-ss-home="quick|tiles|shelf">` (기본 quick, `applist.js`).
- 화면 색상은 `<html data-ss-palette="a|b|d|e|f">` (기본 c), 앱 스타일은 앱 최상위 요소의 `data-app-style="번호"`.
- 학생 화면과 앱 창에는 쌤허브 메뉴와 캐릭터를 넣지 않는다. 학생 화면은 글자 20px 이상, 터치 영역 52px 이상, 한 화면에 하나만.
- 화면 문구는 DESIGN.md 의 용어표를 그대로 쓴다(수업 흐름, 수업 종료, 진행 중, 활동, 학생 초대, 참여 코드).
- 빈 상태, 불러오는 중, 오류 상태를 빠뜨리지 않는다. 휴대폰(≤720px)에서 확인한다.
- 시안 확인용 DEMO 상자(`css/demo.css`, `[data-demo]`, "시안 확인용" 표시 코드)는 배포 전에 지운다.
- 학생 화면과 모든 앱의 학생 화면은 자동 로그아웃 경고(공통 팝업)를 쓴다. 일반 스크립트 화면은 `packages/shared/ui/js/idle.js`(SSIdle),
  ES 모듈 화면(포털·앱)은 `/shared/idle.js` 의 `startIdleLogout`(같은 구성·문구, 틀 안 앱의 조작과 여러 탭도 함께 봄). 학생 초대 창은 `/shared/invite.js` 의 `openInvite`.
- 앱 화면은 `initHub({ appSlug })` 로 관리자 앱 등록 표의 스타일 번호를 `<html data-app-style>` 에 넣는다. 앱 CSS 의 요소 선택자(input, label 등)는 앱 본문 안으로 좁혀 공통 팝업을 건드리지 않게 한다.
- 앱 목록에서 앱을 누르면: 수업 흐름에 들어 있는 앱은 그 흐름으로 이동(여러 개면 고르기 + "앱만 따로 열기"), 없는 앱은 단독 실행(새 탭). 모든 앱은 수업 흐름 없이도 단독으로 실행할 수 있어야 한다.
- 교사가 입력한 글(제목, 학생 이름 등)은 `textContent` 로만 넣는다(`innerHTML` 에 넣지 않는다).
