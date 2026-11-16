// 앱이 수업 흐름의 틀(iframe) 안에서 열렸을 때 쓰는 도우미.
// 사이트는 같은 주소의 틀만 허용하므로(X-Frame-Options: SAMEORIGIN) 바깥 창은 항상 같은 사이트다.
export function isEmbedded() {
  try { return window.self !== window.top; } catch { return true; }
}
/** 화면 이동은 틀 안이 아니라 바깥 창에서 한다(로그인·입장 화면이 틀 안에 갇히지 않게) */
export function outerLocation() {
  try { return isEmbedded() ? window.top.location : window.location; } catch { return window.location; }
}
