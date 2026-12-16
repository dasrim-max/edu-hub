// 공통 모듈 설정. 여기에는 공개 값만 둔다(Supabase 주소와 publishable 키는 브라우저에 공개되는 값).
// service role·secret 키, 인증코드 비밀 값은 절대 넣지 않는다(배포 때 scripts/check-secrets.mjs가 검사).
export const SERVICE_NAME = "쌤허브"; // 서비스 이름이 바뀌면 이 한 줄만 고친다
export const SERVICE_VERSION = "2.5"; // 쌤허브(포털) 버전. 교사 홈 "쌤허브" 글씨 옆 배지(v2.5)로 보인다. 디자인·기능 큰 묶음이 바뀔 때 올린다
export const SUPABASE_URL = "https://tcgjldvplpdymdcsdray.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_7W-w22VFn-o9WW-wMZgq5w_ZUcC8_mo";

// 사이트 안 경로(한 사이트·경로 통합). 포털을 만드는 6단계에서 첫 화면이 바뀌어도 이 경로 이름은 유지한다.
export const PATHS = { landing: "/", home: "/home.html", login: "/login.html", verify: "/verify.html", join: "/join.html", students: "/students.html", me: "/me.html", admin: "/admin.html", privacy: "/privacy.html", consent: "/consent.html" };

// 개인정보 처리방침 판(시행일). 처리방침 내용(수집 항목·목적·위탁 등)을 바꾸면 이 값을 새 시행일로 올린다 →
// 모든 교사가 다음 접속 때 바뀐 내용을 보고 다시 동의한다(apps/portal/privacy.html, docs/개인정보-처리방침.md).
export const PRIVACY_VERSION = "2026-12-23";

// 구글 로그인 단추를 보일지. Supabase 에서 Google 제공자(Authentication > Providers > Google)를 켠 뒤에 true 로 바꾼다.
// false 면 첫 화면·로그인 화면에 카카오 로그인만 보인다. 2026-12-16 켬(Google Cloud OAuth 클라이언트·Supabase Google 제공자 설정 끝). docs/교사-로그인-인증.md
export const GOOGLE_LOGIN = true;

// 앱 분류(apps.category). 포털의 분류 탭 순서도 이 순서다
export const CATEGORIES = [
  ["learning", "학습용 앱"],
  ["game", "학습용 게임"],
  ["classroom", "학급 운영"],
  ["work", "업무"],
];
export const categoryName = (key) => (CATEGORIES.find(([k]) => k === key) || [key, key])[1];
// 수업 흐름의 단계 번호(content_id). 수업 흐름의 한 단계 = 앱 하나이고, 학생은 이 번호로 그 앱 첫 화면에 들어간다.
// 모든 앱은 학생이 이 번호로 들어오면 앱 첫 화면을 보여 준다(날씨 게임이 처음 쓴 번호를 공통으로 씀).
export const APP_ENTRY_ID = "00000000-0000-4000-8000-00000000a99a";

// 외부 모듈은 정확한 버전을 고정해서 불러온다(자동으로 새 버전이 들어오지 않게).
export const SUPABASE_JS_URL = "https://esm.sh/@supabase/supabase-js@2.119.0";
export const QR_URL = "https://esm.sh/qrcode-generator@2.0.4";
// 엑셀 파일 읽기·쓰기(학생 명단 일괄 등록). 공식 배포처의 고정 버전을 쓴다(npm 0.18.x는 보안 문제가 있어 쓰지 않음)
export const XLSX_URL = "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";
