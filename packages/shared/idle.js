// 자동 로그아웃: 마지막 조작 뒤 minutes분. 만료 warnSeconds초 전에 안내하고 "계속 쓸래요"로 연장한다.
// 여러 탭은 localStorage의 마지막 조작 시각을 함께 본다. 결과 화면만 보는 앱은 viewOnly로 끈다(관람 모드).
// 경고 창은 공통 팝업(packages/shared/ui/js/idle.js 의 SSIdle 과 같은 구성·문구)이고, 색·모서리·글꼴은 --pop-*(앱 스타일)를 따른다.
// 모듈로 된 화면(포털·앱)은 이 모듈을, 일반 스크립트 화면은 SSIdle 을 쓴다. 이 모듈은 틀(iframe) 안 앱의 조작과 여러 탭도 함께 본다.
import { h } from "./ui.js";
import { ensureDesignCss } from "./design.js";
import { idlePhase } from "./util.js";

const KEY = "hub:lastActive";

// onTouch: 조작이 있을 때 touchEveryMs 간격으로 부르는 함수(학생 세션을 서버에서 연장할 때 쓴다)
export function startIdleLogout(hub, { minutes = 20, warnSeconds = 60, viewOnly = false, onTouch = null, touchEveryMs = 5 * 60e3 } = {}) {
  if (viewOnly) return { stop() {}, extend() {} };
  ensureDesignCss();
  const timeoutMs = minutes * 60e3, warnMs = warnSeconds * 1e3;
  let last = Date.now(), lastWrite = 0, lastTouch = Date.now(), box = null, countEl = null, lastFocus = null, done = false;

  const mark = () => {
    last = Date.now();
    if (last - lastWrite > 1000) { lastWrite = last; try { localStorage.setItem(KEY, String(last)); } catch { /* 저장 불가면 이 탭만 기준 */ } }
    maybeTouch();
    if (box) hideWarn();
  };
  const maybeTouch = () => {
    if (onTouch && last - lastTouch >= touchEveryMs) { lastTouch = last; Promise.resolve(onTouch()).catch(() => {}); }
  };
  const syncFromOtherTabs = () => {
    try { const v = Number(localStorage.getItem(KEY)); if (v > last) last = v; } catch { /* 무시 */ }
  };
  const showWarn = (secLeft) => {
    if (!box) {
      countEl = h("span", { text: String(secLeft) });
      const keep = h("button", { class: "ss-btn", type: "button", text: "계속 쓸래요", onclick: mark });
      box = h("div", { class: "ss-scrim ss-idle", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "ss-idle-title" },
        h("div", { class: "ss-modal" },
          h("div", { class: "ss-modal__head" }, h("h2", { id: "ss-idle-title", text: "곧 자동 로그아웃돼요" })),
          h("div", { class: "ss-modal__body" },
            h("p", { class: "ss-idle__count", "aria-live": "polite" }, countEl, "초 뒤"),
            h("p", { class: "ss-idle__text", text: "오래 사용하지 않았어요. 계속 쓰려면 아래 버튼을 눌러 주세요." })),
          h("div", { class: "ss-modal__foot" }, keep)));
      lastFocus = document.activeElement;
      document.body.append(box);
      keep.focus();
    } else countEl.textContent = String(secLeft);
  };
  function hideWarn() { if (box) { box.remove(); box = null; countEl = null; lastFocus?.focus?.(); } }

  const events = ["pointerdown", "keydown", "touchstart", "wheel"];
  const opts = { passive: true, capture: true };
  events.forEach((e) => addEventListener(e, mark, opts));
  const timer = setInterval(() => {
    if (done) return;
    syncFromOtherTabs();
    maybeTouch();   // 다른 탭·틀 안의 앱에서 조작한 경우에도 세션을 연장한다
    const idle = Date.now() - last;
    const phase = idlePhase(idle, timeoutMs, warnMs);
    if (phase === "expired") { stop(); hub.logout({ reason: "idle" }); }
    else if (phase === "warn") showWarn(Math.max(1, Math.ceil((timeoutMs - idle) / 1000)));
    else if (box) hideWarn();
  }, 1000);

  function stop() { done = true; clearInterval(timer); events.forEach((e) => removeEventListener(e, mark, opts)); hideWarn(); }
  mark();
  return { stop, extend: mark };
}

/**
 * 틀 안에서 열린 앱용: 안내 창·로그아웃 없이 "조작이 있었다"는 시각만 기록한다.
 * 바깥 화면(수업 흐름)의 startIdleLogout 이 이 값을 보고 남은 시간을 계산한다.
 */
export function relayActivity() {
  let lastWrite = 0;
  const mark = () => {
    const now = Date.now();
    if (now - lastWrite > 1000) { lastWrite = now; try { localStorage.setItem(KEY, String(now)); } catch { /* 무시 */ } }
  };
  const events = ["pointerdown", "keydown", "touchstart", "wheel"];
  const opts = { passive: true, capture: true };
  events.forEach((e) => addEventListener(e, mark, opts));
  mark();
  return { stop() { events.forEach((e) => removeEventListener(e, mark, opts)); }, extend: mark };
}
