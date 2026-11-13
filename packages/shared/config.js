// 공통 모듈 설정. 여기에는 공개 값만 둔다(Supabase 주소와 publishable 키는 브라우저에 공개되는 값).
// service role·secret 키, 인증코드 비밀 값은 절대 넣지 않는다(배포 때 scripts/check-secrets.mjs가 검사).
export const SERVICE_NAME = "쌤허브"; // 서비스 이름이 바뀌면 이 한 줄만 고친다
export const SUPABASE_URL = "https://tcgjldvplpdymdcsdray.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_7W-w22VFn-o9WW-wMZgq5w_ZUcC8_mo";

// 사이트 안 경로(한 사이트·경로 통합). 포털을 만드는 6단계에서 첫 화면이 바뀌어도 이 경로 이름은 유지한다.
export const PATHS = { home: "/", login: "/login.html", verify: "/verify.html" };

// 외부 모듈은 정확한 버전을 고정해서 불러온다(자동으로 새 버전이 들어오지 않게).
export const SUPABASE_JS_URL = "https://esm.sh/@supabase/supabase-js@2.119.0";
export const QR_URL = "https://esm.sh/qrcode-generator@2.0.4";
