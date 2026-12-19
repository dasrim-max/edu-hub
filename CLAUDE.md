# edu-hub (쌤허브) 작업 규칙

## UI 규칙 (쌤허브 디자인 v3.0)

- UI 파일은 `packages/shared/ui/` 에 있다(사이트 주소 `/shared/ui/`). 화면을 만들거나 고치기 전에 `packages/shared/ui/DESIGN.md` 를 먼저 읽는다(맨 위 "버전 기록" 표 포함). 사용법은 `packages/shared/ui/README.md`.
- 스타일은 애플 스타일(v1.0). 모든 화면은 CSS 맨 뒤에 `packages/shared/ui/css/fonts.css`(쿠키런 글꼴) → `packages/shared/ui/css/skin-apple.css` 순서로 불러온다.
- 색·글꼴·간격·모서리는 `--ss-*`, `--ap-*` 변수만 쓴다. 새 색이나 새 글꼴을 만들지 않는다. 예외: 교사가 고르는 꾸미기(보드 배경·카드 색처럼 화면 틀이 아니라 내용인 것)는 앱 안의 꾸미기 전용 파일에 색 값을 둘 수 있다(예: 모아보드 `css/moaboard-style.css`).
- 버튼, 입력, 알림, 패널, 모달, 배지는 `packages/shared/ui/css/components.css` 의 `ss-` 클래스를 쓴다.
  필요한 컴포넌트가 없으면 components.css 에 추가하고(규칙은 `:where()` 로 감싼다) README 표에 적는다.
- 인라인 스타일을 쓰지 않는다. 동작은 `data-ss-*` 속성으로 `packages/shared/ui/js/ui.js` 에 연결한다.
- 교사 홈의 앱은 앱 카드(`ss-appcard`: 첫 화면 사진 + 앱 이름)로 보여 준다. 앱 카드에는 관리자 앱 등록 표의 정식 앱 이름만 넣고(길면 두 줄), 마우스를 올리면 뜨는 설명(title 툴팁)은 넣지 않는다.
- 앱 PICK 은 제목 옆 전환 단추 **[★ 자주 쓰는 앱 | 앱 바구니]**(만들기 단추 "+ 새 앱 바구니"): 기본은 자주 쓰는 앱(코드 이름 fav, 교사가 고른 앱 10개까지, 수업 흐름 카드와 같은 78px, 누르면 새 탭 단독 실행, 교사 계정 `profiles.fav_apps`)가 앞, 수업이 진행 중이면 앱 바구니가 앞에 와서 열린다. 수업 흐름 앱 카드의 ×(수업 중이 아닐 때)로 앱을 바로 빼고 5초 되돌리기. 오른쪽 "내가 만든 활동" 칸은 300px(창 1366px 이하 270px)로 10개가 한 줄에 들어가게 한다.
- 수업 흐름은 탭 + 한 틀(`packages/shared/ui/js/home.js`)이고 화면 이름은 **"앱 PICK"**. 쉬는 중/진행 중 상태는 제목 옆에 짧게(`[data-flow-state]`), 수업 흐름이 없으면 문구 없이 반투명 자리만(`[data-flow-empty]`), 넘치는 카드 줄은 `data-ss-slide`. 교사 홈 맨 위에 "진행 중" 띠를 두지 않는다(QR·수업 종료·지금 활동은 앱 PICK 의 수업 흐름 틀 안).
- 수업 흐름으로 연 앱 창에는 수업 흐름 위젯(`ss-dock ss-dock--float`, `data-ss-dock`)이 아래 가운데에 뜬다. 단독 실행·학생 화면·틀 안에는 넣지 않는다. 앱에서 따로 할 일은 없다: `initHub` 가 주소의 `flow=<수업 흐름 id>` 를 보고 `/shared/dock.js` 로 붙인다(앱 바꾸기 `ss:dock-go`). 위젯의 **수업 종료**는 "전체 앱을 종료합니다" 확인 창 → 종료 → 앱 창 닫기(되돌리기 없음), 교사 홈은 알림(`BroadcastChannel "ss-flow"`)과 다시 읽기로 따로 종료하지 않아도 쉬는 중이 된다. 교사 홈 앱 PICK 의 수업 종료도 같은 확인 창을 거치고, 끝나면 그 수업의 앱 창을 닫는다.
- 홈 앱 목록 방식은 `<html data-ss-home="quick|tiles|shelf|catalog">` (지금 기본 quick, `packages/shared/ui/js/applist.js`).
- 화면 색상은 `<html data-ss-palette="a|b|d|e|f">` (기본 c 라이트; d·e 밝은, a·b·f 어두운), 앱 스타일은 앱 최상위 요소의 `data-app-style="번호"`. 스타일 번호가 비어 있으면 앱도 애플 기본 스타일이다(새 앱은 애플 기본 스타일로 먼저 만들고, 개성 있는 스타일은 나중에 정한다). 앱 CSS 는 `--as-*` 변수만 쓴다(지우기·위험 ×의 빨강 바탕은 `--as-danger`, 그 위 글자·×는 `--as-on-danger` — 앱이 빨강을 따로 정하지 않는다).
- **캐릭터는 쓸 수 있다(디자인 v3.0, 2026-12-14)**: 쌤허브 웹 화면(포털·앱·학생 화면)에 캐릭터(마스코트·일러스트, 움직임 포함)를 넣을 수 있다. 단, 새 화면에 넣거나 캐릭터를 바꿀 때는 **시안(그림·움직임)을 먼저 보여 주고 운영 교사의 확인을 받은 뒤** 넣고, 확인받은 곳(앱·화면·캐릭터)을 `docs/변경-기록.md` 에 한 줄 남긴다. 그리는 규칙(원본·색·움직임·학생 화면)은 DESIGN.md 규칙 6. **다른 창 위를 걸어 다니는 펫 같은 도우미는 쌤허브 웹에 만들지 않고, 쌤허브 밖 Claude 데스크톱 앱 또는 별도 Windows 설치 프로그램(교사 개인용, 예: "할 일 콩이", 원본 `tools/kongi/`, 설치 확인 `tools/kongi-desktop-test/`)에서만 만든다(교사 모니터에만 띄우고, 쌤허브 앱 화면은 수업 중 학생에게 보이므로, 이런 도우미는 교사가 켜고 끌 수 있고 수업 시간에는 숨는다)** — 쌤허브 웹 화면 규칙·공통 모듈과 상관없다(2026-12-08, 2026-12-11 Windows 프로그램 추가). 학생 화면과 앱 창에는 쌤허브 메뉴를 넣지 않는다. 학생 화면은 글자 20px 이상, 터치 영역 52px 이상, 한 화면에 하나만. **학생 문제 풀이 화면(휴대폰·태블릿, 2026-12-19)**: 어떤 문제가 와도 확인 단추까지 한 화면(스크롤 없음), 세로 화면은 상태 줄 → 판 → 문제 패널, 결과 문구는 판 위 팝업 — 휴대폰(≤600px) 문제 풀이 화면만 긴 문장 18px·단추 44px 예외(DESIGN.md 3-1, 확인 크기·대표 문제 10가지도 거기).
- 화면 문구는 DESIGN.md 의 용어표를 그대로 쓴다(앱 바구니, 수업 종료, 진행 중, 활동, 학생 초대, 참여 코드). **화면에는 "수업 흐름" 대신 "앱 바구니"**(2026-12-07 "앱 묶음", 2026-12-09 "앱 바구니"로 바꿈): 이 문서·코드 주석의 "수업 흐름"(코드 이름 `flow`)은 화면의 "앱 바구니"와 같은 것이다.
- 빈 상태, 불러오는 중, 오류 상태를 빠뜨리지 않는다. 휴대폰(≤720px)에서 확인한다.
- 시안 확인용 DEMO 상자(`css/demo.css`, `[data-demo]`, "시안 확인용" 표시 코드, `?flows=0`·`?live=0` 같은 데모 주소 처리, `pages.html`)는 실제 사이트에 넣지 않는다.
- 학생 화면과 모든 앱의 학생 화면은 `packages/shared/ui/js/idle.js`(자동 로그아웃 경고)를 쓴다.
- 앱 목록(인기 앱·새로 등록된 앱·전체 앱·최근 사용한 앱)에서 앱을 누르면 묻지 않고 항상 그 앱이 새 탭에서 단독 실행된다(`packages/shared/ui/js/applist.js`). 앱 PICK 의 앱 카드를 누르면 순서와 상관없이 누른 그 앱으로 그 수업 흐름의 수업이 시작·전환된다(앱 창이 열리고 학생 화면도 그 앱으로). 모든 앱은 수업 흐름 없이도 단독으로 실행할 수 있어야 한다.
- 앱 화면은 왼쪽 위 **앱 이름표 자리**를 비워 두고 자기 메뉴·제목·점수를 배치한다: 이름표가 뜬 화면은 `<html data-ss-appbadge>`, 비울 크기는 `--ss-appbadge-w`(가로)·`--ss-appbadge-h`(세로). 예: `.앱-메뉴줄 { padding-left: var(--ss-appbadge-w, 16px); }`. 학생 화면·틀 안에는 이름표가 없다.
- **앱 화면에는 앱 이름(제목)을 따로 넣지 않는다**: 앱 이름은 왼쪽 위 앱 이름표가 보여 준다. 앱이 이름을 넣으면 이름표가 뜨기 전에 보였다가 바뀌고, 이름표·앱 버튼 자리와 겹친다. `<html data-ss-appbadge>` 는 `theme.js` 가 `<head>` 에서 미리 붙이므로 앱 CSS 의 이름표 자리 규칙은 처음부터 적용된다.
- **앱 위쪽 메뉴 글자는 모든 앱이 같다**: `font-size: var(--ss-appbadge-size)`(tokens.css, 20px, 좁은 화면 ≤720px 은 16px). 앱에서 이 값을 바꾸지 않는다. 메뉴와 앱 이름표는 늘 같은 높이(가운데 선이 겹치게: 이름표는 위 10px, 높이 = 글자 1.8배).
- 쌤허브(포털) 버전은 `/shared/config.js` 의 `SERVICE_VERSION`(지금 2.5). 교사 홈 "쌤허브" 글씨 옆 배지(`ss-topbar__ver`)로 보인다.

## 이 저장소의 화면 연결

- 공통 CSS·JS·이미지·글꼴(`css/`, `js/theme.js`·`ui.js`·`idle.js`, `img/`, `fonts/`)은 포털과 모든 앱이 `/shared/ui/…` 로 불러온다.
- `packages/shared/ui/*.html` 과 화면별 JS 는 디자인 시안(원본)이다. 실제 포털 화면은 `apps/portal/*.html` 이고, 실제 데이터 연결은 `apps/portal/js/` 의 ES 모듈이 맡는다.
- 모든 화면은 `<head>` 에서 `js/theme.js` 를 CSS 보다 먼저 불러오고, CSS 는 `tokens.css` → `components.css` → 화면 CSS → `fonts.css` → `skin-apple.css` 순서로 불러온다.
- 자동 로그아웃 경고: 일반 스크립트 화면은 `packages/shared/ui/js/idle.js`(SSIdle), ES 모듈 화면(포털·앱)은 `/shared/idle.js` 의 `startIdleLogout`(같은 구성·문구, 틀 안 앱의 조작과 여러 탭도 함께 봄). 학생 초대 창은 `/shared/invite.js` 의 `openInvite`.
- 앱 화면은 `initHub({ appSlug })`, 학생 화면은 `initStudent({ appSlug, contentId })` 로 관리자 앱 등록 표의 스타일 번호를 `<html data-app-style>` 에 넣는다. 앱 CSS 의 요소 선택자(input, label 등)는 앱 본문 안으로 좁혀 공통 팝업을 건드리지 않게 한다.
- 수업 흐름은 앱을 순서대로 모은 것이다. 모든 앱은 학생이 공통 번호 `APP_ENTRY_ID`(`/shared/config.js`, 00000000-0000-4000-8000-00000000a99a)로 들어오면 앱 첫 화면을 보여 준다(`?as=student&c=<APP_ENTRY_ID>`).
- 게시판·노트·메모처럼 교사가 만든 것을 여러 차시에 이어 쓰는 앱만 "내가 만든 활동"에 남긴다: 만들거나 열 때 `hub.recordActivity({ appSlug, contentId, title, url })`, 지울 때 `hub.removeActivity({ appSlug, contentId })`. 관리자 앱 등록 표의 "내가 만든 활동"을 켠 앱만 홈에 보인다.
- 교사·학생이 입력한 글(제목, 학생 이름 등)은 `textContent` 로만 넣는다(`innerHTML` 에 넣지 않는다).
- **쌤허브 학생 개인정보 관리 v1.0 — 학생 실명은 서버에 저장하지 않는다(가명 방식, `docs/학생-가명-설계.md`)**: 서버에는 학년·반·번호·학생이 고른 별명·비밀 그림 해시만. 실명은 교사 컴퓨터의 실명 표(`/shared/roster.js`, IndexedDB)에만. 앱은 학생을 **학생 id** 로 기록하고, 보여 줄 때 교사 화면은 `nameOf(student)`(이 컴퓨터에 실명 표가 없으면 "학생 명단 열기" 알림을 공통이 한 번 띄움), 학생 화면은 `me.label`("7번 · 파란고래")·자기 줄은 `labelFor(s, me)`("★ 나") — 교사가 QR 로 실명 표를 넣은 교실 태블릿(`/roster-in.html`, 한 반만)에서는 이 둘이 실명을 돌려주므로 앱은 따로 할 일이 없다. 학생이 실명을 적는 칸을 만들지 않는다. **학생 입장 화면 배경**(2026-12-19): 입장 화면은 배경 위 흰 카드 — 앱 하나를 연 초대면 그 앱의 그림(관리자 앱 등록 "학생 입장 배경 그림 주소", `apps.join_bg`, 그림은 앱 저장소 `img/`), 아니면 쌤허브 공통 색 번짐(`student.css` `.ss-student--stage`). **학급으로 입장**(2026-12-16, 설계 12장): 교사가 학생 초대 창에서 입장 방식 "학급으로"를 고른 QR 은 번호·비밀 그림 없이 "○학년 ○반" 학급 세션(학생 id·번호·별명 없음, 교사·학년·반만)을 주고, "학급으로 입장 허용"을 켠 앱에만 들어간다. 링크를 끄거나 입장 방식·반 입력 방식을 바꾸거나 참여 코드·QR 을 새로 만들면 그 학급 세션은 끝난다. **별명으로 입장**(2026-12-18, 설계 13장): 입장 방식 "별명으로"를 고른 QR 은 학생 명단 없이 별명만 골라 학생마다 참여하게 한다(학생 표의 임시 학생: 번호·실명·비밀 그림 없음, `me.nick`). 처음 들어온 때부터 1시간이면 끝나고, 그때나 링크를 끄거나 바꾸면 임시 학생과 그 앱 기록이 지워진다 — "별명으로 입장 허용"을 켠 앱만, 여러 차시 기록(시즌 순위)에는 넣지 않는다. 학생 확인 방식은 관리자 기본값(기본 비밀 그림) + 앱별 최소 수준(`apps.min_verify`, 점수·순위 앱은 비밀 그림) + 교사 선택, 입장할 때 한 번만 확인. 선생님용 그림 안내는 `/guide-students.html`(따라 하기 11단계: 실제 화면 사진 + 길잡이 콩이(운영 교사 디자인 v3, `img/guide/kongi-*.webp`), 학생 등록·확인 방식·화면마다 이름 보이는 규칙·입장 방식 3가지, 학생 명단 화면에서 연결) — 이 규칙이나 그 화면이 바뀌면 안내도 함께 고치고 사진은 `node scripts/guide-shots.mjs` 로 다시 찍는다. 학년 말 자동 삭제: 3월 1일에 그해 1월 31일까지 만든 학생 명단(서버)과 실명(교사 컴퓨터)을 지운다 — 앱은 학생이 지워져도(학생 id 가 사라지거나 null) 깨지지 않게 만든다.
- **개인정보처리방침**은 `apps/portal/privacy.html`(사이트 `/privacy.html`), 가입 동의 상자는 `/shared/privacy.js`, 판(시행일)은 `config.js` 의 `PRIVACY_VERSION`. 로그인 화면에서는 동의를 묻지 않고, 지금 판에 동의하지 않은 교사(처음 가입 또는 처리방침이 바뀜)만 로그인 뒤 동의 화면(`/consent.html`)에서 한 번 동의한다(처음 가입인데 동의하지 않으면 가입 취소 = 계정 삭제). **수집 항목·목적·보유 기간·위탁이 바뀌면 처리방침과 요약을 함께 고치고 `PRIVACY_VERSION` 을 올린다.** 앱이 새 개인정보를 모으면 "포털에 요청할 것"으로 알린다. 자세한 것: `docs/개인정보-처리방침.md`.
- **할 일 콩이 폰 메모·동기화(1단계, 2026-12-12)**: 로그인 + 교사 인증 교사가 켠 경우에만, 할 일·폰 메모를 **교사 기기에서 잠가(AES-GCM) 올린다**(열쇠는 기기에만 → 운영자도 못 읽음, 출입증은 해시만). 학생·교직원 명단·자료 제출 체크·쪽지 원문은 올리지 않는다. 서버 함수 `kongi-sync`(기기 출입증 `kd1_…` 또는 로그인), DB `kongi_devices`·`kongi_items`·`kongi_inbox`·`kongi_link`, 연결 화면 `/kongi-link.html`, 앱 "콩이 메모"(`apps/kongi-memo`, 폰 한 줄 입력·웹앱 설치), 잠그기 규칙 `apps/kongi-memo/js/kcrypto.js`, 한 줄 읽기 원본 `tools/kongi/quick.mjs`. **2단계 그룹(2026-12-14)**: 교사끼리 학년·업무 일정 함께 보기 — 그룹 코드(24글자)에서 기기가 그룹 열쇠를 만들어 잠그고 서버는 코드의 확인값만(DB `kongi_groups`·`kongi_group_members`·`kongi_group_items`·`kongi_group_tries`, DB 함수 `kongi_group`, `kongi-sync` 의 `group_*`, 초대 화면 `/kongi-group.html#g=`). 규칙·API: `docs/콩이-동기화-서버.md`(그룹은 11장). 로그인하지 않은 콩이는 지금처럼 PC 에만 저장. 다른 앱이 할 일은 없다.
- **교사 소속 학교(2026-12-16)**: 교사는 내 정보 "소속 학교"에서 나이스 학교 정보를 찾아 고른다(직접 적지 않음, 필수 아님 = "학교 미등록", 전근 시 바꿈, 교사 인증 직후 한 번 안내). 같은 학교 기준은 나이스 표준 학교 코드. 서버 함수 `teacher-school`(비밀 `NEIS_API_KEY`, 없으면 나이스 샘플 호출 5개까지), DB `profiles.school_*`(화면에서 직접 고칠 수 없음 — 서버 함수가 나이스에서 확인한 값만 저장)·`school_aliases`. **별명 학교**(선택): 학교마다 하나, 쌤허브가 제안한 단어 조합에서 고름, 다른 학교에는 별명이 보임, 끄기는 정한 교사만(정한 교사가 학교를 떠났으면 누구나). **우리 반 별명**(선택, 담임만): 내 정보 기본 정보에서 직접 적음(`profiles.homeroom_nickname`, 한글·영문·숫자 10글자), "기록·순위에 반 별명만 보이기"(`homeroom_nick_only`)를 켜면 학년·반 대신 별명만 — 앱은 `homeroomsOf` 의 `label` 을 그대로 쓴다. 앱은 공통 함수만 쓴다(`docs/쌤허브-앱-개발-공통.md` 6-1).
- 교사 로그인은 카카오·구글(**구글 단추는 `config.js` 의 `GOOGLE_LOGIN` 이 true 일 때만 보임 — 2026-12-16 켬; 문제가 생기면 false 로 다시 숨김**), 교사 인증은 메일 코드이며 **기본은 공무원·학교 메일만**이고 구글·일반 메일은 관리자 화면 "교사 인증 메일"에서 선택해 허용한다(저장값이 없으면 서버 비밀 `ENABLED_MAIL_KINDS`, 그것도 없으면 공무원·학교 메일만). 앱이 할 일은 없고, 로그인·인증 코드는 포털에서만 고친다. 자세한 것: `docs/교사-로그인-인증.md`.

## 공통 모듈 (모든 앱이 함께 쓴다)

새 앱을 만들거나 앱을 고칠 때, 아래 일은 앱에서 따로 만들지 않고 공통 모듈을 쓴다. 앱별 저장소에서 작업할 때도 같다(`docs/앱별-저장소-추가.md`). 한 문서로 모은 안내: **`docs/쌤허브-앱-개발-공통.md`**.

| 하는 일 | 쓰는 것 |
|---|---|
| 교사 로그인·앱 스타일·수업 흐름 위젯·앱 이름표 | `initHub({ appSlug, appVersion, appHome })` (`/shared/index.js`). 쌤허브가 띄운 앱 창(단독 실행·수업 흐름)에는 왼쪽 위에 **앱 이름표**(배경 없이 글씨 "앱 이름" + 버전 배지 `v1.0`, 글자색은 앱 스타일, 글자 그림자, 접히지 않음)가 늘 떠 있다. `appHome`(예: `"./"`)을 주면 앱 이름이 앱 첫 화면 링크. 글자 크기는 모든 앱이 같은 `--ss-appbadge-size`(20px, 앱 메뉴 글자도 같은 값, `/shared/appbadge.js`). 가로 메뉴가 있든 없든 같다. 앱 버튼(`hub.topbar.addAction`)은 배경 없는 글씨 버튼으로 이름표 오른쪽에 붙는다. 이름은 관리자 앱 등록 표 이름(또는 `appName`), 버전은 앱 코드가 기준(관리자 표에 두지 않음) |
| 앱 입구(교사·학생·단독 판단) | `initApp({ appSlug, appVersion, appHome, guest })` (`/shared/app.js`) → `{ role: "teacher"\|"student"\|"guest", hub, me, contentId, isEntry }`. 주소로 판단: `?as=student` 학생, `launch=hub`·`flow=` 교사, 그 밖은 `guest: true` 인 앱만 로그인 없이(아니면 로그인 화면). 이 파일은 가벼워서 인터넷 없이 열리는 단독 앱도 쓴다. guest 에도 관리자 표의 앱 스타일을 넣는다(DB 함수 `app_style_of`, 기기에 기억한 번호 먼저, 실패하면 조용히 그대로) — 앱이 스타일 번호를 직접 넣지 않는다 |
| 학생 입장·세션 | 화면 `initStudent({ appSlug, contentId })`, 서버 `studentRequest(req, appSlug)` (`_shared/student-app.ts`). 앱 안에서 학생이 콘텐츠(보드·미션 세트)를 고르는 앱은 서버에서 `studentRequest(req, appSlug, { entry: true })`. **학급으로 입장**(학생을 모르는 "○학년 ○반" 세션, `me.kind === "class"`, `me.id` null)을 받는 앱은 서버 `{ classEntry: true }` + 관리자 앱 등록 "학급으로 입장 허용"(둘 다, `docs/쌤허브-앱-개발-공통.md` 5-6). **별명으로 입장**(명단 없이 1시간, `me.nick`, `me.number` null, 학생 id 있음)은 관리자 앱 등록 "별명으로 입장 허용"만 켜면 되고, 앱 표의 학생 외래 키는 cascade/set null(5-7) |
| 학생 이름 보여 주기 | 교사 화면 `nameOf(student)`(`/shared/roster.js`: 이 컴퓨터의 실명 표, 없으면 "7번 · 파란고래"), 학생 화면 `me.label`·`labelFor(s, me)`. 서버·앱 DB 에는 학생 id 만 |
| 학생이 서버 함수 부르기 | `me.call(fn, body)` (`initStudent`/`initApp` 이 돌려주는 `me`): 세션 토큰·`content_id` 자동, 입장 시간이 끝나면(401) 알아서 입장 화면으로, 그 밖의 오류는 `HubError`(`e.message` = 한국어 문구)로 던짐. 앱에서 `studentCall` 을 직접 부르거나 401 을 따로 처리하지 않는다 |
| 확인 창·팝업·옆 창·상태 상자 | `/shared/dialog.js`: `ask({ title, text, ok, danger })`(참/거짓), `openModal`, `openDrawer`(옆 창 — `wide`·`see`(반투명)·`modeless`(뒤 화면을 그대로 누름)), `errorBox(text, retry)`, `emptyBox(title, text)`, `loadingBox()`. 브라우저 기본 `confirm()`·`alert()` 와 앱 자체 모달을 쓰지 않는다. 학생 화면은 `{ large: true }` |
| "앱 전체"로 들어온 학생의 고르기 화면 | `/shared/pick.js` 의 `pickContent({ root, title, items 또는 load, onPick })`: 학생 화면 규칙·불러오는 중·오류·빈 상태를 알아서, 하나뿐이면 바로 열기 |
| 이 기기에 잠깐 저장 | `/shared/local.js` 의 `local(appSlug)`: `get/set/remove`, `draft(name)`(쓰던 글), `blobs`(IndexedDB 사진·영상). 저장이 막혀도 오류 없이 계속. 서버에 올릴 것은 아님 |
| 자동 로그아웃 경고 | `/shared/idle.js` 의 `startIdleLogout` |
| 학생 초대(QR·참여 코드) | `/shared/invite.js` 의 `openInvite` |
| 내가 만든 활동 | `hub.recordActivity` / `hub.removeActivity` |
| 교사 소속 학교(학교 단위 순위·대항) | 서버 `_shared/school.ts` 의 `schoolOf(admin, 교사 id)`·`schoolsOf(admin, ids)`(→ `{ code, name, region, alias, label }`, 미등록은 없음)·`sameSchool(admin, a, b)`·`homeroomsOf(admin, ids)`(담임 반·우리 반 별명)·`classLabel(학년, 반, 별명)`. 다른 학교 화면에는 `label`(별명 학교가 있으면 별명)과 학급 이름("4학년 2반 · 햇살반")만, 교사·학생 이름 없음. 학교 등록·변경 화면은 포털 내 정보(`/me.html#school`)에만 |
| 문제 만들기(숫자 답 게임 앱) | 교사 설정 패널 `mountQuizPicker({ root, value, onChange })`(`/shared/quiz-picker.js`: 학년→학기→단원→차시, 여러 개·전체 한 번에, 차시마다 "미리 보기" — 오른쪽 옆 창에 문제 4개, 끄기 `preview: false`), 화면·서버 공통 순수 함수 `normPack`·`packLabel`·`makeQuestion(pack, rnd)`·`isRight`(`/shared/quiz.js`, 서버 `_shared/quiz.js` — 원본은 `packages/shared/`, 사본이 같은지 `quiz.test.mjs` 가 확인). 1~2학년은 국정 교과서 단원·차시(덧셈·뺄셈·곱셈·□ 채우기), 3~6학년은 2022 개정 교육과정 성취기준(지금 3~4·5~6학년 정수 답) + 출판사 교과서 단원·차시(지금 3~6학년 천재교과서(박만구·한대희)·아이스크림미디어·지학사, 학년 아래에서 출판사를 고름, 분수·소수·시간·무게·들이 차시도 연결). 학생 화면 문구는 `q.s`(문장·빈칸 문제는 " = ?" 없음). **학생 화면은 `/shared/quiz.js` 를 불러오지 않는다**(문제 만들기 파일 약 24만 바이트가 따라옴): 문구 함수는 가벼운 `/shared/quiz-text.js`(`questionText`·`plainText`), 입력은 `quiz-answer.js`(2026-12-19). 분수·소수·두 칸 답·객관식(`q.f` = frac·dec·two·choice)은 학생 화면에서 `/shared/quiz-answer.js` 의 `renderQuestion`(쌓은 분수)·`mountAnswer`(입력칸·숫자판, 객관식은 보기 단추 — 한 번 누르면 제출, 학생에게 보기 `c` 도 보냄)로, 도형·그래프 그림 문제는 `q.g`(그림 설명)를 `renderQuestion` 이 SVG 로 그림(학생에게 `g` 도 보냄), 이야기 문제(문장제)는 문제 해결·활용·확인 차시에, 채점은 `isRight`(크기가 같은 분수는 맞음). 옛 섬피스 꾸러미 `{ ops, levels }` 도 읽음. **문제 꾸러미(다른 교과, 2026-12-19)**: 교사가 포털 "문제 꾸러미"(`/sets.html`, 직접 입력·엑셀·CSV·한글 hwpx·표 붙여 넣기, 파일은 서버에 올리지 않음, 공개 나만·우리 학교·쌤허브 전체 + 저작권 확인, 가져온 문제는 다시 공개 못 함)에서 만든 단답·객관식·OX 세트를 `mountQuizPicker({ sb: hub.sb })` 로 고르고(꾸러미 `sets`), 서버는 `loadSets(admin, 교사 id, pack)`(`_shared/quiz-sets.ts`) → `makeQuestion(pack, rnd, { sets })`, 단답은 `q.f === "text"`(학생 화면 글자 칸). 앱이 세트를 직접 읽지 않는다. 자세한 것: `docs/문제-만들기-공통.md` |
| 게임 앱 공통(2026-12-19, 섬피스에서 옮김) | 다시 읽기 `startPolling`(`/shared/poll.js`), 모둠 이름 `fillNames`·`teamName`(`/shared/teams.js`), 두 기기 연결(태블릿이 경기·PC 가 지켜보기) `newCode`·`openRelay`(`/shared/relay.js`, 저장 없음·학생 정보 보내지 않음), 웹앱 설치 `installButton`·`registerSW`·`askLinkCode`(`/shared/install.js`), 서비스 워커 틀·서버 채점 흐름(`publicQuestion`·`cleanAnswer`·`answerText`, `quiz.js`)은 `docs/쌤허브-앱-개발-공통.md` 6-2·6-3 |
| 앱 사용량 한도(2026-12-19) | 관리자가 앱마다 한 달 한도(학생 수 × 분)를 정하고 넘으면 그 앱의 학생 참여만 막는다(관리자 "앱 사용량", 설계 `docs/앱-사용량-한도-설계.md`). 정식판은 공통 `studentRequest` 가 세고 막아(429 `app_quota`·503 `app_paused`) `initStudent`·`me.call` 이 막힘 화면을, 교사는 `initHub` 가 알림 띠만(앱은 열림) — 앱이 할 일 없음. **로그인 없는 체험판이 있는 앱만** 경기를 열 때 `reserveTrial(appSlug, { devices, minutes })`(`/shared/quota.js`, `ok` 가 아니면 `showQuotaScreen`). 관리자와 관리자가 지정한 교사(교사 목록 "한도 제외")는 한도·멈추기와 상관없이 계속 쓴다(따로 셈) |
| 앱 설정값(관리자가 바꾸는 숫자, 2026-12-19) | 칸 정의(이름·설명·범위·기본값)는 포털 `/shared/app-settings.js` 의 `APP_SETTINGS`(앱 세션은 "포털에 요청할 것"), 값은 DB `apps.settings`, 관리자 화면 "앱 설정"에서 고침(빈 칸 = 기본값, 범위 밖은 저장 안 함). 서버 `appSettings(admin, appSlug)`(`_shared/app-settings-db.ts`, 60초 기억) → `{ 키: 숫자 }`. 교사별 설정이 아니라 앱 하나에 한 값 |
| 사진·영상·파일 | 화면 `/shared/files.js`, 서버 `_shared/files.ts` (설계: `docs/파일-저장-설계.md`) |

- **파일 규칙**: 앱 전용 버킷을 새로 만들지 않는다. Storage API·버킷 이름을 앱에서 직접 부르지 않는다. DB에는 파일 **경로만** 저장한다(서명·공개 주소 저장 금지). 보기 주소는 그때그때 받는다. Supabase 전용 기능(이미지 변환 등)은 쓰지 않는다. → 나중에 R2로 옮길 때 공통 모듈 한 곳만 바꾸면 되게 하려는 것이다.
- 공통 모듈에 필요한 기능이 없으면 앱에서 흉내 내지 말고, 포털 저장소(이 저장소)의 공통 모듈에 더한다. 앱별 저장소 세션에서는 고치지 말고 "포털에 요청할 것"으로 남긴다.

## 작업 흐름 (버전이 섞이지 않게)

- **기준은 포털 main 하나**: 규칙은 이 `CLAUDE.md` 와 `docs/쌤허브-앱-개발-공통.md`, 바뀐 기록은 `docs/변경-기록.md`. 모든 세션(포털·앱)은 **시작할 때 최신 main 에서 새 브랜치**를 만들고 이 문서들을 먼저 읽는다. 지난 세션의 브랜치를 이어 쓰지 않는다.
- **하는 곳 나누기**: 공통 모듈·공통 규칙·공통 디자인은 포털 세션에서만. 앱 화면·기능·앱 DB 는 그 앱 세션에서만(공통 모듈이 필요하면 "포털에 요청할 것"으로 남김). 공통을 바꾸는 포털 세션은 한 번에 하나만 연다.
- **공통을 바꾸는 PR 에는 함께 넣는다**: `CLAUDE.md`·`docs/쌤허브-앱-개발-공통.md`(해당 부분) 갱신 + `docs/변경-기록.md` 한 줄(날짜 · 바뀐 것 · 앱이 할 일).
- **버전은 세 종류, 각자 한 곳**: 쌤허브 `SERVICE_VERSION`(config.js), 디자인(DESIGN.md 버전 기록), 앱 `appVersion`(각 앱 코드). 앱 README 에는 "쌤허브 공통 규칙 기준 날짜"를 적고, 앱을 업데이트할 때 변경 기록을 보고 올린다.
- **최신 상태를 확인하고 말한다**: PR·브랜치·앱 저장소 상태는 짐작하지 말고 GitHub·저장소에서 확인한 뒤 안내한다.
- **사이트 점검(2026-12-19)**: 사이트를 만들 때(`scripts/build-site.mjs`) 포털·공통·모든 앱 저장소의 화면 코드 문법을 점검하고(`scripts/check-syntax.mjs`), 오류가 있으면 빌드가 멈춰 깨진 화면이 배포되지 않는다. PR 마다 GitHub Actions `site-check` 가 비밀 값·사이트 만들기·문법·공통 시험을 돌린다 — 빨간 ✘ 면 합치지 않는다. `node --check 파일.js` 는 import 가 있는 파일의 문법 오류를 못 잡으니 쓰지 않는다.
- **PR 은 하나씩 합친다**: 공통 PR 이 여러 개면 하나를 합친 뒤 다른 브랜치에 최신 main 을 반영한다. 합친 브랜치는 바로 지운다.
- **절차 스킬**(`.claude/skills/`): 앱 버전을 올릴 때는 `ssamhub-app-update` 절차를 따른다(자동). 세션 마무리 인계는 `/ssamhub-handoff`, PR·브랜치·배포 확인과 브랜치 정리는 `/ssamhub-repo-cleanup`(둘 다 사용자가 부를 때만). 학생이 나오는 기능은 `ssamhub-student-privacy`.

## 대화 규칙

- 개발 용어(PR, 머지, 커밋, 브랜치, 배포, 마이그레이션, RLS 등)는 대화에서 처음 쓸 때 한 번, 괄호 안에 뜻이나 원래 단어를 함께 적는다. 예: PR(Pull Request, "제 변경을 합쳐 주세요"라는 요청서)
- **브랜치를 올렸으면 작업 마지막 메시지에 링크를 보낸다**(2026-12-19): 브랜치 `https://github.com/<저장소>/tree/<브랜치 이름>`, PR 을 만들었으면 PR 링크도 함께. 앱 저장소 세션도 같다.
