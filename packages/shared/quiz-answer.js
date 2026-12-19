// 쌤허브 문제 만들기: 학생 화면의 문제 글자와 답 입력칸(화면 숫자판). 게임 앱 학생 화면에 넣는다.
//   import { renderQuestion, mountAnswer } from "/shared/quiz-answer.js";
//   renderQuestion(document.querySelector("#q"), q);              // q.s 의 [2 5/12] 를 교과서처럼 쌓은 분수로
//   const box = mountAnswer({ root: "#ans", q, onSubmit: (value) => me.call("app-student", { action: "answer", value }) });
//   box.clear(); box.setDisabled(true);
// 답 형식은 q.f 를 따른다(quiz.js 의 isRight 와 같은 값):
//   정수(없음)·"dec" → 칸 하나(소수는 숫자판 "." 단추), 값은 글자 "15"·"2.4"
//   "frac" → 자연수(점선, 비워도 됨)·분자·분모 세 칸, 값은 { w, n, d }
//   "two"  → 두 칸 사이에 단위(q.u), 값은 [앞, 뒤]
//   q.u 가 글자(도형 문제의 "cm²"·"°" 등)면 칸 옆에 단위를 보여 준다
//   "text"   → 글자 입력 칸 + 확인(문제 꾸러미 단답, 기기 글자판), 값은 글자
//   "choice" → 보기 단추(q.c). **한 번 누르면 바로 onSubmit(고른 보기 글자)** 하고 단추를 잠근다. 번호 글쇠 1~5 도 된다.
//              채점 결과를 보여 주려면 box.mark(정답 보기 글자) — 고른 것이 정답이면 강조색, 틀리면 빨강, 정답 보기는 강조색.
//              다음 문제는 mountAnswer 를 새로 부르거나 box.clear().
// 숫자는 화면 숫자판으로 넣는다(태블릿 글자판이 문제를 가리지 않게). 컴퓨터 글자판의 숫자·⌫·Enter·Tab(다음 칸)·"."도 된다.
// 학생 화면 규칙(글자 20px 이상, 단추 52px 이상)을 지킨다. 문제·답 글자는 textContent 로만 넣는다.
import { h } from "./ui.js";
import { ensureDesignCss } from "./design.js";
import { questionText } from "./quiz-text.js";   // quiz.js 가 아니라 가벼운 파일(학생 화면이 문제 만들기 파일을 받지 않게)
import { drawFigure } from "./quiz-figure.js";

/** 글자 안의 [w n/d] 를 쌓은 분수로 바꾼 조각들 */
function richParts(s) {
  const parts = [];
  let last = 0;
  for (const m of s.matchAll(/\[(?:(\d+) )?(\d+)\/(\d+)\]/g)) {
    if (m.index > last) parts.push(document.createTextNode(s.slice(last, m.index)));
    parts.push(h("span", { class: "ss-frac", role: "math", "aria-label": `${m[1] ? `${m[1]}과 ` : ""}${m[3]}분의 ${m[2]}` },
      m[1] ? h("span", { class: "ss-frac__w", text: m[1] }) : null,
      h("span", { class: "ss-frac__nd" }, h("span", { text: m[2] }), h("span", { class: "ss-frac__bar" }), h("span", { text: m[3] }))));
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push(document.createTextNode(s.slice(last)));
  return parts;
}

/** q.s(없으면 questionText(q))를 그린다. [w n/d] 는 쌓은 분수. q.g(도형 그림 설명)가 있으면 글 위에 그림 */
export function renderQuestion(el, q) {
  el.classList.add("ss-qtext");
  const fig = q?.g ? drawFigure(q.g) : null;
  el.replaceChildren(...(fig ? [fig] : []), ...richParts(q?.s || questionText(q || {})));
  return el;
}

const NAMES = { frac: ["자연수", "분자", "분모"], two: null, dec: ["답"], int: ["답"] };
const MAX = 6;   // 칸 하나에 넣을 수 있는 글자 수(소수점 포함은 8)

/**
 * @param {object} o
 * @param {string|Element} o.root
 * @param {object} o.q            makeQuestion 이 만든 문제(정답 a 는 없어도 됨 — f·u 만 씀)
 * @param {(value) => any} o.onSubmit  "확인"을 누르면. 값이 덜 찼으면 부르지 않고 안내만
 * @param {string} [o.submitLabel="확인"]
 */
export function mountAnswer({ root, q, onSubmit, submitLabel = "확인" } = {}) {
  ensureDesignCss();
  const host = typeof root === "string" ? document.querySelector(root) : root;
  if (!host) throw new Error("mountAnswer: root 를 찾지 못했어요.");
  const f = q?.f || "int";
  if (f === "choice") return mountChoice(host, q, onSubmit);
  if (f === "text") return mountText(host, q, onSubmit, submitLabel);
  const n = f === "frac" ? 3 : f === "two" ? 2 : 1;
  const names = f === "two" ? (q.u || ["", ""]).map((u) => `${u} 칸`) : NAMES[f];
  let vals = Array(n).fill(""), cur = f === "frac" ? 1 : 0, disabled = false, hintText = "";

  const el = h("div", { class: "ss-ans", role: "group", "aria-label": "답 넣기" });
  host.replaceChildren(el);
  const boxes = vals.map((_, i) => h("button", { type: "button", class: `ss-ans__box${f === "frac" && i === 0 ? " ss-ans__box--opt" : ""}`,
    "aria-label": names[i], onclick: () => { cur = i; hintText = ""; draw(); } }));
  let row;
  if (f === "frac") row = h("div", { class: "ss-ans__row" }, boxes[0], h("span", { class: "ss-ans__frac" }, boxes[1], h("span", { class: "ss-frac__bar" }), boxes[2]));
  else if (f === "two") row = h("div", { class: "ss-ans__row" }, boxes[0], h("span", { class: "ss-ans__unit", text: q.u?.[0] || "" }), boxes[1], h("span", { class: "ss-ans__unit", text: q.u?.[1] || "" }));
  else row = h("div", { class: "ss-ans__row" }, boxes[0], typeof q.u === "string" ? h("span", { class: "ss-ans__unit", text: q.u }) : null);   // 도형 문제는 단위(cm² 등)
  const hint = h("p", { class: "ss-ans__hint", "aria-live": "polite" });
  const key = (label, act, cls = "", off = false) => h("button", { type: "button", class: `ss-ans__key ${cls}`, disabled: off || null, onclick: act }, label);
  const pad = h("div", { class: "ss-ans__pad" },
    ...["7", "8", "9"].map((d) => key(d, () => put(d))), key("⌫", back, "", false),
    ...["4", "5", "6"].map((d) => key(d, () => put(d))), key("다음 칸", next, "ss-ans__key--sm", n === 1),
    ...["1", "2", "3"].map((d) => key(d, () => put(d))), key(".", () => put("."), "", f !== "dec"),
    key("0", () => put("0")), key(submitLabel, submit, "ss-ans__key--go"), key("처음", clear, "ss-ans__key--sm"));
  el.append(row, hint, pad);

  function put(ch) {
    if (disabled) return;
    let v = vals[cur];
    if (ch === ".") { if (f !== "dec" || v.includes(".")) return; v = (v || "0") + "."; }
    else { if (v.replace(".", "").length >= MAX) return; v = v === "0" ? ch : v + ch; }
    vals[cur] = v; hintText = ""; draw();
  }
  function back() { if (disabled) return; vals[cur] = vals[cur].slice(0, -1); hintText = ""; draw(); }
  function next() { if (disabled || n === 1) return; cur = (cur + 1) % n; hintText = ""; draw(); }
  function clear() { vals = Array(n).fill(""); cur = f === "frac" ? 1 : 0; hintText = ""; draw(); }
  const value = () => (f === "frac" ? { w: vals[0], n: vals[1], d: vals[2] } : f === "two" ? [...vals] : vals[0]);
  function submit() {
    if (disabled) return;
    const missing = f === "frac" ? (!vals[1] || !vals[2]) && !(vals[0] && !vals[1] && !vals[2])
      : vals.some((v) => !v || v.endsWith("."));
    if (missing) { hintText = f === "frac" ? "분자와 분모를 모두 넣어 주세요" : n > 1 ? "두 칸을 모두 넣어 주세요" : "답을 넣어 주세요"; draw(); return; }
    onSubmit?.(value());
  }
  function draw() {
    boxes.forEach((b, i) => { b.textContent = vals[i] || " "; b.classList.toggle("is-on", i === cur && !disabled); b.disabled = disabled; });
    hint.textContent = hintText || (f === "frac" ? (cur === 0 ? "자연수를 넣어요(없으면 비워요)" : cur === 1 ? "분자를 넣어요" : "분모를 넣어요") : "");
    pad.querySelectorAll("button").forEach((b) => { if (disabled) b.disabled = true; else if (!(b.textContent === "." && f !== "dec") && !(b.textContent === "다음 칸" && n === 1)) b.disabled = false; });
  }
  function onKey(e) {
    if (disabled || !el.isConnected || e.target.closest?.("input, textarea, [contenteditable]")) return;
    if (/^\d$/.test(e.key)) put(e.key);
    else if (e.key === ".") put(".");
    else if (e.key === "Backspace") back();
    else if (e.key === "Enter") submit();
    else if (e.key === "Tab" && n > 1) { e.preventDefault(); next(); }
    else return;
    e.preventDefault();
  }
  document.addEventListener("keydown", onKey);
  draw();
  return {
    el,
    value,
    clear,
    setDisabled(v) { disabled = !!v; draw(); },
    mark() {},   // 객관식만 씀
    destroy() { document.removeEventListener("keydown", onKey); el.remove(); },
  };
}

/** 단답(문제 꾸러미): 글자 입력 칸 + 확인. 기기의 글자판을 쓴다(한글·영어). 값은 글자 */
function mountText(host, q, onSubmit, submitLabel) {
  let disabled = false;
  const input = h("input", { class: "ss-input ss-ans__text", type: "text", maxlength: 60, autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": "답" });
  const hint = h("p", { class: "ss-ans__hint", "aria-live": "polite" });
  const go = h("button", { type: "button", class: "ss-ans__key ss-ans__key--go ss-ans__send", text: submitLabel, onclick: submit });
  const el = h("div", { class: "ss-ans ss-ans--text", role: "group", "aria-label": "답 넣기" }, input, hint, go);
  host.replaceChildren(el);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
  function submit() {
    if (disabled) return;
    const v = input.value.trim();
    if (!v) { hint.textContent = "답을 넣어 주세요"; input.focus(); return; }
    hint.textContent = "";
    onSubmit?.(v);
  }
  setTimeout(() => input.focus(), 0);
  return {
    el,
    value: () => input.value.trim(),
    clear() { input.value = ""; hint.textContent = ""; },
    setDisabled(v) { disabled = !!v; input.disabled = disabled; go.disabled = disabled; },
    mark() {},
    destroy() { el.remove(); },
  };
}

/** 객관식: 보기 단추. 한 번 누르면 바로 제출하고 잠김 */
function mountChoice(host, q, onSubmit) {
  const c = (q.c || []).map(String);
  const plain = (x) => x.replace(/\[|\]/g, "");
  const layout = c.length === 3 && c.every((x) => plain(x).length <= 3) ? " ss-ans__choices--3"
    : c.length > 4 || c.some((x) => plain(x).length > 8) ? " ss-ans__choices--list" : "";
  let picked = -1, disabled = false;
  const btns = c.map((x, i) => h("button", { type: "button", class: "ss-ans__choice", "aria-label": `${i + 1}번 ${plain(x)}`, onclick: () => choose(i) },
    h("span", { class: "ss-ans__num", text: String(i + 1) }), h("span", { class: "ss-ans__ctext" }, ...richParts(x))));
  const el = h("div", { class: "ss-ans ss-ans--choice", role: "group", "aria-label": "보기 고르기" },
    h("div", { class: `ss-ans__choices${layout}` }, ...btns));
  host.replaceChildren(el);
  function choose(i) {
    if (disabled || !c[i]) return;
    picked = i; disabled = true; draw();
    onSubmit?.(c[i]);
  }
  function draw() {
    btns.forEach((b, i) => { b.disabled = disabled; b.classList.toggle("is-pick", i === picked); });
  }
  function onKey(e) {
    if (disabled || !el.isConnected || e.target.closest?.("input, textarea, [contenteditable]")) return;
    if (/^[1-9]$/.test(e.key) && Number(e.key) <= c.length) { e.preventDefault(); choose(Number(e.key) - 1); }
  }
  document.addEventListener("keydown", onKey);
  draw();
  return {
    el,
    value: () => (picked < 0 ? null : c[picked]),
    clear() { picked = -1; disabled = false; btns.forEach((b) => b.classList.remove("is-right", "is-wrong")); draw(); },
    setDisabled(v) { disabled = !!v; draw(); },
    /** 채점 결과 보이기: answer = 정답 보기 글자 */
    mark(answer) {
      btns.forEach((b, i) => {
        b.classList.toggle("is-right", c[i] === String(answer));
        b.classList.toggle("is-wrong", i === picked && c[i] !== String(answer));
      });
    },
    destroy() { document.removeEventListener("keydown", onKey); el.remove(); },
  };
}
