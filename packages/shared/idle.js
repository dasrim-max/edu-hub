// 자동 로그아웃: 마지막 조작 뒤 minutes분. 만료 warnSeconds초 전에 안내하고 "계속 쓸래요"로 연장한다.
// 여러 탭은 localStorage의 마지막 조작 시각을 함께 본다. 결과 화면만 보는 앱은 viewOnly로 끈다(관람 모드).
import { h, ensureStyle } from "./ui.js";
import { idlePhase } from "./util.js";

const KEY = "hub:lastActive";

// onTouch: 조작이 있을 때 touchEveryMs 간격으로 부르는 함수(학생 세션을 서버에서 연장할 때 쓴다)
export function startIdleLogout(hub, { minutes = 20, warnSeconds = 60, viewOnly = false, onTouch = null, touchEveryMs = 5 * 60e3 } = {}) {
  if (viewOnly) return { stop() {}, extend() {} };
  ensureStyle();
  const timeoutMs = minutes * 60e3, warnMs = warnSeconds * 1e3;
  let last = Date.now(), lastWrite = 0, lastTouch = Date.now(), dlg = null, countEl = null, done = false;

  const mark = () => {
    last = Date.now();
    if (last - lastWrite > 1000) { lastWrite = last; try { localStorage.setItem(KEY, String(last)); } catch { /* 저장 불가면 이 탭만 기준 */ } }
    maybeTouch();
    if (dlg) hideWarn();
  };
  const maybeTouch = () => {
    if (onTouch && last - lastTouch >= touchEveryMs) { lastTouch = last; Promise.resolve(onTouch()).catch(() => {}); }
  };
  const syncFromOtherTabs = () => {
    try { const v = Number(localStorage.getItem(KEY)); if (v > last) last = v; } catch { /* 무시 */ }
  };
  const showWarn = (secLeft) => {
    if (!dlg) {
      countEl = h("b", { text: String(secLeft) });
      dlg = h("dialog", { class: "hub-dialog", "aria-live": "assertive" },
        h("h2", { text: "곧 자동 로그아웃돼요" }),
        h("p", {}, countEl, "초 뒤에 로그아웃됩니다."),
        h("div", { class: "hub-row" }, h("button", { class: "hub-btn hub-primary", type: "button", text: "계속 쓸래요", onclick: mark })));
      dlg.addEventListener("cancel", (e) => { e.preventDefault(); mark(); });
      document.body.append(dlg);
      dlg.showModal();
    } else countEl.textContent = String(secLeft);
  };
  function hideWarn() { if (dlg) { dlg.close(); dlg.remove(); dlg = null; countEl = null; } }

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
    else if (dlg) hideWarn();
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
