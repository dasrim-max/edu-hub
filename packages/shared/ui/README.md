# 쌤허브 UI 묶음 v2.0 (디자인 토큰 + 공통 컴포넌트 + 전체 화면)

> v1.0 (2026-11-20, 수업 흐름 위젯 포함 · 다음 수정부터 v2.0): 쿠키런 글꼴(`css/fonts.css`, `fonts/`), 애플 스타일(`css/skin-apple.css` 를 모든 화면 CSS 맨 뒤에 불러옴), 교사 홈 앱 카드(`ss-appcard`, 첫 화면 사진 + 이름),
> 수업 흐름 탭, 홈 앱 목록 4가지, 화면 색상 6가지(밝은 C·D·E + 어두운 A·B·F), 캐릭터 없음. 디자인 규칙은 `DESIGN.md`.

HTML + CSS + 바닐라 JS 만 써요. 프레임워크, 빌드 도구는 필요 없어요.
여기 화면(*.html)은 디자인 원본이에요. 실제 화면은 `apps/portal/*.html` 이에요.

## 폴더

```
NEXT-DESIGN.md          다음 디자인 세션 안내(v1.0 확정 내용, 다음에 정할 것)
DESIGN.md               디자인 규칙·용어·화면별 결정 사항 (화면을 만들거나 고치기 전에 먼저 읽기)
CLAUDE.snippet.md       기능 레포의 CLAUDE.md 에 붙여 넣을 UI 규칙

index.html              첫 화면(로그아웃): 학생 입장 + 교사 로그인
login.html              교사 로그인 (카카오)
verify.html             교사 인증 (학교 메일 → 6자리 코드, 상태 5가지)
home.html               교사 홈: 앱 PICK([★ 자주 쓰는 앱 | 앱 바구니]), 최근 앱, 앱 목록, 내가 만든 활동, 학생 초대 창, 수업 종료 확인 창, 자주 쓰는 앱 편집 창
flow-edit.html          수업 흐름 만들기·고치기 (flow-edit.html?id=f2 는 고치기 예시)
roster.html             학생 명단: 일괄 등록(CSV 미리보기), 한 명 추가, 수정·삭제, 반 전체 삭제
profile.html            내 정보: 표시 이름, 담임 학년·반, 화면 색상 6가지, 홈 앱 목록 방식 3가지, 탈퇴
admin.html              관리자: 앱 등록 표(스타일 번호 포함), 교사 목록(정상↔정지)
app-window.html         (수업 흐름 위젯 포함) 앱 창 예시(보드): 앱 자체 메뉴만, data-app-style 로 스타일 적용
student.html            학생: 코드 → 이전 학생 확인 → 이름 → 수업 중 / 대기·안내 3종 / 자동 로그아웃 경고

css/tokens.css          디자인 토큰(색·글꼴·간격·모서리·그림자) + 팔레트 A~F + 공통 팝업 스킨 변수
css/components.css      공통 컴포넌트 (모든 규칙이 :where() 라서 앱 CSS 가 쉽게 덮어써요)
css/app-styles.css      앱 스타일 24가지 (data-app-style="Q1" … "G13")
css/landing.css         첫 화면 전용
css/auth.css            로그인·교사 인증 전용
css/home.css            교사 홈 전용
css/teacher.css         교사 화면 공통 틀 (수업 흐름 만들기, 학생 명단, 내 정보, 관리자)
css/guide.css           선생님 그림 안내 (/guide-students.html: 따라 하기 단계(위치 표시·큰 제목·흰 판 + 오른쪽 길잡이 콩이)·색 상자 gd-box·입장 단계 gd-flow·입장 방식 카드 gd-mode·실제 화면 사진·아래 이동 막대)
css/app-window.css      앱 창 틀 (--as-* 변수 사용)
css/student.css         학생 화면 (휴대폰 세로 기본, 큰 글자·큰 버튼 · 입장 화면 배경 .ss-student--stage + 앱 그림 .ss-stu__bg)
css/fonts.css           쿠키런 글꼴(Regular 400 · Bold 700 · Black 900). skin-apple.css 바로 앞에 불러와요
css/skin-apple.css      v1.0 애플 스타일 층(모든 화면에서 맨 뒤에 불러와요). 색 6가지도 여기서 정해요

js/theme.js             교사 개인 설정: 화면 색상(팔레트) + 홈 앱 목록 방식
js/ui.js                탭, 6칸 코드 입력, 모달, 토스트, 복사, 분류 필터, 안내 닫기, 모바일 메뉴
js/idle.js              자동 로그아웃 경고 (20분 무조작 → 1분 전 경고)
js/landing.js           첫 화면: 참여 코드 → student.html 로 이동
js/verify.js            교사 인증 흐름
js/applist.js           교사 홈 앱 목록 4가지 방식(빠른 시작·분류 탭·분류별 선반·분류 목록 진열) + 앱 카드
js/home.js              교사 홈 동작(수업 흐름 탭, 수업 시작·전환·종료·되돌리기, QR 창, 색상 선택)
js/flow.js              수업 흐름 만들기·고치기
js/roster.js            학생 명단
js/profile.js           내 정보
js/admin.js             관리자
js/student.js           학생 화면 흐름

fonts/                  쿠키런 글꼴 파일(woff2 3개)
img/apps/               앱 첫 화면 사진(예시, 세로 3:4 · 600×800px). 앱을 만들면 실제 화면으로 바꿔요
```

HTML 의 `<head>` 에서 `js/theme.js` 를 CSS 보다 먼저 불러오면 색상이 깜빡이지 않아요.

## 1. 화면 색상 (교사가 직접 선택, 6가지)

기본은 C 라이트이고, 교사가 "내 정보 > 화면 색상"(`profile.html`)이나 홈의 "화면 색상" 창에서 고를 수 있어요.

| 분류 | 값 | 이름 |
|---|---|---|
| 밝은 색 | `c` (기본) / `d` / `e` | C 라이트 · D 크림 · E 연민트 |
| 어두운 색 | `a` / `b` / `f` | A 그래파이트 · B 미드나이트 · F 이끼 다크 |

```html
<html lang="ko">                         <!-- C 라이트 (기본) -->
<html lang="ko" data-ss-palette="a">     <!-- A 그래파이트 (b, d, e, f 도 같은 방식) -->
```

```js
SSTheme.get();      // 'a' ~ 'f'
SSTheme.set('e');   // 바로 적용 + 브라우저에 저장 + 'ss:palette' 이벤트
```

색 값은 `css/skin-apple.css` 의 `--ap-*` 변수예요(`--ap-bg, --ap-card, --ap-fill, --ap-text, --ap-text-2, --ap-sep, --ap-accent …`).
기존 `--ss-*` 변수도 이 값으로 연결돼 있어서 화면 CSS 는 그대로 써요. 강조색·상태색·앱 카드는 6가지 모두 같아요.
**개발 때 할 일:** `js/theme.js` 의 `set()` 안에서 선택값을 교사 계정에 저장하고, 로그인 직후 서버 값을 `SSTheme.set()` 으로 적용하세요.

## 1-2. 교사 홈: 수업 흐름 탭 + 앱 카드 + 앱 목록 4가지

**앱 PICK 전환 단추**: 제목 옆 `[data-picktabs]`(`.ss-picktabs`)의 `[data-pick="fav|flows"]` 로 `[data-pick-panel]` 하나만 보여요. 교사가 고르지 않았으면 수업 중에는 앱 바구니, 아니면 자주 쓰는 앱(`.ss-favframe`, `[data-fav-cards]`, 편집은 `[data-fav-edit]` → `#fav-edit`)가 앞. 수업 종료는 `#end-confirm`("전체 앱을 종료합니다") 확인 창을 거쳐요.
**수업 흐름 탭(화면 이름 "앱 PICK")**: 제목 옆 `[data-flow-state]` 에 쉬는 중/진행 중을 `home.js` 가 써 넣어요. `.ss-flow` 가 하나도 없으면 탭과 틀 대신 반투명 자리(`.ss-flowempty`, `[data-flow-empty]`)가 보여요.
`home.html` 의 `.ss-flow`(수업 흐름 하나) 들을 `home.js` 가 읽어 위쪽 탭(`[data-flowtabs]`)을 만들고, 고른 것 하나만 틀(`.ss-flowframe`)에 보여 줘요.
진행 중인 탭에는 분홍 점(`.is-live`). 다른 스크립트에서 탭을 열 때는 `SSHome.selectFlow('f2')`.
활동은 `.ss-flow__cards` 안의 앱 카드(`button.ss-appcard.ss-appcard--flow[data-app][data-shot]`), 지금 활동은 `.is-now`.

**앱 카드** (`components.css`):

```html
<a class="ss-appcard" href="…" data-al-app="설문">
  <span class="ss-appcard__shot"><img src="img/apps/survey.png" alt=""></span>
  <span class="ss-appcard__name">설문</span>
  <span class="ss-appcard__sub">수업 흐름 3개</span>      <!-- 없어도 돼요 -->
</a>
```

크기 `--flow`(78) · 기본(108) · `--lg`(120) · `--plain`(92, 진열형). 사진이 없으면 `ss-appcard__shot--empty`, 새 앱은 `ss-appcard__tag`(NEW), 순서·순위 번호는 `ss-appcard__step`, "● 지금 n명"처럼 강조할 아래 글은 `ss-appcard__sub--live`(분홍 점). 작은 사진은 `ss-thumb`(`--xs`).

**앱 목록 4가지** (`SSTheme.setHome()`, `<html data-ss-home>`, `js/applist.js`):

| 값 | 이름 | 모습 |
|---|---|---|
| `quick` (지금 기본) | 빠른 시작 + 순위 목록 | 인기 앱 카드(쌤허브 교사 전체, 지금 사용 중인 교사 수 → 최근 7일 교사 수 순, 5개까지, 순위 번호 — `SSAppList.set` 의 `now`·`pop`), 새로 등록된 앱 카드(등록한 지 30일 안, 5개까지, NEW — `added`), 전체 앱 순위 목록. "최근 사용한 앱" 칸은 숨겨요 |
| `tiles` | 분류 탭 + 카드 격자 | 위쪽 분류 칩, 카드 옆 앱 설명, 검색·정렬 |
| `shelf` | 분류별 선반 | 분류마다 카드 한 줄. 마우스를 좌우로 움직이면 줄이 따라 움직여요 |
| `catalog` | 분류 목록 + 앱 진열 | 왼쪽 분류 목록 + 오른쪽 사진·이름만("수업 흐름에 있는 앱" / "단독 실행 앱") |

앱을 누르면: 묻지 않고 항상 새 탭에서 단독 실행(수업 흐름과 상관없이). 수업 흐름으로 수업할 때는 앱 PICK 의 앱 카드를 누른다(그 수업 흐름으로 시작·전환). **모든 앱은 수업 흐름 없이도 단독 실행할 수 있어야 한다.**

**개발 때 할 일:** `applist.js` 의 `APPS` 자리에 관리자 앱 등록 데이터(보임 = 켜짐)와 교사별 사용 기록을 넣고, `shot`(첫 화면 사진 주소) 칸을 앱 등록 표에 추가하세요.
수업 흐름·활동은 서버 데이터로 `.ss-flow` 를 그리면 탭은 `home.js` 가 알아서 만들어요.

## 1-3. 수업 흐름 위젯 (앱 창 위, `ss-dock`)

수업 흐름으로 연 앱 창에만 넣어요(단독 실행·학생 화면에는 넣지 않아요). 예시는 `app-window.html`(데모: `?dock=none` 이면 위젯 없음, `&n=1|5|20`, `&state=open|closed|busy|ended`).

```html
<aside class="ss-dock ss-dock--float" data-ss-dock data-state="closed" data-live="true" aria-label="수업 흐름 위젯">
  <div class="ss-dock__edge" data-ss-dock-edge></div>                       <!-- 화면 맨 아래: 마우스를 내리면 펼쳐져요 -->
  <button class="ss-dock__handle" data-ss-dock-toggle aria-expanded="false">…지금 앱 사진 · 지금 ○○ · 2/5…</button>
  <div class="ss-dock__panel">
    <div class="ss-dock__head"> 이름(data-ss-dock-title) · 상태(data-ss-dock-status) · 고정(data-ss-dock-pin) · QR(data-ss-open="#invite") · 수업 종료(data-ss-dock-end) · 접기(data-ss-dock-toggle) </div>
    <div class="ss-dock__cards" data-ss-dock-cards>
      <button class="ss-dock__card is-now" data-ss-dock-card data-app="보드" data-shot="img/apps/board.png" aria-current="true">
        <span class="ss-dock__shot"><img src="img/apps/board.png" alt=""><span class="ss-dock__step">2</span></span><span class="ss-dock__name">보드</span>
      </button> …
    </div>
  </div>
</aside>
```

| 속성 · 이벤트 | 뜻 |
|---|---|
| `data-state="open|closed"` · `data-live="true|false"` · `data-busy` · `data-pinned` | 펼침/접힘 · 진행 중/아님 · 앱 바꾸는 중 · 늘 펼쳐 두기(ui.js 가 바꿔요) |
| `ss:dock-go` (detail: `app, index, restart, done`) | 카드를 눌렀을 때. 여기서 앱을 바꾸고, 오래 걸리면 `e.preventDefault()` 후 다 되면 `e.detail.done()` |
| `ss:dock-end` / `ss:dock-undo` | 수업 종료 / 5초 안에 되돌리기 |

사진이 없는 앱은 `ss-dock__shot--empty`(이모지 + 화면 준비 중). 되돌리기 알림은 body 의 `--dock-h` 로 위젯 위에 떠요.

## 2. 앱 스타일 (앱마다 번호 지정)

앱은 쌤허브와 스타일을 맞추지 않아도 돼요. 대신 앱 최상위 요소에 번호를 지정해요.

```html
<link rel="stylesheet" href="css/app-styles.css">
<div class="my-app" data-app-style="G4"> … </div>
```

번호는 관리자 > 앱 등록 표의 "스타일 번호" 값을 그대로 쓰면 돼요.

| 분류 | 번호 |
|---|---|
| 설문·퀴즈 | Q1 퀴즈쇼 · Q2 시험지 · Q3 연습장 · Q4 깔끔 모던 · Q5 파스텔 노트 |
| 보드·협업 | B1 스티커 메모 · B2 칠판 아이디어 · B3 코르크 게시판 · B4 화이트보드 마커 · B5 블루프린트 · B6 종이 콜라주 |
| 게임 | G1 하늘 도트 · G2 별밤 · G3 정글 모험 · G4 캔디 팝 · G5 레트로 아케이드 · G6 마법 학교 · G7 우주 정거장 · G8 바닷속 · G9 운동회 · G10 양피지 바다 모험 · G11 네이비·골드 항해 · G12 민트·포레스트 섬 · G13 코랄·피치 해변 |

각 스타일은 `--as-bg, --as-ink, --as-card, --as-acc, --as-on-acc, --as-acc2, --as-on2, --as-bd, --as-bw,
--as-rad, --as-sh, --as-ff, --as-fh, --as-danger, --as-on-danger` 변수를 정의해요. **`--as-danger` 는 지우기·위험(×, 삭제 단추)용 빨강 바탕, `--as-on-danger` 는 그 위의 글자·× 색**이에요(스타일마다 카드 위에서 3:1 이상, 글자는 4.5:1 이상으로 맞춰 둠. 밝은 바탕 스타일은 `#d92d20`+흰색, 어두운 바탕 스타일은 밝은 빨강+진한 글자). 스타일 번호가 없을 때(애플 기본)는 쌤허브 빨강(`--ap-red`)이 들어와요. 앱이 빨강을 따로 정하지 않아요:

```css
.my-app__del { background: var(--as-danger); color: var(--as-on-danger); }   /* 카드의 × · 삭제 단추 */
```

그 밖의 변수도 앱 CSS 에서 이렇게 써요.

```css
.my-app            { background: var(--as-bg) var(--as-pat, none); color: var(--as-ink); font-family: var(--as-ff); }
.my-app .primary   { background: var(--as-acc); color: var(--as-on-acc); border: var(--as-bw) solid var(--as-bd); border-radius: var(--as-rad); box-shadow: var(--as-sh); }
```

스타일에 쓰인 글꼴(Black Han Sans, Gaegu, Gowun Batang, Gowun Dodum, Hi Melody, Jua)은 앱에서 Google Fonts 로 불러와야 해요.

## 3. 공통 팝업 (학생 초대 창, 자동 로그아웃 경고)

팝업의 구성과 문구는 고정이고, 스킨만 바뀌어요. 쌤허브 셸에서는 `tokens.css` 의 `--pop-*` 기본값을 쓰고,
`data-app-style` 이 있는 앱에서는 `app-styles.css` 마지막 블록이 `--pop-*` 를 앱 스타일에 연결해 줘요.
앱이 직접 바꾸고 싶으면 `--pop-bg, --pop-ink, --pop-head-bg, --pop-border, --pop-radius, --pop-shadow, --pop-font` 를 덮어쓰면 돼요.

## 4. 공통 컴포넌트 (components.css)

| 분류 | 클래스 |
|---|---|
| 버튼 | `.ss-btn` + `--main / --yellow / --danger / --kakao / --ghost / --sm / --lg`, `disabled` |
| 입력 | `.ss-input`, `.ss-select`, 여러 줄 `.ss-textarea`, `.ss-label`, `.ss-check`, 6칸 코드 `.ss-code` + `.ss-code__box` |
| 사진 넣기 | `.ss-drop` + `__shot`(`.ss-thumb`) / `__body`, 끌어 놓는 중 `.is-over` (관리자 첫 화면 사진: 끌어 놓기 · Ctrl+V · 파일 고르기) |
| 사용량 막대 | `<meter class="ss-meter" min="0" max="100" low="80" high="90" optimum="0">` (80%↑ 주황, 90%↑ 빨강) |
| 앱 이름표 | `.ss-appbadge` + `__name`(링크면 `a`) / `__ver`(작은 배지) / `__acts` / `__btn`(배경 없는 글씨 버튼) — 쌤허브가 띄운 앱 창 왼쪽 위에 배경 없이 글씨만(글자 그림자). `initHub({ appHome: "./" })`면 앱 이름이 첫 화면 링크. 글자 크기는 모든 앱이 같은 `--ss-appbadge-size`(tokens.css, 20px, 좁은 화면 16px). 앱 위쪽 메뉴 글자도 같은 값이고, 메뉴 가운데 높이를 이름표에 맞춤. 앱은 `--ss-appbadge-w`·`--ss-appbadge-h` 자리를 비워 둠, 뜬 화면은 `<html data-ss-appbadge>`(쌤허브가 띄운 창이면 `theme.js` 가 처음부터 붙임). 앱 화면에는 앱 이름을 따로 넣지 않음 |
| 서비스 버전 배지 | `<span class="ss-badge ss-topbar__ver" data-service-version>` — "쌤허브" 글씨 옆 `v2.5`(값은 `/shared/config.js` 의 `SERVICE_VERSION`) |
| 이모지 고르기 | `.ss-emoji > button` (지금 고른 것 `aria-pressed="true"`, 비우기 `.ss-emoji__none`) — 관리자 앱 아이콘 |
| 알림 | `.ss-alert` + `--error / --ok / --warn`, 배지 `.ss-badge` + `--live / --teacher / --admin / --on / --off / --expired` |
| 탐색 | 알약 탭 `.ss-pills > .ss-pill`, 상단 바 `.ss-topbar`(전체형) / `.ss-topbar--app`(앱 최소형), 진행 중 띠 `.ss-strip` |
| 수업 흐름 위젯 | `.ss-dock.ss-dock--float` + `__handle / __panel / __head / __cards / __card / __shot / __step / __name / __btn`, 동작 `data-ss-dock`(ui.js) |
| 앱 카드 | `.ss-appcard` + `__shot / __name / __sub / __step / __tag`, `--flow / --lg / --plain / --add`, 작은 사진 `.ss-thumb` |
| 아이콘 | `.ss-icon[data-c="1..10"]` (첫 화면, 관리자 표, 수업 흐름 만들기에 남아 있음) |
| 화면 색상 선택 | `.ss-palopt`(카드 6장, 밝은 3 + 어두운 3) + `SSTheme.set()`, 홈 앱 목록 방식 `.ss-layopt`(4장) |
| 목록 | `.ss-panel`, `.ss-row`, `.ss-table`, `.ss-empty`, `.ss-skeleton` |
| 팝업 | `.ss-scrim > .ss-modal`, 토스트 `SSUI.toast()`. 앱은 직접 만들지 않고 `/shared/dialog.js` 의 `ask`·`openModal`·`openDrawer` 를 부른다(옆 창 `.ss-scrim--drawer > .ss-drawer` — 오른쪽에서 미끄러져 나옴, 넓게 `.ss-drawer--wide`(560px), 바탕 반투명 `.ss-drawer--see`(90% + 뒤 1px 흐리게, 넓은 화면은 둘레 12px 띄움·왼쪽 그림자), 뒤 화면을 그대로 누르는 `.ss-scrim--modeless`; `openDrawer({ wide, see, modeless })`, 학생용 큰 글자 `.ss-modal--large`, 안 글 `.ss-modal__text`) |
| 상태 상자 | 불러오는 중 `.ss-loading` + `.ss-spinner`, 오류 `.ss-alert--error.ss-errbox`(+ 다시 시도), 빈 상태 `.ss-empty` — `/shared/dialog.js` 의 `loadingBox`·`errorBox`·`emptyBox` |
| 앱 카드 빼기(×) | `.ss-appcard__del`(앱 카드 오른쪽 위 빨간 ×). 카드가 단추라 카드와 ×를 `.ss-appcard-wrap`(home.css) 안에 나란히 둔다. 마우스를 올리거나 포커스하면 보이고 터치 기기에서는 늘 보임 — 앱 PICK 수업 흐름에서 앱 빼기 |
| 앱 요청 게시판 | 화면 CSS `css/request.css`(`.ss-req` + `__starts·__start`(요청 단추 3개) / `__nav·__tabs·__tab·__sub·__subpills·__find`(2단 탭) / `__boards·__sec / __grid / __card / __head·__app / __meta / __title / __feats / __goalbar / __left / __vote(--wide)·__status / __own / __form·__footrow / __apppick·__picked`, 개발 반영 `.is-done`) — 실제 화면 `/requests.html`, 시안 `request-b3.html`(지난 시안 `request-b.html`·`request-b2.html`) |
| 할 일 콩이 연결 화면 | 화면 CSS `css/auth.css` 의 `.ss-kl`(`__device` 연결할 기기 이름, `__notes` 짧은 안내) — `/kongi-link.html`(PC 콩이 [쌤허브 연결]) |
| 할 일 콩이 그룹 초대 화면 | `css/auth.css` 의 `.ss-kl` + `.ss-kg__code`(그룹 코드 크게, 눌러서 고르기) — `/kongi-group.html#g=<코드>`(서버를 부르지 않음) |
| 개인정보 동의 상자 | `.ss-consent`(`__list` 목적·항목·보유 기간, `__note`, `__check` 필수 체크, 빠졌을 때 `.is-missing`) — `/shared/privacy.js` 의 `consentBox()` 로 만든다(문구는 그 파일 한 곳). 동의 화면(`/consent.html`, 처음 가입·처리방침이 바뀐 교사)에서만 |
| 긴 글 문서 | `.ss-doc`(제목·조항 `h2`·표 `ss-table`·목차 `__toc`·시행일 `__meta`, 작성 필요 표시 `__todo`) — 개인정보처리방침(`/privacy.html`) |
| 학생 초대 QR | `.ss-invite`(`__main`·`__opts`·`__link`·`__coderow`·`__hint`, QR `__qr` 250px, 끈 상태 `.is-off`, 글이 많은 큰 QR `.ss-invite__qr--big` 440px — 교실 태블릿에 실명 넣기, 가운데 맞춘 QR 상자 `.ss-qrcenter`(+ 굵은 안내 `__note`), 학급으로 입장 안내 + [QR 새로 만들기] `.ss-invite__classnote`) — `/shared/invite.js` 의 `openInvite`·`qrSvg` |
| 학생 고르기 화면 | `.ss-pick`(제목 `__title`, 안내 `__text`, 목록 `__list`, 항목 `__item`) — `/shared/pick.js` 의 `pickContent` (글자 20px 이상·터치 52px 이상) |
| 문제 글자·답 입력칸 | `.ss-qtext`(문제 글자, 쌓은 분수 `.ss-frac` + `__w`·`__nd`·`__bar`), `.ss-ans`(칸 줄 `__row`, 칸 `__box`(자연수 칸 `--opt`, 지금 칸 `.is-on`), 분수 칸 `__frac`, 단위 `__unit`, 안내 `__hint`, 숫자판 `__pad`·`__key`(`--go` 확인, `--sm`); 단답 글자 칸 `__text` + 확인 단추 `__send`(문제 꾸러미); 객관식 `--choice` + 보기 칸 `__choices`(`--3` 3열, `--list` 1열)·보기 단추 `__choice`(번호 `__num`, 글자 `__ctext`, 고른 것 `.is-pick`, 정답 `.is-right` 강조색, 틀림 `.is-wrong` `--as-danger`)) ; 도형 그림 `.ss-fig`(`__shape`(`--top`·`--side`), `__line`, `__dash` 높이·대각선, `__mark` 직각, `__arc` 각, `__dot`, `__text`(`--ask` 구할 것 □, `--sm` 작은 글자, `--end`·`--start` 정렬), `__grid` 그래프 눈금선) — `/shared/quiz-figure.js`, `/shared/quiz-answer.js` 의 `renderQuestion`·`mountAnswer`. 학생 화면 규칙(글자 20px 이상·단추 52px 이상), 색은 `--as-*` |
| 문제 범위 고르기 | `.ss-quiz`(문제 종류 `__modes`([수학 자동 문제 | 내 문제 세트], `sb` 를 줄 때), 학년 단추 `__grades`·`__grade[aria-pressed]`, 교과서 이름 `__pub`, 출판사·성취기준 고르기 `__pubs`("기준")·`__pubbtn[aria-pressed]`, 목록 `__list`·`__sem.is-open`·`__semhead`(학기 머리, 단원 머리 `__unithead` 와 같은 모양, 펼치기 `__tog`, 학기가 하나면 `__semname`), 단원 `__unit.is-open`·`__unithead`·`__tog`·`__draft`, 차시 `__lessons`·`__lesson`(미리 보기 단추가 있으면 `__lrow` 안에 `__lesson` + `__eye[aria-pressed]`), 한 줄 요약 `__foot`·`__sum`(빈 상태 `.is-empty`)·`__ex`, 한 학년만 안내 `__notice`) — `/shared/quiz-picker.js` 의 `mountQuizPicker`. 색은 `--as-*`(없으면 `--ss-*`), 게임 앱 설정 패널(480~640px) 안, 높이 520px 넘으면 목록만 스크롤 고르기 칸이 520px 이상이면 단원 2열(컨테이너 쿼리 `ss-quiz`, 펼친 단원·학기 줄은 한 줄 전체), 좁으면 1열. 문제 미리 보기(옆 창 안) `.ss-quizpv`(`__bar`, 카드 `__cards`·`__q`(불투명), 보기 `__opts`·`__opt`, 정답 `__ans[hidden]`), 옆 창 폭 440px 이상이면 카드 2열 |
| 단계 안내·연결 코드 | `.ss-steps`(번호 붙은 차례 안내 `<ol>`), `.ss-code-in`(코드 8글자 넣는 큰 칸, `.ss-input` 과 함께)·`.ss-code-err`(비면 숨김) — `/shared/install.js` 의 홈 화면 추가 안내·`askLinkCode` |
| 앱 사용량 한도 | 학생 막힘 화면 `.ss-quota`(`__card`·`__ic`·`__title` 28px·`__text` 22px, 화면 가운데) — `showQuotaScreen`, 교사 알림 띠 `.ss-quota-strip`(맨 위 붙음, 이름표 자리 비움, 닫기) — `mountQuotaStrip` (`/shared/quota.js`). 관리자 화면 칸은 `teacher.css` 의 `.ss-quota-*` |
| 마우스 반응 | 애플 방식: 카드는 살짝 떠오르고 버튼은 살짝 어두워져요(`skin-apple.css` 맨 아래). 흔들림은 쓰지 않아요 |

## 5. 동작 (ui.js)

`data-ss-*` 속성으로 켜요.

| 속성 | 하는 일 |
|---|---|
| `data-ss-tabs` | 탭 전환 (`role="tab"` + `aria-controls`) |
| `data-ss-code` | 6칸 코드 입력 (`="digits"` 이면 숫자만). `data-ss-code-custom` 이 있으면 기본 안내 대신 `ss:code` 이벤트(detail.value)를 보내요 |
| `data-ss-dismissible` + `data-ss-dismiss` | 안내 닫기 |
| `data-ss-filter="#id"` + `data-cat` / `data-name` | 분류 탭과 검색으로 항목 걸러내기 |
| `data-ss-open="#id"` / `data-ss-close` | 모달 열기·닫기 (Esc 도 닫아요) |
| `data-ss-copy="#id"` | 복사 (복사가 막히면 글을 선택해 줘요) |
| `data-ss-fakeqr` | QR 자리 표시 그림 (실제 QR 라이브러리로 교체) |
| `.ss-topbar__menu-btn` | 720px 미만에서 상단 메뉴 ☰ 열고 닫기 |
| `data-ss-dock` | 수업 흐름 위젯: 펼치기·접기·고정, 카드 ←→/Enter, 앱 바꾸기, 수업 종료 + 되돌리기 (README 1-3) |

자바스크립트로 쓰는 것: `SSUI.toast(문구, {action, onAction, timeout})`, `SSUI.openModal(el)`, `SSUI.closeModal(el)`, `SSUI.resetCode(form)`.

### 자동 로그아웃 경고 (idle.js)

```js
SSIdle.start({ idleMs: 20*60*1000, warnMs: 60*1000, onLogout: function () { /* 입장 화면으로 */ } });
SSIdle.stop();        // 결과만 보는 화면처럼 경고가 필요 없을 때
```

경고 창은 공통 팝업이라 구성·문구는 고정이고, `--pop-*`(앱 스타일)로 색·모서리·글꼴만 바뀌어요. 모든 앱의 학생 화면에서 같은 파일을 쓰세요.

ES 모듈로 된 화면(쌤허브 포털·앱)은 `/shared/idle.js` 의 `startIdleLogout()` 이 같은 경고 창을 그려요(틀 안 앱의 조작과 여러 탭도 함께 봐요).
학생 초대 창은 `/shared/invite.js` 의 `openInvite(hub, { appSlug, contentId, title })` 가 그려요(입장 링크·실제 QR·참여 코드). 디자인 CSS 를 불러오지 않은 앱에서도 필요한 CSS 를 스스로 불러와요.

## 6. 지금은 시안 수준이라, 개발 때 연결할 곳

화면마다 JS 파일 안에 **"개발 시"** 주석으로 자리를 표시해 두었어요. 예시 데이터는 각 JS 맨 위에 모여 있어요.

| 화면 | 연결할 것 |
|---|---|
| 첫 화면·로그인 | 카카오 로그인 주소, 처음 로그인이면 verify.html / 인증을 마쳤으면 home.html |
| 교사 인증 | 인증코드 메일 보내기, 코드 확인, 시도 횟수·10분 제한 (시안 코드 123456) |
| 교사 홈 | 수업 흐름·활동·앱 목록 데이터, 앱 창 열기, 학생 화면 전환, 수업 종료·되돌리기, 학생 초대 링크·코드·QR |
| 수업 흐름 | 내가 만든 활동 목록, 저장 |
| 학생 명단 | 목록, 추가·수정·삭제, 일괄 등록(엑셀 읽기는 서버나 라이브러리로), 양식 파일 |
| 내 정보 | 기본 정보 저장, 화면 색상을 계정에 저장(`theme.js`의 `set()`), 탈퇴 |
| 관리자 | 앱 등록 저장, 교사 상태 변경, 관리자만 들어오게 막기 |
| 학생 | 코드 확인, 명단 확인, 이 기기에 이전 학생 기억, 수업 상태를 실시간으로 받기(시작·전환·종료) |

- QR 은 모양만 흉내 낸 그림이에요. 입장 링크로 실제 QR 을 만들어 넣으세요.
- 글꼴은 쿠키런(`fonts/`)이에요. 서비스에 쓰기 전에 데브시스터즈 쿠키런 글꼴 사용 조건을 확인하세요. 쿠키런이 안 불러와지면 Pretendard → Noto Sans KR 로 보여요.

### 시안 확인용 요소

DEMO 상자(`css/demo.css`, `[data-demo]` 블록), JS 의 "시안 확인용" 부분, `pages.html` 은 배포 전에 지웠어요. 새 시안을 넣을 때도 배포 전에 지워 주세요.

## 7. 캐릭터

v1.0 에서는 캐릭터를 넣지 않아요. 원본 이미지(학생 16 · 동작 6 · 소품 7)는 디자인 시스템 페이지에 보관돼 있고,
추후 애니메이션·영상·동작과 함께 어울리는 방식을 정할 때 다시 넣어요. `landing.css`, `home.css` 에 남은 `.ss-peek`, `.ss-buddy` 등은 요소가 없어서 쓰이지 않아요.
