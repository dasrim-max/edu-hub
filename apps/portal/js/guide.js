// 선생님 그림 안내(/guide-students.html): 한 단계씩 보여 주는 따라 하기.
// 자바스크립트가 없으면 모든 단계가 이어서 보인다(이 파일이 한 단계만 남기고 숨긴다).
// 주소 #step-3 으로 바로 그 단계, 키보드 ←·→ 로도 넘긴다. 글자는 textContent 로만 넣는다.
const root = document.querySelector("[data-guide]");
const steps = [...root.querySelectorAll("[data-step]")];
const nav = root.querySelector("[data-guide-nav]");
const prev = root.querySelector("[data-guide-prev]"), next = root.querySelector("[data-guide-next]");
const dotsBox = root.querySelector("[data-guide-dots]");
const progress = root.querySelector("[data-guide-progress]");
const count = root.querySelector("[data-guide-count]"), bar = root.querySelector("[data-guide-bar]");

root.classList.add("is-paged");
nav.hidden = false;
progress.hidden = false;

const dots = steps.map((s, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "gd-dot";
  b.setAttribute("aria-label", `${i + 1}단계로`);
  b.addEventListener("click", () => go(i, true));
  dotsBox.append(b);
  return b;
});

let cur = 0;
function go(i, focus = false) {
  cur = Math.max(0, Math.min(steps.length - 1, i));
  steps.forEach((s, k) => { s.hidden = k !== cur; });
  dots.forEach((d, k) => d.setAttribute("aria-current", k === cur ? "step" : "false"));
  prev.disabled = cur === 0;
  next.hidden = cur === steps.length - 1;
  count.textContent = `${cur + 1} / ${steps.length}`;
  bar.value = cur + 1; bar.max = steps.length;
  history.replaceState(null, "", `#${steps[cur].id}`);
  if (focus) { steps[cur].querySelector("h2")?.setAttribute("tabindex", "-1"); steps[cur].querySelector("h2")?.focus({ preventScroll: true }); }
  root.scrollIntoView({ block: "start" });
}
prev.addEventListener("click", () => go(cur - 1, true));
next.addEventListener("click", () => go(cur + 1, true));
addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, select, summary")) return;
  if (e.key === "ArrowRight") go(cur + 1, true);
  if (e.key === "ArrowLeft") go(cur - 1, true);
});
const fromHash = () => steps.findIndex((s) => `#${s.id}` === location.hash);
addEventListener("hashchange", () => { const i = fromHash(); if (i >= 0 && i !== cur) go(i); });
const start = fromHash();
go(start >= 0 ? start : 0);
