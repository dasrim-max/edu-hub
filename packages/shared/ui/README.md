# 쌤허브 UI 묶음 (디자인 토큰 + 공통 컴포넌트 + 전체 화면)

HTML + CSS + 바닐라 JS 만 써요. 프레임워크, 빌드 도구는 필요 없어요.
`pages.html`(화면 목록)을 브라우저로 열면 모든 화면으로 갈 수 있어요.

## 폴더

```
DESIGN.md               디자인 규칙·용어·화면별 결정 사항 (화면을 만들거나 고치기 전에 먼저 읽기)
CLAUDE.snippet.md       기능 레포의 CLAUDE.md 에 붙여 넣을 UI 규칙
pages.html              화면 목록 (검토용)

index.html              첫 화면(로그아웃): 학생 입장 + 교사 로그인
login.html              교사 로그인 (카카오)
verify.html             교사 인증 (학교 메일 → 6자리 코드, 상태 5가지)
home.html               교사 홈: 수업 흐름, 진행 중 띠, 최근 앱, 앱 목록, 내가 만든 활동, 학생 초대 창
flow-edit.html          수업 흐름 만들기·고치기 (flow-edit.html?id=f2 는 고치기 예시)
roster.html             학생 명단: 일괄 등록(CSV 미리보기), 한 명 추가, 수정·삭제, 반 전체 삭제
profile.html            내 정보: 표시 이름, 담임 학년·반, 화면 색상 6가지, 홈 앱 목록 방식 3가지, 탈퇴
admin.html              관리자: 앱 등록 표(스타일 번호 포함), 교사 목록(정상↔정지)
app-window.html         앱 창 예시(보드): 앱 자체 메뉴만, data-app-style 로 스타일 적용
student.html            학생: 코드 → 이전 학생 확인 → 이름 → 수업 중 / 대기·안내 3종 / 자동 로그아웃 경고

css/tokens.css          디자인 토큰(색·글꼴·간격·모서리·그림자) + 팔레트 A~F + 공통 팝업 스킨 변수
css/components.css      공통 컴포넌트 (모든 규칙이 :where() 라서 앱 CSS 가 쉽게 덮어써요)
css/app-styles.css      앱 스타일 20가지 (data-app-style="Q1" … "G9")
css/landing.css         첫 화면 전용
css/auth.css            로그인·교사 인증 전용
css/home.css            교사 홈 전용
css/teacher.css         교사 화면 공통 틀 (수업 흐름 만들기, 학생 명단, 내 정보, 관리자)
css/app-window.css      앱 창 틀 (--as-* 변수 사용)
css/student.css         학생 화면 (휴대폰 세로 기본, 큰 글자·큰 버튼)
css/demo.css            시안 확인용 DEMO 상자 ← 배포 전에 지우기

js/theme.js             교사 개인 설정: 화면 색상(팔레트) + 홈 앱 목록 방식
js/ui.js                탭, 6칸 코드 입력, 모달, 토스트, 복사, 분류 필터, 안내 닫기, 모바일 메뉴
js/idle.js              자동 로그아웃 경고 (20분 무조작 → 1분 전 경고)
js/landing.js           첫 화면: 참여 코드 → student.html 로 이동
js/verify.js            교사 인증 흐름
js/applist.js           교사 홈 앱 목록 3가지 방식(빠른 시작·분류 타일·분류별 선반)
js/home.js              교사 홈 동작(수업 시작·전환·종료·되돌리기, QR 창, 색상 선택)
js/flow.js              수업 흐름 만들기·고치기
js/roster.js            학생 명단
js/profile.js           내 정보
js/admin.js             관리자
js/student.js           학생 화면 흐름

img/characters/         학생 도트 캐릭터 16명 (투명 PNG, student-01~16.png)
img/poses/              동작이 있는 캐릭터 6명
img/props/              소품 7개 (별, 하트, 음표, 연필, 물음표, 시계, 태블릿)
```

HTML 의 `<head>` 에서 `js/theme.js` 를 CSS 보다 먼저 불러오면 색상이 깜빡이지 않아요.

## 1. 화면 색상 (교사가 직접 선택, 6가지)

기본은 C 이끼 녹색이고, 교사가 "내 정보 > 화면 색상"(`profile.html`)에서 6가지 중 고를 수 있어요. 홈의 "화면 색상" 창에서도 같은 선택을 할 수 있어요.

| 분류 | 값 | 이름 |
|---|---|---|
| 어두운 색 | `c` (기본) / `a` / `b` | C 이끼 녹색 · A 먼지 보라 · B 슬레이트 블루 |
| 밝은 색 | `d` / `e` / `f` | D 크림 · E 연민트 · F 연하늘 |

```html
<html lang="ko">                         <!-- C 이끼 녹색 (기본) -->
<html lang="ko" data-ss-palette="d">     <!-- D 크림 (a, b, d, e, f 도 같은 방식) -->
```

`data-ss-palette` 는 `<html>` 뿐 아니라 어느 요소에든 달 수 있고, 그 요소 안쪽만 바뀌어요.

```js
SSTheme.get();      // 'a' ~ 'f'
SSTheme.set('e');   // 바로 적용 + 브라우저에 저장 + 'ss:palette' 이벤트
SSTheme.list;       // ['a','b','c','d','e','f']
```

**개발 때 할 일:** `js/theme.js` 의 `set()` 안에서 선택값을 교사 계정에 저장하는 요청을 보내고,
로그인 직후 서버에서 받은 값을 `SSTheme.set()` 으로 적용하세요. (지금은 이 브라우저에만 저장돼요.)
팔레트는 배경·중립색만 바꾸고, 노랑·분홍과 앱 아이콘 색은 모든 팔레트에서 그대로예요.
밝은 팔레트에서는 배경 바로 위 글자(`--ss-on-bg`)와 점 무늬(`--ss-dot`)가 짙은 색으로 바뀌어요.
배경 위에 직접 놓는 글자나 무늬는 `#fff` 대신 이 변수를 쓰세요.

## 1-2. 홈 앱 목록 방식 (교사가 직접 선택, 3가지)

교사가 "내 정보 > 홈 화면 앱 목록"에서 고르고, 교사 홈의 앱 목록이 그 방식으로 그려져요(`js/applist.js`).

| 값 | 이름 | 모습 |
|---|---|---|
| `quick` (기본) | 빠른 시작 + 순위 목록 | 자주 쓰는 앱 4개를 큰 카드("새 활동 만들기") + 전체 앱을 사용 순위로. "최근 사용한 앱" 칸은 숨겨요(빠른 시작 카드가 그 역할) |
| `tiles` | 분류 타일 + 카드 격자 | 분류 타일을 눌러 거르고, 카드마다 앱 설명. 검색·정렬(자주 쓴 순/이름순/새로 들어온 순) |
| `shelf` | 분류별 선반 | 분류마다 한 줄. **마우스를 좌우로 움직이면 줄이 따라 움직여요**(왼쪽 끝 = 처음, 오른쪽 끝 = 마지막). 터치는 손가락으로 밀고, 키보드는 줄에 초점을 두고 ← → |

앱 목록에서 앱을 누르면:
- **수업 흐름에 들어 있는 앱** → 그 수업 흐름 줄로 이동해 잠깐 강조해요. 여러 수업 흐름에 들어 있으면 어디로 갈지 고르는 창이 뜨고, 그 창에서 "앱만 따로 열기"도 고를 수 있어요.
- **수업 흐름에 없는 앱** → 앱만 단독으로 새 탭에서 실행해요. 수업 흐름에 등록하지 않아도 모든 앱을 쓸 수 있어요.
- 빠른 시작 카드의 **"새 활동 만들기"** 는 항상 단독 실행(주소에 `?mode=new`)이에요.
- 목록에는 "수업 흐름 N개" 또는 "단독 실행"이 함께 보여요. 분류 타일 방식의 카드 버튼은 "수업 흐름" / "열기"로 바뀌어요.

```js
SSTheme.getHome();        // 'quick' | 'tiles' | 'shelf'
SSTheme.setHome('shelf'); // 바로 적용 + 저장 + 'ss:home' 이벤트 → 홈이 다시 그려져요
```

`<html data-ss-home="…">` 로 적용돼요. **개발 때 할 일:** `setHome()` 안에서 계정에 저장하고, 앱 목록 데이터(관리자 앱 등록 표에서 "보임"인 앱)와
교사별 사용 기록(이번 주 사용 횟수)을 `applist.js` 의 `APPS` 자리에 넣으세요. 앱 주소(`url`)는 지금 예시로 app-window.html 이에요. 앱이 들어 있는 수업 흐름은 지금 홈 화면의 수업 흐름 줄에서 찾고(`flowsOf`), 서버 데이터로 바꿔도 돼요. 지금은 예시 앱 8개(⚑ 표시)가 섞여 있어요.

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
| 게임 | G1 하늘 도트 · G2 별밤 · G3 정글 모험 · G4 캔디 팝 · G5 레트로 아케이드 · G6 마법 학교 · G7 우주 정거장 · G8 바닷속 · G9 운동회 |

각 스타일은 `--as-bg, --as-ink, --as-card, --as-acc, --as-on-acc, --as-acc2, --as-on2, --as-bd, --as-bw,
--as-rad, --as-sh, --as-ff, --as-fh` 변수를 정의해요. 앱 CSS 에서 이렇게 쓰세요.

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
| 입력 | `.ss-input`, `.ss-select`, `.ss-label`, `.ss-check`, 6칸 코드 `.ss-code` + `.ss-code__box` |
| 알림 | `.ss-alert` + `--error / --ok / --warn`, 배지 `.ss-badge` + `--live / --teacher / --admin / --on / --off / --expired` |
| 탐색 | 알약 탭 `.ss-pills > .ss-pill`, 상단 바 `.ss-topbar`(전체형) / `.ss-topbar--app`(앱 최소형), 진행 중 띠 `.ss-strip` |
| 아이콘 | `.ss-icon[data-c="1..10"]` + `--md(40) / --sm(36) / --xs(34)`, 기본 72px. 색 10가지는 모든 팔레트에서 같은 진한 색 |
| 화면 색상 선택 | `.ss-palopt`(카드 6장, 어두운 3 + 밝은 3) + `SSTheme.set()` |
| 목록 | `.ss-panel`, `.ss-row`, `.ss-table`, `.ss-empty`, `.ss-skeleton` |
| 팝업 | `.ss-scrim > .ss-modal`, 토스트 `SSUI.toast()` |
| 마우스 반응 | 버튼·탭·아이콘·카드에 마우스를 올리면 0.4초 살짝 떨림 (`ss-wiggle` / 넓은 요소 `ss-jiggle`). 새 클릭 요소는 components.css 맨 아래 목록에 클래스를 추가해요 |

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
- Pretendard 는 모든 화면의 `<head>` 에서 jsDelivr 의 고정 버전으로 불러와요: `https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/pretendard-dynamic-subset.css` (Google Fonts 줄 바로 앞). 제목·라벨 글꼴(Do Hyeon, Silkscreen)만 Google Fonts 로 받아요.

### 배포 전에 지울 것 (시안 확인용)

- `css/demo.css`, 각 HTML 의 `<details class="ss-demo" data-demo>` 블록
- JS 안의 "시안 확인용" 표시가 붙은 부분 (verify.js, flow.js, student.js 의 DEMO 버튼 처리, app-window.html 맨 아래 스크립트)
- `pages.html` (검토용 목록)

## 7. 캐릭터

학생 캐릭터와 소품은 장식이에요. 학생 화면과 앱 창에는 넣지 않고, 첫 화면과 교사 홈에만 넣어요
(`.ss-peek`, `.ss-greeter`, `.ss-prop`, `.ss-buddy`). 지워도 레이아웃은 그대로예요.
이미지는 투명 PNG 이고, 크게 키우면 도트가 부드럽게 번져요(원본이 작아요). 100~170px 크기를 권장해요.
