// 포털 화면들이 함께 쓰는 작은 도우미(새 디자인용). 화면을 그리지 않는 함수와 앱 아이콘 하나만 둔다.
import { PATHS, SERVICE_VERSION } from "/shared/config.js";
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
/** 앱 첫 화면 사진 주소(관리자 앱 등록 표의 shot). 같은 사이트 경로나 https:// 만, 아니면 null → "화면 준비 중" */
export const shotUrl = (app) => (typeof app?.shot === "string" && (/^\/[^\s]*$/.test(app.shot) || /^https:\/\/[^\s]+$/.test(app.shot))) ? app.shot : null;
/** 작은 첫 화면 사진(.ss-thumb). 사진이 없으면 이모지. size: "" | xs */
export function fillThumb(el, app) {
  const src = app && shotUrl(app);
  el.classList.toggle("ss-thumb--empty", !src);
  el.replaceChildren(src ? h("img", { src, alt: "", loading: "lazy" }) : (app ? iconText(app) : ""));
  return el;
}
export const thumbEl = (app, size = "") => fillThumb(h("span", { class: "ss-thumb" + (size ? ` ss-thumb--${size}` : ""), "aria-hidden": "true" }), app);
/** 앱 카드(.ss-appcard): 첫 화면 사진(없으면 "화면 준비 중") + 이름. mod: flow | lg | plain, step: 순서 번호, sub: 아래 작은 글 */
export function appCardEl(app, { tag = "a", mod = "", name, step, sub, ...attrs } = {}) {
  const src = shotUrl(app);
  const shot = src
    ? h("span", { class: "ss-appcard__shot" }, h("img", { src, alt: "", loading: "lazy" }))
    : h("span", { class: "ss-appcard__shot ss-appcard__shot--empty" }, h("i", { "aria-hidden": "true", text: iconText(app) }), h("small", { text: "화면 준비 중" }));
  if (step != null) shot.append(h("span", { class: "ss-appcard__step", text: String(step) }));
  return h(tag, { class: "ss-appcard" + (mod ? ` ss-appcard--${mod}` : ""), ...(tag === "button" ? { type: "button" } : {}), ...attrs },
    shot, h("span", { class: "ss-appcard__name", text: name ?? app.name }), sub ? h("span", { class: "ss-appcard__sub", text: sub }) : "");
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
  const ver = q("[data-service-version]");   // "쌤허브" 글씨 옆 버전 배지
  if (ver) { ver.textContent = `v${SERVICE_VERSION}`; ver.setAttribute("aria-label", `쌤허브 버전 ${SERVICE_VERSION}`); ver.hidden = false; }
  const who = hub.profile.display_name || "선생님";
  const name = q("[data-user-name]"); if (name) name.textContent = who;
  if (hub.profile.role === "admin") {
    const b = q("[data-role]"); if (b) { b.textContent = "관리자"; b.className = "ss-badge ss-badge--admin"; }
    const a = q("[data-admin-only]"); if (a) a.hidden = false;
  }
  q("[data-logout]")?.addEventListener("click", () => hub.logout());
  return who;
}

/** 수업 흐름 학생 화면에 "바뀌었다"는 신호를 보낸다(학생 화면은 신호를 받으면 서버에서 상태를 다시 읽는다) */
const flowChannels = new Map();
export async function notifyFlow(hub, channelKey) {
  if (!channelKey) return;
  if (!flowChannels.has(channelKey)) {
    const ch = hub.sb.channel(`flow-${channelKey}`);
    const ready = new Promise((ok) => { ch.subscribe((s) => { if (s === "SUBSCRIBED") ok(); }); setTimeout(ok, 3000); });
    flowChannels.set(channelKey, { ch, ready });
  }
  const { ch, ready } = flowChannels.get(channelKey);
  await ready;
  ch.send({ type: "broadcast", event: "switch", payload: {} }).catch(() => {});
}

/** 학생 명단·내 정보 화면의 진행 중 띠(#strip-live): 진행 중인 수업이 있을 때만 보이고, QR·수업 종료(5초 되돌리기)를 할 수 있다 */
export async function mountLiveStrip(hub, openInvite) {
  const strip = document.querySelector("#strip-live");
  if (!strip) return;
  const { data: f } = await hub.sb.from("lesson_flows")
    .select("id,title,current_step,channel_key,lesson_flow_steps(position,app_slug,title)").eq("is_live", true).maybeSingle();
  if (!f) return;
  const st = (f.lesson_flow_steps || []).find((s) => s.position === f.current_step) || f.lesson_flow_steps?.[0];
  let app = null;
  if (st) { const r = await hub.sb.from("apps").select("slug,name,icon,color,shot").eq("slug", st.app_slug).maybeSingle(); app = r.data || { slug: st.app_slug, name: st.app_slug }; }
  strip.querySelector("[data-live-name]").textContent = f.title;
  fillThumb(strip.querySelector("[data-now-icon]"), app);
  strip.querySelector("[data-now-name]").textContent = app ? app.name : "";
  strip.hidden = false;
  strip.querySelector("[data-qr]").onclick = () => openInvite(hub, { appSlug: "flow", contentId: f.id, title: f.title });
  const setLive = async (live) => {
    const r = await hub.sb.rpc("lesson_flow_set_live", { p_flow_id: f.id, p_live: live });
    if (r.error) return false;
    notifyFlow(hub, f.channel_key); strip.hidden = !live; return true;
  };
  strip.querySelector("[data-end]").onclick = async () => {
    if (!(await setLive(false))) { SSUI.toast("수업을 끝내지 못했어요. 다시 시도해 주세요."); return; }
    SSUI.toast("수업을 종료했어요", { action: "되돌리기 (5초)", timeout: 5000, onAction: async () => { if (!(await setLive(true))) SSUI.toast("되돌리지 못했어요. 홈에서 다시 시작해 주세요."); } });
  };
}
