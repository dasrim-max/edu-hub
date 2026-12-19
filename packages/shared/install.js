// 쌤허브 공통 웹앱 설치(태블릿·휴대폰 홈 화면 아이콘). 안드로이드·크롬은 [📲 앱으로 설치] 단추, 아이패드·아이폰(사파리)은 "홈 화면에 추가" 안내.
// 설치한 앱은 QR 주소를 따로 받지 못할 때가 있어(아이패드), 선생님 PC 화면의 연결 코드 8글자를 넣어 잇는 창도 함께 준다.
// (섬피스 바다모험 install.js 를 옮김, 2026-12-19)
//   import { registerSW, installButton, askLinkCode, isTouch } from "/shared/install.js";   // 앱 첫 모듈에서 일찍 불러야 설치 신호를 놓치지 않음
//   registerSW(new URL("../sw.js", import.meta.url), new URL("../", import.meta.url));     // 앱 폴더의 서비스 워커(틀: docs/쌤허브-앱-개발-공통.md)
//   const btn = installButton({ appName: "섬피스" });   // 이미 설치해 열었으면 null
//   askLinkCode({ onCode: (code) => … });
// 앱이 할 일: 앱 폴더에 manifest.webmanifest(아이콘 192·512) 와 sw.js, <link rel="manifest">.
import { h } from "./ui.js";
import { openModal, errorBox } from "./dialog.js";
import { CODE_LEN, normCode } from "./relay.js";

const nav = typeof navigator === "undefined" ? { userAgent: "", platform: "", maxTouchPoints: 0 } : navigator;
const mm = (q) => (typeof matchMedia === "function" ? matchMedia(q).matches : false);
const ua = nav.userAgent || "";
export const isIOS = /iP(hone|ad|od)/.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
/** 홈 화면 아이콘으로 연 앱(주소창 없음) */
export const standalone = mm("(display-mode: standalone)") || nav.standalone === true;
/** 손가락으로 쓰는 기기(태블릿·휴대폰): 마우스가 있는 PC 가 아니면 */
export const isTouch = isIOS || /Android/.test(ua) || (mm("(pointer: coarse)") && !mm("(any-pointer: fine)"));

// 설치 신호(beforeinstallprompt)는 화면이 뜬 직후 한 번만 오므로 이 파일을 불러올 때 바로 받아 둔다
let deferred = null;
const listeners = new Set();
if (typeof addEventListener === "function") {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; listeners.forEach((f) => f()); });
  addEventListener("appinstalled", () => { deferred = null; listeners.forEach((f) => f()); });
}

/** 화면 파일을 저장해 두는 서비스 워커 등록(안 되어도 화면은 그대로). swUrl·scopeUrl 은 URL 또는 경로 */
export function registerSW(swUrl, scopeUrl) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator) || !window.isSecureContext) return;
  const path = (u) => (u instanceof URL ? u.pathname : String(u));
  navigator.serviceWorker.register(path(swUrl), scopeUrl ? { scope: path(scopeUrl) } : undefined).catch(() => {});
}

/**
 * [📲 앱으로 설치](안드로이드·크롬, 설치할 수 있을 때만 보임) 또는 [홈 화면에 추가](아이패드·아이폰: 안내 창). 이미 설치해 열었으면 null.
 * @param {{ appName?: string, className?: string }} [o]  className 은 앱 메뉴 단추 모양을 맞출 때(ss-btn 에 더함)
 */
export function installButton({ appName = "앱", className = "" } = {}) {
  if (standalone) return null;
  const cls = `ss-btn${className ? ` ${className}` : ""}`;
  if (isIOS) return h("button", { class: cls, type: "button", text: "홈 화면에 추가", onclick: () => iosTip(appName) });
  const btn = h("button", { class: cls, type: "button", text: "📲 앱으로 설치", hidden: !deferred, onclick: async () => {
    const ev = deferred;
    if (!ev) return;
    deferred = null;
    btn.hidden = true;
    ev.prompt();
    await ev.userChoice.catch(() => null);
  } });
  listeners.add(() => { btn.hidden = !deferred; });
  return btn;
}

function iosTip(appName) {
  const li = (t) => h("li", { text: t });
  openModal({ title: "홈 화면에 추가하기", body: [
    h("ol", { class: "ss-steps" },
      li("사파리 위쪽(또는 아래쪽)의 공유 단추(네모 위 화살표)를 눌러요."),
      li("목록에서 「홈 화면에 추가」를 눌러요."),
      li(`오른쪽 위 「추가」를 누르면 홈 화면에 ${appName} 아이콘이 생겨요.`)),
    h("p", { class: "ss-modal__text", text: "다음부터는 아이콘을 누르면 주소창 없이 앱처럼 열려요." })] });
}

/**
 * 선생님 PC 화면의 연결 코드(8글자)를 넣어 잇는 창. 맞으면 onCode(코드).
 * @param {{ onCode: (code: string) => void, title?: string, text?: string }} o
 */
export function askLinkCode({ onCode, title = "선생님 PC와 연결", text = "선생님 PC 화면의 QR을 찍어도 되고, QR 아래 연결 코드를 넣어도 돼요." } = {}) {
  const input = h("input", { class: "ss-input ss-code-in", type: "text", maxlength: CODE_LEN + 2, autocomplete: "off", autocapitalize: "characters", "aria-label": "연결 코드", placeholder: "예) K7M2 QX4P" });
  const err = h("div", { class: "ss-code-err", "aria-live": "polite" });
  const go = () => {
    const code = normCode(input.value);
    if (!code) { err.replaceChildren(errorBox(`선생님 PC 화면의 연결 코드 ${CODE_LEN}글자를 넣어 주세요.`)); return; }
    modal.close(true);
    onCode?.(code);
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  const modal = openModal({ title, body: [h("p", { class: "ss-modal__text", text }), input, err],
    foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => modal.close(false) }),
      h("button", { class: "ss-btn ss-btn--main", type: "button", text: "연결", onclick: go })] });
  setTimeout(() => input.focus(), 50);
  return modal;
}
