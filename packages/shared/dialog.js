// 공통 확인 창·팝업·상태 상자. 앱은 부르기만 하고, 모양(ss- 클래스)·문구 틀·동작은 여기서만 정한다.
// 브라우저 기본 confirm()·alert() 대신 이것을 쓴다. 모든 글자는 textContent 로만 넣는다(제목·문구에 교사·학생이 쓴 글이 들어와도 안전).
//
//   import { ask, openModal, openDrawer, errorBox, emptyBox, loadingBox } from "/shared/dialog.js";
//   if (await ask({ title: "보드를 지울까요?", text: "지우면 되돌릴 수 없어요.", ok: "지우기", danger: true })) { … }
//   const m = openModal({ title: "새 카드", body: formEl, foot: [saveBtn] });   m.close();
//   list.replaceChildren(loadingBox());  …  list.replaceChildren(errorBox("불러오지 못했어요.", reload));  list.replaceChildren(emptyBox("카드가 없어요", "+ 를 눌러 만들어 보세요."));
//
// 학생 화면에서는 { large: true }(글자 20px·버튼 52px 이상). 팝업은 맨 위 하나만 Esc·바깥 누르기로 닫힌다.
import { h } from "./ui.js";
import { ensureDesignCss } from "./design.js";

const stack = [];   // 열린 팝업(맨 뒤가 맨 위)
let seq = 0;

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function asNodes(v) {
  return (Array.isArray(v) ? v : [v]).flat().filter((x) => x != null && x !== false)
    .map((x) => (x.nodeType ? x : h("p", { class: "ss-modal__text", text: String(x) })));
}

function onKey(e) {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (e.key === "Escape" && top.dismissible) { e.preventDefault(); top.close(undefined); return; }
  if (e.key !== "Tab" || top.modeless) return;   // 뒤 화면을 쓰는 옆 창은 포커스를 가두지 않음
  // 포커스가 팝업 밖으로 나가지 않게 가둔다
  const items = [...top.el.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
  if (!items.length) { e.preventDefault(); return; }
  const first = items[0], last = items[items.length - 1];
  if (!top.el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function open({ kind, title, body, foot, wide, large, dismissible, onClose, label, focus, modeless = false, see = false }) {
  ensureDesignCss();
  const id = `ss-dlg-${++seq}`;
  const lastFocus = document.activeElement;
  let resolve;
  const closed = new Promise((ok) => { resolve = ok; });
  const closeBtn = dismissible ? h("button", { class: "ss-btn ss-btn--sm", type: "button", "aria-label": "닫기", text: "닫기", onclick: () => api.close(undefined) }) : null;
  const bodyEl = h("div", { class: "ss-modal__body" }, asNodes(body));
  const footEl = h("div", { class: "ss-modal__foot" }, foot ? asNodes(foot) : []);
  if (!foot) footEl.hidden = true;
  const panel = h("div", { class: kind === "drawer" ? `ss-drawer${wide ? " ss-drawer--wide" : ""}${see ? " ss-drawer--see" : ""}` : `ss-modal${wide ? " ss-modal--wide" : ""}${large ? " ss-modal--large" : ""}` },
    h("div", { class: "ss-modal__head" }, h("h2", { id, text: title || "" }), closeBtn),
    bodyEl, footEl);
  const el = h("div", { class: kind === "drawer" ? `ss-scrim ss-scrim--drawer${modeless ? " ss-scrim--modeless" : ""}` : "ss-scrim", role: label === "alert" ? "alertdialog" : "dialog", "aria-modal": String(!modeless), "aria-labelledby": id }, panel);
  // 바깥(어두운 곳)을 눌러 닫기: 누르기 시작과 끝이 모두 바깥일 때만(글자를 드래그하다 벗어나도 닫히지 않게)
  let downOnScrim = false;
  el.addEventListener("pointerdown", (e) => { downOnScrim = e.target === el; });
  el.addEventListener("click", (e) => { if (dismissible && e.target === el && downOnScrim) api.close(undefined); });

  const entry = { el, dismissible, modeless, close: (r) => api.close(r) };
  const api = {
    el, body: bodyEl, foot: footEl, closed,
    /** 제목 바꾸기(열린 채로 내용을 바꿀 때) */
    setTitle(t) { panel.querySelector(`#${id}`).textContent = t || ""; },
    close(result) {
      const i = stack.indexOf(entry);
      if (i < 0) return;
      stack.splice(i, 1);
      el.remove();
      if (!stack.length) document.removeEventListener("keydown", onKey, true);
      try { lastFocus?.focus?.(); } catch { /* 포커스를 돌릴 수 없으면 무시 */ }
      try { onClose?.(result); } finally { resolve(result); }
    },
  };
  if (!stack.length) document.addEventListener("keydown", onKey, true);
  stack.push(entry);
  document.body.append(el);
  const target = (typeof focus === "string" ? panel.querySelector(focus) : focus) || panel.querySelector(".ss-modal__foot .ss-btn--main, .ss-modal__foot .ss-btn") || closeBtn || panel;
  if (target === panel) panel.setAttribute("tabindex", "-1");
  target.focus();
  return api;
}

/**
 * 팝업 창. { title, body(요소·글·그 배열), foot(버튼 요소 배열), wide, large, dismissible = true, onClose(result) }
 * 돌려주는 값: { el, body, foot, close(result), closed(Promise) }
 */
export function openModal({ title = "", body = [], foot = null, wide = false, large = false, dismissible = true, onClose = null } = {}) {
  return open({ kind: "modal", title, body, foot, wide, large, dismissible, onClose });
}

/**
 * 오른쪽에서 미끄러져 나오는 옆 창(보드 설정처럼 화면을 가리지 않고 덧붙이는 것). 사용법은 openModal 과 같다.
 *   wide: true     폭 560px(기본 420px)
 *   modeless: true 뒤 화면을 어둡게 하지 않고 그대로 누를 수 있게(바깥 누르기로 닫히지 않음, Esc·닫기 단추로 닫음).
 *                  옆 창을 띄운 채 뒤에서 고르는 것(예: 문제 미리 보기)에 쓴다
 *   see: true      옆 창 바탕을 조금 투명(90%, 뒤를 1px 흐리게)하게 해 뒤가 비쳐 보이게, 넓은 화면에서는 둘레 12px 띄움. 안의 카드는 불투명하게 그 앱이 그린다
 * 돌려주는 값에 setTitle(글) 이 더 있다.
 */
export function openDrawer({ title = "", body = [], foot = null, dismissible = true, onClose = null, wide = false, modeless = false, see = false } = {}) {
  return open({ kind: "drawer", title, body, foot, wide, large: false, dismissible, onClose, modeless, see });
}

/**
 * 확인 창. 누르면 true, 취소·Esc·바깥 누르기면 false.
 * { title, text, ok = "확인", cancel = "취소", danger = false(지우기처럼 되돌리기 어려운 일: 빨간 버튼 + 처음 포커스는 취소), info = false(안내만: 취소 버튼 없음), large }
 */
export function ask({ title = "확인해 주세요", text = "", ok = "확인", cancel = "취소", danger = false, info = false, large = false } = {}) {
  return new Promise((resolve) => {
    const okBtn = h("button", { class: `ss-btn ${danger ? "ss-btn--danger" : "ss-btn--main"}`, type: "button", text: ok, onclick: () => m.close(true) });
    const cancelBtn = info ? null : h("button", { class: "ss-btn", type: "button", text: cancel, onclick: () => m.close(false) });
    const m = open({
      kind: "modal", title, body: text ? [text] : [], foot: [cancelBtn, okBtn], large, dismissible: true,
      label: danger ? "alert" : "dialog", focus: danger && cancelBtn ? cancelBtn : okBtn,
      onClose: (r) => resolve(r === true),
    });
  });
}

/** 오류 상자(빨간 알림). retry 를 주면 "다시 시도" 버튼이 붙는다. 앱이 원하는 자리에 넣는다 */
export function errorBox(text = "불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.", retry = null) {
  return h("div", { class: "ss-alert ss-alert--error ss-errbox", role: "alert" },
    h("span", { class: "ss-errbox__text", text }),
    typeof retry === "function" ? h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "다시 시도", onclick: retry }) : null);
}

/** 빈 상태 상자(점선 칸 + 제목 + 안내 한 줄) */
export function emptyBox(title = "아직 아무것도 없어요", text = "") {
  return h("div", { class: "ss-empty" }, h("b", { text: title }), text ? h("span", { text }) : null);
}

/** 불러오는 중 상자(돌아가는 표시 + 글). 스크린 리더에는 상태로 읽힌다 */
export function loadingBox(text = "불러오는 중이에요") {
  return h("div", { class: "ss-loading", role: "status", "aria-live": "polite" }, h("span", { class: "ss-spinner", "aria-hidden": "true" }), h("span", { text }));
}
