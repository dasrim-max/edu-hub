// 포털 화면 공통 도우미(홈·관리자 화면이 함께 쓴다). 화면을 그리지 않는 순수 함수만 둔다.
import { h } from "/shared/ui.js";
import { PATHS } from "/shared/config.js";
import { isSafeRelativePath } from "/shared/util.js";

// 색을 지정하지 않은 앱은 slug로 늘 같은 색이 나오게 한다(사무용 느낌을 피하려고 채도 있는 팔레트)
const PALETTE = ["#3b6cf0", "#ef6c4d", "#2bb673", "#f2a93b", "#8b5cf6", "#14b8c4", "#e0558c", "#5b7b9a", "#7cb342", "#ff7f50"];
export function appColor(app) {
  if (app.color) return app.color;
  let n = 0; for (const ch of app.slug) n = (n * 31 + ch.codePointAt(0)) % 9973;
  return PALETTE[n % PALETTE.length];
}
// 앱 주소는 이 사이트 안 경로(/…) 또는 https 만 허용(DB 제약과 같은 규칙을 화면에서도 한 번 더)
export const safeUrl = (u) => (/^\/[^\s]*$/.test(u) || /^https:\/\/[^\s]+$/.test(u)) ? u : PATHS.home;
export const isImg = (icon) => /^(\/|https:\/\/)/.test(icon || "");

/** 앱 아이콘(이모지 글자 또는 그림) */
export function iconEl(app, cls = "icon") {
  const el = h("span", { class: cls, style: `background:${appColor(app)}`, "aria-hidden": "true" });
  if (isImg(app.icon)) el.append(h("img", { src: app.icon, alt: "" }));
  else el.textContent = app.icon || app.name.slice(0, 1);
  return el;
}
export function timeAgo(iso) {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "방금"; if (d < 3600) return `${Math.floor(d / 60)}분 전`;
  if (d < 86400) return `${Math.floor(d / 3600)}시간 전`; if (d < 86400 * 30) return `${Math.floor(d / 86400)}일 전`;
  return new Date(iso).toLocaleDateString("ko-KR");
}


/** 교사용 앱 주소: 활동을 만들 때 앱이 기록한 주소(없으면 앱 첫 화면)에 launch=hub 를 붙인다(쌤허브 메뉴 없이 앱 메뉴만) */
export function appLaunchUrl(app, act) {
  const base = act && isSafeRelativePath(act.url) ? act.url : safeUrl(app?.url || "/");
  const u = new URL(base, location.origin);
  u.searchParams.set("launch", "hub");
  return u.pathname + u.search + u.hash;
}
/** 앱을 별도 창(늘 같은 이름의 창)에 연다. 교사는 그 창을 다른 모니터에 두고 쓴다. 팝업이 막히면 null */
export const APP_WINDOW = "ssamhub-app";
export function openAppWindow(url) {
  const w = window.open(url, APP_WINDOW);
  if (w) { try { w.focus(); } catch { /* 무시 */ } }
  return w;
}
