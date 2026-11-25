// 앱이 수업 흐름의 틀(iframe) 안에서 열렸을 때 쓰는 도우미.
// 사이트는 같은 주소의 틀만 허용하므로(X-Frame-Options: SAMEORIGIN) 바깥 창은 항상 같은 사이트다.
export function isEmbedded() {
  try { return window.self !== window.top; } catch { return true; }
}
/** 화면 이동은 틀 안이 아니라 바깥 창에서 한다(로그인·입장 화면이 틀 안에 갇히지 않게) */
export function outerLocation() {
  try { return isEmbedded() ? window.top.location : window.location; } catch { return window.location; }
}

/**
 * 쌤허브가 별도 창으로 띄운 앱인지(주소에 launch=hub). 교사는 보통 듀얼 모니터로 쌤허브 창과 앱 창을 나눠 쓰므로,
 * 이때 앱은 쌤허브 메뉴(서비스 이름·공통 메뉴·로그아웃) 없이 앱 자체 메뉴만 보여 준다. 로그인·학생 명단 등 공통 기능은 그대로 쓴다.
 */
const LAUNCH_KEY = "hub:launch";
export function isLaunchedFromHub() {
  try {
    // 앱 창 안에서 다른 화면(목록 등)으로 옮겨도 유지되도록 이 탭(sessionStorage)에 기억한다
    if (new URLSearchParams(location.search).get("launch") === "hub") { sessionStorage.setItem(LAUNCH_KEY, "1"); return true; }
    return sessionStorage.getItem(LAUNCH_KEY) === "1";
  } catch { return false; }
}
/** 틀 안이거나 쌤허브가 띄운 창이면 참: 공통 상단 바 대신 앱 자체 메뉴(앱 이름 + 버전 + 앱 버튼)만 */
export const isSlimChrome = () => isEmbedded() || isLaunchedFromHub();
