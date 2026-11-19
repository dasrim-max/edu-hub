// 포털 화면들이 함께 쓰는 작은 도우미(새 디자인용). 화면을 그리지 않는 함수와 앱 아이콘 하나만 둔다.
import { PATHS } from "/shared/config.js";
import { isSafeRelativePath } from "/shared/util.js";
import { h } from "/shared/ui.js";

// 앱 주소는 이 사이트 안 경로(/…) 또는 https 만 허용(DB 제약과 같은 규칙을 화면에서도 한 번 더)
export const safeUrl = (u) => (/^\/[^\s]*$/.test(u) || /^https:\/\/[^\s]+$/.test(u)) ? u : PATHS.home;

export function timeAgo(iso) {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "방금"; if (d < 3600) return `${Math.floor(d / 60)}분 전`;
  if (d < 86400) return `${Math.floor(d / 3600)}시간 전`;
  if (d < 86400 * 2) return "어제";
  if (d < 86400 * 30) return `${Math.floor(d / 86400)}일 전`;
  return new Date(iso).toLocaleDateString("ko-KR");
}

/** 교사용 앱 주소: 활동을 만들 때 앱이 기록한 주소(없으면 앱 첫 화면)에 launch=hub 를 붙인다(쌤허브 메뉴 없이 앱 메뉴만) */
export function appLaunchUrl(app, act) {
  const base = act && isSafeRelativePath(act.url) ? act.url : safeUrl(app?.url || "/");
  const u = new URL(base, location.origin);
  if (u.origin !== location.origin) return base;            // 다른 사이트 앱은 주소 그대로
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

/** 앱 아이콘 색 번호(1~10): 관리자가 고른 번호, 없으면 앱 이름으로 늘 같은 번호 */
export function iconColor(app) {
  const c = String(app?.color ?? "");
  if (/^([1-9]|10)$/.test(c)) return Number(c);
  let n = 0; for (const ch of (app?.slug || app?.name || "")) n = (n * 31 + ch.codePointAt(0)) % 9973;
  return (n % 10) + 1;
}
/** 앱 아이콘 글자: 이모지 한 글자(그림 주소면 이름 첫 글자) */
export function iconText(app) {
  const i = app?.icon || "";
  return i && !/^(\/|https:\/\/)/.test(i) ? i : (app?.name || "?").slice(0, 1);
}
/** 앱 아이콘 요소(.ss-icon). size: md | sm | xs, tag: span | button */
export function iconEl(app, { size = "", tag = "span", ...attrs } = {}) {
  return h(tag, { class: "ss-icon" + (size ? ` ss-icon--${size}` : ""), "data-c": iconColor(app), ...(tag === "span" ? { "aria-hidden": "true" } : { type: "button" }), ...attrs }, iconText(app));
}
/** DB 분류 → 디자인 분류 키 */
export const CAT_KEY = { learning: "app", game: "game", classroom: "class", work: "work" };

/** 교사가 앱을 연 기록(이번 주 사용 횟수). 실패해도 화면은 그대로 */
export function recordLaunch(hub, slug) {
  hub.sb.rpc("record_app_launch", { p_slug: slug }).then(() => {}, () => {});
}

/** 디자인 상단 바(전체형)에 이름·역할·관리자 메뉴·로그아웃을 채운다 */
export function fillTopbar(hub) {
  const q = (s) => document.querySelector(s);
  const who = hub.profile.display_name || "선생님";
  const name = q("[data-user-name]"); if (name) name.textContent = who;
  if (hub.profile.role === "admin") {
    const b = q("[data-role]"); if (b) { b.textContent = "관리자"; b.className = "ss-badge ss-badge--admin"; }
    const a = q("[data-admin-only]"); if (a) a.hidden = false;
  }
  q("[data-logout]")?.addEventListener("click", () => hub.logout());
  return who;
}
