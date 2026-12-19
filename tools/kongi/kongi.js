{
/* ===== 할 일 콩이: 앱 코드 (파서 suggestTodo 는 위 스크립트에 있음) ===== */
const $ = (s, r = document) => r.querySelector(s);
// Windows 프로그램(tools/kongi-desktop)으로 열렸는지. 프로그램에서는 preload 가 kongiApp 을 준다
const KAPP = !!window.kongiApp;
if (KAPP) document.documentElement.classList.add("kapp");
// 프로그램 전용 기능(학급 수합 트래커, tools/kongi-desktop/src/collect.js)이 끼어드는 자리. 아티팩트에서는 비어 있어 아무 일도 없다
const hooks = { saved: null, badge: null, detail: null, addExtra: null, addReset: null, alertExtra: null, editOpen: null, editSave: null, group: null, filters: {} };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const WDN = "일월화수목금토";
const todayYmd = () => ymd(new Date());
const parseDay = (d) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd); };
const dayGap = (d) => Math.round((parseDay(d) - day0(new Date())) / 864e5);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function fmtDue(t) {
  if (!t.due) return t.info ? "참고" : "일정 없음";
  const x = parseDay(t.due), g = dayGap(t.due);
  const when = g === 0 ? "오늘" : g === 1 ? "내일" : g === -1 ? "어제" : `${x.getMonth() + 1}/${x.getDate()}(${WDN[x.getDay()]})`;
  return when + (t.time ? " " + t.time : "") + (g > 1 ? ` · D-${g}` : g < -1 ? " · 지남" : "");
}
function dueAt(t) { if (!t.due) return null; const d = parseDay(t.due); if (t.time) { const [h, m] = t.time.split(":").map(Number); d.setHours(h, m); } else d.setHours(23, 59); return d; }

/* ----- 저장: Claude 저장소(본인만) → 안 되면 이 기기 ----- */
const store = { mode: "local", todos: [], doc: null, busy: false, again: false };
const LKEY = "kongi-todos-v1", SKEY = "kongi-settings-v1";
let settings = { autoHide: true, periods: [] };   // 숨김 시간은 처음엔 비어 있음(수정 48: 학교별 시간표 대신 요일별 숨김 시간)
try { const s = JSON.parse(localStorage.getItem(SKEY) || "null"); if (s && Array.isArray(s.periods)) settings = s; } catch {}
// 예전 한 줄 읽기가 남긴 "까지 이은진부장"·"1까지 이은진부장" 같은 제출처 다듬기(수정 101, 콩이 메모 cleanPlace 와 같은 규칙)
function cleanPlace(p) { if (typeof p !== "string") return p; const c = p.replace(/^[0-9.\/\s]*(?:일)?\s*(?:까지|부터|에서|에게|한테)\s+/, "").trim(); return c || p; }
function fixPlaces(list) {
  for (const t of list || []) {
    if (!t) continue;
    if (t.place) t.place = cleanPlace(t.place);
    if (Array.isArray(t.steps)) for (const st of t.steps) if (st && st.place) st.place = cleanPlace(st.place);
  }
  return list;
}
function loadLocal() { try { return fixPlaces(JSON.parse(localStorage.getItem(LKEY) || "[]")); } catch { return []; } }
function saveLocal() { try { localStorage.setItem(LKEY, JSON.stringify(store.todos)); localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {} }
async function initStore() {
  store.todos = loadLocal();
  render();
  const note = (t) => { $("#saveNote").textContent = t; };
  let db = null, user = null;
  try { [db, user] = await Promise.all([claude.use("db"), claude.use("user")]); } catch {}
  const id = user ? await user.id().catch(() => null) : null;
  if (!db || !id) { note("이 컴퓨터에만 저장돼요"); return; }
  store.doc = db.collection("data/users/" + id).doc("todos");
  skinDoc = db.collection("data/users/" + id).doc("skin");
  skinDoc.onSnapshot((s) => { const v = s.exists ? s.data() : null; if ((v?.img && v.img !== skin?.img) || (!v?.img && (v?.bot || "") !== (skin?.bot || "") && !skin?.img)) { skin = v ? { ...v } : null; applySkin(); try { localStorage.setItem("kongi-skin", JSON.stringify(skin)); } catch {} } }, () => {});
  store.mode = "db";
  note("불러오는 중…");
  let first = true;
  const timer = setTimeout(() => note("계정 저장소에 아직 닿지 않았어요. 이 컴퓨터에 먼저 저장해요"), 10000);
  // 데스크톱 콩이와 브라우저 화면이 같은 목록을 실시간으로 함께 봐요
  store.doc.onSnapshot((snap) => {
    const list = snap.exists && Array.isArray(snap.data()?.items) ? snap.data().items : null;
    const st = snap.exists ? snap.data()?.settings : null;
    if (st && Array.isArray(st.periods) && !store.busy && !store.again) { settings = JSON.parse(JSON.stringify(st)); renderClass(); applyAway(); }
    if (!snap.metadata.fromCache) { clearTimeout(timer); note(KAPP ? "이 컴퓨터에 저장돼요 · 하루 한 번 백업" : "내 Claude 계정에 저장돼요 · 콩이와 할 일 화면이 함께 바뀌어요"); }
    if (first && !list) { first = false; if (store.todos.length && !snap.metadata.fromCache) save(); return; }
    first = false;
    if (list && !store.busy && !store.again) { store.todos = fixPlaces(list.map((t) => ({ ...t }))); saveLocal(); render(); }
  }, () => { clearTimeout(timer); store.mode = "local"; note("계정 저장소를 쓸 수 없어 이 컴퓨터에만 저장돼요"); });
}
async function save() {
  saveLocal();
  if (hooks.saved) { try { hooks.saved(); } catch {} }   // 프로그램: 폰 · 동기화가 바뀐 할 일을 올림
  if (store.mode !== "db") return;
  if (store.busy) { store.again = true; return; }
  store.busy = true;
  try { await store.doc.set({ items: JSON.parse(JSON.stringify(store.todos)), settings: JSON.parse(JSON.stringify(settings)) }); } catch { $("#saveNote").textContent = "저장하지 못했어요. 이 컴퓨터에는 남아 있어요"; }
  store.busy = false;
  if (store.again) { store.again = false; save(); }
}
let lastAdded = [];
function addTodo(t) { const id = uid(); lastAdded.push(id); store.todos.push({ id, done: false, info: false, alerted: [], created: Date.now(), ...t }); save(); render(); }
function updTodo(id, patch) { const t = store.todos.find((x) => x.id === id); if (t) Object.assign(t, patch); save(); render(); }
// 하위 단계(수정 32): 묶음의 일정 = 아직 안 끝난 첫 단계의 날짜. 단계를 다 끝내면 묶음도 완료
function nextStep(t) { return (t.steps || []).find((s) => !s.done) || null; }
function toggleStep(t, sid) {
  const steps = (t.steps || []).map((s) => s.id === sid ? { ...s, done: !s.done } : s);
  const nx = steps.find((s) => !s.done), all = !nx;
  updTodo(t.id, { steps, due: nx ? nx.due : t.due, time: nx ? nx.time || null : t.time, alerted: [], ...(all ? { done: true, doneAt: Date.now() } : {}) });
  if (all) toast("모든 단계를 끝냈어요", "되돌리기", () => updTodo(t.id, { done: false }));
}

// 묶음의 단계 하나를 따로 할 일로(수정 86): 날짜·시각·장소·설명·분류·중요도를 가져가고, 5초 되돌리기
function splitStep(t, sid) {
  const s = (t.steps || []).find((x) => x.id === sid); if (!s) return;
  const before = JSON.parse(JSON.stringify(t));
  const steps = t.steps.filter((x) => x.id !== sid), nx = steps.find((x) => !x.done);
  const nt = { id: uid(), title: s.title, due: s.due || null, time: s.time || null, place: s.place || null, memo: [s.note, `「${t.title}」에서 뺌`].filter(Boolean).join("\n"), cat: t.cat, pri: t.pri || null, done: false, info: false, alerted: [], created: Date.now() };
  if (steps.length) Object.assign(t, { steps, due: nx ? nx.due : t.due, time: nx ? nx.time || null : t.time, alerted: [] });
  store.todos = store.todos.filter((x) => steps.length || x.id !== t.id);
  store.todos.push(nt); openIds.add(t.id); freshIds.add(nt.id); save(); render();
  setTimeout(() => { freshIds.delete(nt.id); render(); }, 4000);
  toast(`"${s.title}" 을(를) 따로 뺐어요`, "되돌리기", () => {
    store.todos = store.todos.filter((x) => x.id !== nt.id && x.id !== t.id); store.todos.push(before); save(); render();
  });
}

/* ----- 목록 ----- */
let lastRemoved = null, doneOpen = false; const freshIds = new Set(); const srcOpen = new Set();
function row(t) {
  const li = el("li", "it" + (t.done ? " done" : "") + (freshIds.has(t.id) ? " fresh" : "")); li.dataset.id = t.id;
  const nx0 = !t.done ? nextStep(t) : null;   // 묶음: 동그라미는 다음 단계만 체크(수정 86)
  const ck = el("button", "ck"); ck.setAttribute("aria-label", t.done ? "다시 할 일로" : nx0 ? "다음 단계 완료: " + nx0.title : "완료");
  ck.onclick = () => { if (!t.done) { P.classList.remove("jump"); void P.offsetWidth; P.classList.add("jump"); } if (nx0) { const last = t.steps.filter((x) => !x.done).length === 1; toggleStep(t, nx0.id); if (!last) toast(`✓ "${nx0.title}" 끝`, "되돌리기", () => toggleStep(store.todos.find((y) => y.id === t.id) || t, nx0.id)); return; } updTodo(t.id, { done: !t.done, doneAt: Date.now() }); };
  const tx = el("span", "tx");
  if (t.pri && !t.done) { const pi = el("span", "pri p" + t.pri, PRI_ICON[t.pri]); pi.title = PRI_NAME[t.pri]; pi.setAttribute("aria-label", PRI_NAME[t.pri]); tx.append(pi); li.classList.add("pri" + t.pri); }
  if (!listCat && catOf(t) !== "me") tx.append(el("span", "ctag c-" + catOf(t), CAT_NAME[catOf(t)]));   // 전체 보기: [학교]·[학급] 꼬리표(시안 2026-12-12)
  tx.append(t.title);
  const isOpen = openIds.has(t.id);
  if (isOpen) li.classList.add("open");
  const more = !!(t.collect || (t.files && t.files.length) || (t.steps && t.steps.length) || t.note || t.memo || t.place || (t.links && t.links.length) || t.src || (t.from && t.from !== t.title));
  const ind = (t.files && t.files.length ? "📎" : "") + (t.links && t.links.length ? "🔗" : "") + (t.place ? (submitLine(t.place, t.title) || /(입력|제출|회신|등록|신청|작성)/.test(t.title) ? "📤" : "📍") : "") + (t.memo || t.note ? "📝" : "");
  if (t.steps && t.steps.length) tx.append(el("span", "prog", `${t.steps.filter((s) => s.done).length}/${t.steps.length}`));
  if (nx0) { const nl = el("small", "nextl"); nl.append(el("em", null, "다음"), " " + nx0.title); tx.append(nl); }   // 접혀 있을 때는 다음 단계 한 줄만
  const hb = hooks.badge ? hooks.badge(t) : null;   // 프로그램: 수합 [21/25명][미제출 4] 는 오른쪽 꼬리표 자리에
  if (hb && hb.dataset.side !== "right") tx.append(hb);
  if (hb && hb.dataset.side === "right") hb.classList.add("side");
  if (ind) tx.append(el("span", "ind", ind));
  const dd = el("span", "dd " + pillTone(t), pillText(t));
  const x = el("button", "btn g sm delb", "지우기"); x.setAttribute("aria-label", "이 할 일 지우기");
  x.onclick = () => { lastRemoved = t; store.todos = store.todos.filter((y) => y.id !== t.id); save(); render(); toast("지웠어요", "되돌리기", () => { store.todos.push(lastRemoved); save(); render(); }); };
  const toggle = () => { if (openIds.has(t.id)) openIds.delete(t.id); else openIds.add(t.id); li.classList.toggle("open"); };
  tx.onclick = () => { hoverTip(null); toggle(); }; dd.onclick = () => { hoverTip(null); toggle(); };
  // 마우스를 올리면 날짜·제출처만 작은 팝업으로(2026-12-16, 누르면 세부 내용은 지금처럼 아래로 펼침)
  for (const h of [tx, dd]) { h.onmouseenter = () => hoverTip(t, li); h.onmouseleave = () => hoverTip(null); }
  tx.setAttribute("role", "button"); tx.tabIndex = 0; tx.setAttribute("aria-expanded", String(isOpen));
  tx.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
  const det = detail(t, more); det.querySelector(".detin").append(Object.assign(el("div", "dacts"), {}));
  const fx = el("button", "btn g sm", "고치기"); fx.setAttribute("aria-label", "이 할 일 고치기"); fx.onclick = () => openEdit(t.id);
  // 중요도 고르기(수정 63): 누를 때마다 바뀌는 단추 대신 [보통][❗][‼️] 셋 중 하나를 바로 고름 — 지금 상태가 한눈에 보이게
  const pb = el("span", "prisel"); pb.setAttribute("role", "group"); pb.setAttribute("aria-label", "중요도");
  [[0, "보통"], [1, PRI_ICON[1]], [2, PRI_ICON[2]]].forEach(([v, label]) => {
    const b = el("button", (t.pri || 0) === v ? "on" : null, label); b.type = "button"; b.title = v ? PRI_NAME[v] : "보통(중요 표시 없음)"; b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", String((t.pri || 0) === v));
    b.onclick = () => { if ((t.pri || 0) === v) return; updTodo(t.id, { pri: v || null }); openIds.add(t.id); toast(v ? `${PRI_ICON[v]} "${t.title}" ${PRI_NAME[v]}(으)로 표시했어요` : `"${t.title}" 중요 표시를 뺐어요`); };
    pb.append(b);
  });
  if (!t.done) det.querySelector(".dacts").append(pb);
  det.querySelector(".dacts").append(fx, x);
  // 완료한 할 일: 오른쪽 끝 꼬리표 자리에 바로 지우는 × (수정 52, 되돌리기 있음)
  if (t.done) { const rx = el("button", "dd rowdel", "×"); rx.setAttribute("aria-label", "완료한 할 일 지우기"); rx.title = "지우기"; rx.onclick = (e) => { e.stopPropagation(); x.onclick(); }; li.append(ck, tx, rx, det); }
  else li.append(ck, tx, ...(hb && hb.dataset.side === "right" ? [hb] : []), ...(pillText(t) || !hb ? [dd] : []), det);
  return li;
}
// 오른쪽 꼬리표: 지남(빨강) · 오늘·내일(주황) · 나머지 D-n(회색)
function pillTone(t) { if (!t.due) return "none"; if (t.done) return "later"; const g = dayGap(t.due); return g < 0 ? "over" : g <= 1 ? "soon" : "later"; }
function pillText(t) {
  if (!t.due) return t.info ? "참고" : "";
  const g = dayGap(t.due);
  if (t.done) { const x = parseDay(t.due); return `${x.getMonth() + 1}/${x.getDate()}`; }
  return g < 0 ? "지남" : g === 0 ? "오늘" + (t.time ? " " + t.time : "") : g === 1 ? "내일" + (t.time ? " " + t.time : "") : `D-${g}`;
}
// 할 일에 마우스를 올리면 뜨는 작은 팝업: 📅 날짜 · 📤 제출처(2026-12-16). 펼쳐 둔 할 일·둘 다 없는 할 일은 안 띄움
let tipTimer = 0;
function hoverTip(t, li) {
  clearTimeout(tipTimer);
  let tip = document.getElementById("hoverTip");
  if (!t) { if (tip) tip.hidden = true; return; }
  tipTimer = setTimeout(() => {
    const sub = submitLine(t.place, t.title);
    if (!li.isConnected || openIds.has(t.id) || li.classList.contains("open") || (!t.due && !sub)) { if (tip) tip.hidden = true; return; }
    if (!tip) { tip = el("div"); tip.id = "hoverTip"; tip.setAttribute("role", "tooltip"); document.body.append(tip); }
    const r1 = el("div", "htrow"); r1.append(el("span", null, "📅"), el("span", null, fmtLong(t)));
    tip.replaceChildren(r1);
    if (sub) { const r2 = el("div", "htrow"); r2.append(el("span", null, "📤"), el("span", null, sub)); tip.append(r2); }
    tip.hidden = false;
    const b = li.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(8, Math.min(b.left + 36, innerWidth - w - 8));
    const top = b.bottom + 4 + h > innerHeight - 8 ? b.top - h - 4 : b.bottom + 4;
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }, 300);
}
addEventListener("scroll", () => hoverTip(null), true);
// 할 일을 누르면 아래로 펼쳐지는 세부 내용(일정·장소·메모·제출 링크·쪽지 원문)
const openIds = new Set();
function fmtLong(t) {
  if (!t.due) return t.info ? "참고" : "일정 없음";
  const x = parseDay(t.due), g = dayGap(t.due);
  const rel = g === 0 ? "오늘" : g === 1 ? "내일" : g > 1 ? `D-${g}` : "지남";
  return `${x.getMonth() + 1}월 ${x.getDate()}일(${WDN[x.getDay()]})` + (t.time ? " " + t.time : "") + ` · ${rel}`;
}
function detail(t, more) {
  const wrap = el("div", "det"), box = el("div", "detin");
  const line = (icon, text, cls) => { const r = el("div", "drow" + (cls ? " " + cls : "")); r.append(el("span", "di", icon), el("span", "dv", text)); return r; };
  box.append(el("div", "dline"));   // 제목과 세부 내용 사이 연한 줄(수정 26)
  const nx = nextStep(t);
  box.append(line("📅", fmtLong(t) + (nx && t.due ? " · 다음 단계" : ""), "when"));   // 첫 줄은 늘 일정(마감·제출)(수정 28)
  if (hooks.detail) { const r = hooks.detail(t, line); if (r) box.append(r); }
  if (t.steps && t.steps.length) {   // 하위 단계: 하나씩 체크(수정 32)
    const r = el("div", "drow"), ol = el("ol", "dv steps");
    t.steps.forEach((s) => {
      const li = el("li", "step" + (s.done ? " done" : "") + (s === nx ? " next" : ""));
      const ck = el("button", "sck"); ck.setAttribute("aria-label", (s.done ? "다시 할 일로: " : "완료: ") + s.title);
      ck.onclick = (e) => { e.stopPropagation(); toggleStep(t, s.id); };
      const g = s.due ? dayGap(s.due) : null;
      const stx = el("span", "stx", s.title);
      const sub = [s.place, s.note].filter(Boolean).join(" · ");
      if (sub) { stx.append(el("small", "snote", sub)); stx.title = sub; }
      li.append(ck, stx, el("span", "sdd" + (!s.done && g !== null && g < 0 ? " over" : ""), s.due ? _fmtMd(s.due) + (s.time ? " " + s.time : "") : ""));
      if (!s.done) { const out = el("button", "sout", "↗"); out.type = "button"; out.title = "따로 빼기 — 이 단계만 따로 할 일로"; out.setAttribute("aria-label", "따로 빼기: " + s.title); out.onclick = (e) => { e.stopPropagation(); splitStep(t, s.id); }; li.append(out); }
      ol.append(li);
    });
    r.append(el("span", "di", "📋"), ol); box.append(r);
  }
  // 메모(수정 30·35): 직접 적은 메모 + 쪽지에서 찾은 메모를 📝 한 칸에. 줄마다 표시를 두고 그 뒤 글자에 맞춰 들여쓰기:
  // 원래 번호(1. 2) ①)가 있으면 그 번호, 콩이가 뽑은 줄은 작은 동그라미(◦), 직접 적은 줄은 표시 없이
  if (t.note || t.memo) {
    const r = el("div", "drow memo"), ul = el("ul", "dv mlist");
    const put = (text, auto) => String(text).split("\n").map((s) => s.trim()).filter(Boolean).forEach((s) => {
      const m = s.match(/^([0-9]{1,2}[.)]|[①-⑳]|[-•·*▪◦])\s*(.*)$/);
      const li = el("li", null);
      const mk = m ? (/^[-•·*▪◦]$/.test(m[1]) ? "◦" : m[1]) : auto ? "◦" : "";
      li.append(el("span", "mk", mk), el("span", "mt", m ? m[2] : s));
      if (!mk) li.classList.add("plain");
      ul.append(li);
    });
    if (t.note) put(t.note, false);
    if (t.memo) put(t.memo, true);
    r.append(el("span", "di", "📝"), ul); box.append(r);
  }
  if (t.place) {
    const act = (String(t.title).match(/(입력|제출|회신|등록|신청|작성)(?:\s*\([^)]*\))?\s*$/) || [])[1];
    const sub = submitLine(t.place, t.title);   // 제출처(수정 90·91)
    box.append(sub ? line("📤", sub, "where") : line(act ? "📤" : "📍", t.place, "where"));
  }
  const links = (t.links || []).filter((k) => /^https?:\/\//i.test(k.url));
  if (links.length) {
    const r = el("div", "drow"), r2 = el("div", "dv dlinks"); r.append(el("span", "di", "🔗"), r2);   // 링크도 이모지 칸에 맞춰(수정 29)
    links.forEach((k) => { const a = el("a", "btn sm link", k.label); a.href = k.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = k.url; a.append(el("small", null, k.host)); r2.append(a); });
    box.append(r);
  }
  if (t.from && t.from !== t.title) box.append(line("💬", "쪽지: " + t.from, "from"));
  if (t.src) {   // 쪽지 원문: 정리된 내용(단계·메모)과 겹치지 않게 평소엔 접어 두고, 확인할 때만 연다(수정 34)
    const r = el("div", "drow src"), d = el("div", "dv"), pre = el("pre", null, t.src);
    const b = el("button", "srcmore"); b.setAttribute("aria-expanded", "false");
    const set = (open) => { pre.hidden = !open; pre.scrollTop = 0; b.textContent = open ? "쪽지 원문 접기" : "쪽지 원문 보기 ›"; b.setAttribute("aria-expanded", String(open)); open ? srcOpen.add(t.id) : srcOpen.delete(t.id); };
    b.onclick = (e) => { e.stopPropagation(); set(pre.hidden); };
    d.append(b, pre); set(srcOpen.has(t.id));
    r.append(el("span", "di", "✉"), d); box.append(r);
  }
  wrap.append(box);
  return wrap;
}
const FOLD = { "곧": 1 }, FOLD_N = 8, foldOpen = {};
const PRI_NAME = { 1: "중요", 2: "매우 중요" }, PRI_ICON = { 1: "❗", 2: "‼️" };   // 목록에는 이모지로(수정 61)
// 중요도 먼저(매우 중요 → 중요), 같으면 마감 순(날짜 없는 것은 뒤)
const byPri = (a, b) => (b.pri || 0) - (a.pri || 0) || ((a.due || "9999") + (a.time || "99")).localeCompare((b.due || "9999") + (b.time || "99"));
function render() {
  const ul = $("#list"); if (!ul) return;
  hoverTip(null);
  ul.replaceChildren();
  const mine = store.todos.filter((t) => !listCat || catOf(t) === listCat);   // 분류 탭(전체·개인·학교·학급)
  document.querySelectorAll(".cats button").forEach((b) => { const on = b.dataset.c === listCat; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  const open = mine.filter((t) => !t.done);
  const byDue = (a, b) => (a.due + (a.time || "99")).localeCompare(b.due + (b.time || "99"));
  const isOver = (t) => !t.info && t.due && dayGap(t.due) < 0;
  // 상태 칸(시안 2026-12-12): 오늘 = 오늘 하루, 곧 = 내일부터 7일 안, 미정 = 날짜 없음, 지난 일정
  const isToday = (t) => !t.info && t.due && dayGap(t.due) === 0, isNext = (t) => !t.info && t.due && dayGap(t.due) >= 1 && dayGap(t.due) <= 7, isNone = (t) => !t.info && !t.due;
  const FILT = { today: [isToday, "오늘"], soon: [isNext, "곧"], none: [isNone, "미정"], over: [isOver, "지난 일정"], ...hooks.filters };
  const cnt = Object.fromEntries(Object.entries(FILT).map(([k, [f]]) => [k, open.filter(f).length]));
  document.querySelectorAll(".tile").forEach((b) => { b.querySelector("b").textContent = cnt[b.dataset.f]; b.classList.toggle("on", listFilter === b.dataset.f); b.classList.toggle("zero", !cnt[b.dataset.f]); });
  // 달력 보기: 패널을 넓히고 목록 대신 달력(2026-12-17)
  $("#panel").toggleAttribute("data-cal", calOn);
  document.querySelectorAll(".vsw button").forEach((b) => { const on = (b.dataset.cv === "cal") === calOn; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  if (calOn) { renderCal(mine); setCount(open); return; }
  { const qb = $("#panel .quick"), cb = $("#cal"); if (qb && cb && qb.nextElementSibling !== cb) cb.before(qb); }   // 목록으로 돌아오면 넣기 칸을 제자리(위)로
  if (hooks.listView && hooks.listView(ul)) { setCount(open); moreCheck(); return; }   // 프로그램: [👥 그룹] 탭이면 그룹이 목록을 그림
  if (listFilter) {
    const [f, name] = FILT[listFilter] || FILT.today, items = open.filter(f).sort(byPri);
    const gh = el("li", "gh"); gh.append(el("span", null, (listCat ? CAT_NAME[listCat] + " · " : "") + name + " "), el("span", "n", String(items.length)));
    const all = el("button", "allbtn", "전체 보기"); all.onclick = () => { listFilter = ""; render(); }; gh.append(all);
    ul.append(gh); items.forEach((t) => ul.append(row(t)));
    if (!items.length) ul.append(el("li", "empty", "해당하는 할 일이 없어요."));
    setCount(open); moreCheck(); return;
  }
  const imp = (t) => !t.info && t.pri > 0;
  const own = hooks.group ? open.filter((t) => !imp(t) && hooks.group.test(t)) : [];   // 프로그램: '학급 수합' 묶음
  const rest = open.filter((t) => !imp(t) && !own.includes(t));
  const groups = [
    ["중요", open.filter(imp).sort(byPri)],
    ["지난 일정", rest.filter(isOver).sort(byDue)],
    ["오늘", rest.filter((t) => !t.info && t.due && dayGap(t.due) === 0).sort(byDue)],
    // 지난 일정·오늘·곧 셋으로(2026-12-16): 내일부터는 모두 '곧'에 날짜순, 날짜가 없는 할 일은 '곧' 맨 끝에
    ["곧", [...rest.filter((t) => !t.info && t.due && dayGap(t.due) >= 1).sort(byDue), ...rest.filter((t) => !t.info && !t.due)]],
    ...(hooks.group ? [[hooks.group.name, own.sort(byPri)]] : []),
    ["참고", open.filter((t) => t.info)],
  ];
  let n = 0;
  for (const [name, items] of groups) {
    if (!items.length) continue;
    n += items.length;
    const gh = el("li", "gh" + (name === "중요" ? " prigh" : "")); gh.append(el("span", null, name + " "), el("span", "n", String(items.length))); ul.append(gh);
    // '곧'이 8개를 넘으면 8개만 보이고 나머지는 "나머지 n개 보기"(수정 54, 2026-12-16 곧·나중·일정 없음을 합쳐 8개로)
    const cut = FOLD[name] && items.length > FOLD_N && !foldOpen[name] ? FOLD_N : items.length;
    items.slice(0, cut).forEach((t) => ul.append(row(t)));
    if (FOLD[name] && items.length > FOLD_N) {
      const li = el("li", "moreli"), b = el("button", null, foldOpen[name] ? "접기" : `나머지 ${items.length - FOLD_N}개 보기`); b.type = "button";
      b.onclick = () => { foldOpen[name] = !foldOpen[name]; render(); }; li.append(b); ul.append(li);
    }
  }
  const done = mine.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  if (!n && done.length) { const e = el("li", "empty clear"); e.append(el("b", null, "남은 할 일이 없어요"), el("span", null, "모두 끝냈어요. 새 쪽지가 오면 위 칸에 붙여 넣으세요.")); ul.append(e); }
  if (done.length) {   // 완료: 다른 묶음과 같은 머리줄 + 같은 줄 모양(수정 31)
    const gh = el("li", "gh donegh"); gh.append(el("span", null, "완료 "), el("span", "n", String(done.length)));
    const tg = el("button", "allbtn", doneOpen ? "접기" : "보기"); tg.setAttribute("aria-expanded", String(doneOpen));
    tg.onclick = () => { doneOpen = !doneOpen; render(); }; gh.append(tg); ul.append(gh);
    if (doneOpen) done.slice(0, 30).forEach((t) => ul.append(row(t)));
  }
  if (!n && !done.length && listCat) { const e = el("li", "empty"); e.append(el("b", null, `${CAT_NAME[listCat]} 할 일이 없어요`), el("span", null, listCat === "me" ? "분류를 고르지 않고 넣은 할 일은 개인으로 들어가요." : `할 일을 넣거나 고칠 때 분류에서 '${CAT_NAME[listCat]}'을 고르세요.`)); ul.append(e); }
  else if (!n && !done.length) {
    const e = el("li", "empty"); e.append(el("b", null, "아직 할 일이 없어요"), el("span", null, "쪽지를 복사해서 위 칸에 붙여 넣거나, 할 일을 적고 Enter 하세요."));
    ul.append(e);
  }
  if (hooks.listEnd && !listCat) { try { hooks.listEnd(ul); } catch {} }   // 프로그램: [전체] 맨 아래 그룹 블록(내 할 일과 섞지 않음)
  setCount(open); moreCheck();
}
let listFilter = "";
// 분류(시안 2026-12-12): t.cat = "me"(개인) | "school"(학교) | "class"(학급). 안 고르면 개인. 예전 할 일(분류 없음)은 개인, 수합 할 일은 학급
const CATS = [["me", "개인"], ["school", "학교"], ["class", "학급"]], CAT_NAME = Object.fromEntries(CATS);
const catOf = (t) => CAT_NAME[t.cat] ? t.cat : t.collect ? "class" : "me";
let listCat = CAT_NAME[localStorage.getItem("kongi-cat")] ? localStorage.getItem("kongi-cat") : "";
const defCat = () => listCat || "me";   // 학교 탭을 보고 있을 때 넣은 할 일은 학교로
function setCat(c) { listCat = c; try { localStorage.setItem("kongi-cat", c); } catch {} if ($('[data-view="add"]').hidden) mCat.set(defCat()); render(); }

/* ----- 달력 보기(시안 2026-12-17 · 사용자 결정 "달력 모드일 때는 패널을 넓혀야 해") -----
   분류 탭 오른쪽 [☰ | 📅]. 달력일 때 패널을 넓히고(좁으면 색 점), 상태 칸은 접고 한 줄 넣기는 그대로.
   월 보기(일~토, 칸마다 3줄 + "외 n개") · 주 보기(월~일, 하루 한 줄). 날짜를 누르면 아래에 그날 할 일(목록과 같은 줄) + [＋ 이 날에 넣기].
   단계가 있는 할 일은 단계마다 그 단계 날짜에 "이름 1/2", 끝낸 일·끝낸 단계는 안 보임, 날짜 없는 할 일은 아래 한 줄로 안내. */
// 공휴일(인터넷 없이, 해마다 한 번 고침): 날짜 → 이름
const HOLI = {
  "2026-01-01": "신정", "2026-02-16": "설 연휴", "2026-02-17": "설날", "2026-02-18": "설 연휴", "2026-03-01": "삼일절", "2026-03-02": "대체 공휴일",
  "2026-05-05": "어린이날", "2026-05-24": "부처님 오신 날", "2026-05-25": "대체 공휴일", "2026-06-03": "지방 선거", "2026-06-06": "현충일",
  "2026-08-15": "광복절", "2026-08-17": "대체 공휴일", "2026-09-24": "추석 연휴", "2026-09-25": "추석", "2026-09-26": "추석 연휴",
  "2026-10-03": "개천절", "2026-10-05": "대체 공휴일", "2026-10-09": "한글날", "2026-12-25": "성탄절",
  "2027-01-01": "신정", "2027-02-06": "설 연휴", "2027-02-07": "설날", "2027-02-08": "설 연휴", "2027-02-09": "대체 공휴일", "2027-03-01": "삼일절",
  "2027-05-05": "어린이날", "2027-05-13": "부처님 오신 날", "2027-06-06": "현충일", "2027-08-15": "광복절", "2027-08-16": "대체 공휴일",
  "2027-09-14": "추석 연휴", "2027-09-15": "추석", "2027-09-16": "추석 연휴", "2027-10-03": "개천절", "2027-10-04": "대체 공휴일",
  "2027-10-09": "한글날", "2027-10-11": "대체 공휴일", "2027-12-25": "성탄절", "2027-12-27": "대체 공휴일",
};
let calOn = localStorage.getItem("kongi-cal") === "1", calMode = localStorage.getItem("kongi-calm") === "w" ? "w" : "m";
let calSel = todayYmd(), calRef = todayYmd(), calPick = null, calNarrow = false; const calScroll = { l: 0, r: 0, k: null };
const QIN_PH = $("#qIn")?.placeholder || "";
function setCal(on) {
  calOn = on; try { localStorage.setItem("kongi-cal", on ? "1" : "0"); } catch {}
  if (on) { calSel = todayYmd(); calRef = calSel; listFilter = ""; }
  if (!on && $("#qIn")) $("#qIn").placeholder = QIN_PH;
  render(); placeFloat();
}
document.querySelectorAll(".vsw button").forEach((b) => (b.onclick = () => setCal(b.dataset.cv === "cal")));
const addDay = (d, n) => { const x = parseDay(d); x.setDate(x.getDate() + n); return ymd(x); };
// 이 할 일이 달력에 놓일 자리: [{ d, label, step }] (끝낸 일·끝낸 단계는 없음)
function calSpots(t) {
  if (t.done) return [];
  const st = (t.steps || []).filter((s) => s.due);
  if (st.length) { const n = t.steps.length; return t.steps.map((s, i) => (!s.done && s.due ? { d: s.due, time: s.time, label: `${t.title} ${i + 1}/${n}`, step: s, si: i + 1, sn: n } : null)).filter(Boolean); }
  return t.due ? [{ d: t.due, time: t.time, label: t.title }] : [];
}
function renderCal(mine) {
  const box = $("#cal"); if (!box) return;
  const scroll = box.scrollTop;
  // 달력에서는 위 한 줄 넣기 칸을 아래 날짜 줄 오른쪽으로 옮겨 쓴다(다시 그릴 때 쓰던 글·커서 지키기)
  const qb = $("#panel .quick"), qi = $("#qIn"), qFocus = document.activeElement === qi, qSel = qi ? [qi.selectionStart, qi.selectionEnd] : null;
  box.replaceChildren();
  const today = todayYmd();
  const gx = hooks.calItems ? hooks.calItems() : null;   // 프로그램: 👥 그룹 일정 { only, items: [{ key, d, time, label, pri, row() }] }
  const only = !!gx?.only;
  // 날짜별로 모으기
  const by = {}; let noDate = 0;
  const put = (d, e) => (by[d] ||= []).push(e);
  if (!only) for (const t of mine) {
    if (t.done) continue;
    const sp = calSpots(t); if (!sp.length && !t.due && !(t.steps || []).some((s) => s.due)) { if (!t.info) noDate++; continue; }
    for (const s of sp) put(s.d, { t, d: s.d, si: s.si, sn: s.sn, time: s.time || "", label: s.label, cat: t.info ? "info" : catOf(t), pri: t.pri, over: !t.info && dayGap(s.d) < 0 });
  }
  if (gx && (only || !listCat)) for (const g of gx.items) if (g.d) put(g.d, { g, d: g.d, time: g.time || "", label: g.label, cat: "grp", pri: g.pri });
  for (const k in by) by[k].sort((a, b) => (b.pri || 0) - (a.pri || 0) || (a.time || "99").localeCompare(b.time || "99"));
  // 머리줄: ◀ 2026년 12월 ▶ [오늘] [월|주]
  const ref = parseDay(calRef);
  let start, days;
  if (calMode === "m") { const f = new Date(ref.getFullYear(), ref.getMonth(), 1); start = ymd(new Date(f.getFullYear(), f.getMonth(), 1 - f.getDay())); const last = new Date(ref.getFullYear(), ref.getMonth() + 1, 0); days = Math.ceil((f.getDay() + last.getDate()) / 7) * 7; }
  else { start = addDay(calRef, -((ref.getDay() + 6) % 7)); days = 7; }
  const head = el("div", "calh");
  const nav = (txt, lab, n) => { const b = el("button", "cnav", txt); b.type = "button"; b.setAttribute("aria-label", lab); b.onclick = () => { if (calMode === "m") { const x = new Date(ref.getFullYear(), ref.getMonth() + n, 1); calRef = ymd(x); } else calRef = addDay(calRef, 7 * n); render(); }; return b; };
  const end = addDay(start, days - 1), e0 = parseDay(end), s0 = parseDay(start);
  const ttl = el("b", "cttl", calMode === "m" ? `${ref.getFullYear()}년 ${ref.getMonth() + 1}월` : `${s0.getMonth() + 1}월 ${s0.getDate()}일 ~ ${e0.getMonth() !== s0.getMonth() ? e0.getMonth() + 1 + "월 " : ""}${e0.getDate()}일`);
  const tb = el("button", "ctoday", "오늘"); tb.type = "button"; tb.onclick = () => { calSel = today; calRef = today; render(); };
  const mw = el("span", "cmw"); mw.setAttribute("role", "group"); mw.setAttribute("aria-label", "월·주");
  for (const [k, n] of [["m", "월"], ["w", "주"]]) { const b = el("button", calMode === k ? "on" : null, n); b.type = "button"; b.setAttribute("aria-pressed", String(calMode === k)); b.onclick = () => { calMode = k; calRef = calSel; try { localStorage.setItem("kongi-calm", k); } catch {} render(); }; mw.append(b); }
  // 색 안내: 분류 색(개인 초록·학교 파랑·학급 주황·그룹 보라) + 지난 일정 빨간 줄
  const lg = el("span", "clg"); lg.setAttribute("aria-hidden", "true");
  for (const [c, n] of [["me", "개인"], ["school", "학교"], ["class", "학급"], ...(gx && gx.items.length ? [["grp", "그룹"]] : []), ["over", "지난 일정"]]) { const x = el("span"); x.append(el("i", "c-" + c), n); lg.append(x); }
  head.append(nav("◀", calMode === "m" ? "지난달" : "지난주", -1), ttl, nav("▶", calMode === "m" ? "다음 달" : "다음 주", 1), lg, tb, mw);
  box.append(head);
  const pick = (d, key) => { if (d !== calSel) { calScroll.l = 0; calScroll.r = 0; } calSel = d; calPick = key || null; if (calMode === "m" && d.slice(0, 7) !== calRef.slice(0, 7)) calRef = d; render(); };
  const chip = (e, big) => {
    const c = el("button", "cev c-" + e.cat + (e.over ? " over" : "") + (e.pri ? " pri" + e.pri : ""));
    c.type = "button";
    if (big && e.time) c.append(el("i", "ctm", e.time));
    c.append(e.label);
    if (big && e.t?.place) c.append(el("i", "cpl", " · " + e.t.place));
    c.title = (e.time ? e.time + " " : "") + e.label + (e.t?.place ? " · " + e.t.place : "");
    c.onclick = (ev) => { ev.stopPropagation(); pick(e.d, e.t ? e.t.id : "g:" + e.g.key); };
    return c;
  };
  if (calMode === "m") {
    const g = el("div", "calgrid");
    for (let i = 0; i < 7; i++) g.append(el("div", "cdw" + (i === 0 ? " sun" : i === 6 ? " sat" : ""), WDN[i]));
    for (let i = 0; i < days; i++) {
      const d = addDay(start, i), dt = parseDay(d), es = by[d] || [];
      const c = el("div", "cc" + (dt.getMonth() !== ref.getMonth() ? " out" : "") + (d === today ? " td" : "") + (d === calSel ? " sel" : "") + (dt.getDay() === 0 || HOLI[d] ? " sun" : dt.getDay() === 6 ? " sat" : ""));
      c.setAttribute("role", "button"); c.tabIndex = 0; c.setAttribute("aria-label", `${dt.getMonth() + 1}월 ${dt.getDate()}일 ${WDN[dt.getDay()]}요일${HOLI[d] ? " " + HOLI[d] : ""}, 할 일 ${es.length}개`);
      c.onclick = () => pick(d); c.ondblclick = () => { if (!only) calAdd(d); }; c.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(d); } };
      const dn = el("div", "cdn"); dn.append(el("b", null, String(dt.getDate()))); if (HOLI[d]) dn.append(el("span", "chol", HOLI[d])); c.append(dn);
      const evs = el("div", "cevs"); es.slice(0, 3).forEach((e) => evs.append(chip(e))); if (es.length > 3) evs.append(el("span", "cmore", `외 ${es.length - 3}개`)); c.append(evs);
      const dots = el("div", "cdots"); es.slice(0, 4).forEach((e) => dots.append(el("i", "cdot c-" + (e.over ? "over" : e.cat)))); c.append(dots);
      g.append(c);
    }
    box.append(g);
  } else {
    const w = el("div", "cweek");
    // 주 보기 높이 = 같은 달 월 보기 높이(사용자 2026-12-18: "주간 달력 높이도 월 달력과 같이") — 요일 줄 + 주 수 × 칸 높이
    { const f = new Date(ref.getFullYear(), ref.getMonth(), 1), n = Math.ceil((f.getDay() + new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate()) / 7); w.style.setProperty("--weeks", String(n)); }
    for (let i = 0; i < 7; i++) {
      const d = addDay(start, i), dt = parseDay(d), es = by[d] || [];
      const r = el("div", "cwr" + (d === today ? " td" : "") + (d === calSel ? " sel" : "") + (dt.getDay() === 0 || HOLI[d] ? " sun" : dt.getDay() === 6 ? " sat" : ""));
      r.setAttribute("role", "button"); r.tabIndex = 0; r.onclick = () => pick(d); r.ondblclick = () => { if (!only) calAdd(d); }; r.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(d); } };
      const wd = el("div", "cwd"); wd.append(WDN[dt.getDay()], el("b", null, String(dt.getDate()))); r.append(wd);
      const evs = el("div", "cwes"); if (HOLI[d]) evs.append(el("span", "chol", HOLI[d]));
      es.forEach((e) => evs.append(chip(e, true))); if (!es.length && !HOLI[d]) evs.append(el("span", "cemp", "—"));
      r.append(evs); w.append(r);
    }
    box.append(w);
  }
  // 아래 칸(시안 2, 2026-12-18): 왼쪽 = 고른 날 할 일 한 줄씩(칸 높이 고정, 휠로, 막대 없음) · 오른쪽 = 고른 할 일 세부. 50 : 50, 두 칸 위 높이 같게.
  // 패널이 좁으면(점 보기) 예전처럼 아래에 목록 줄(펼치기)
  const sd = parseDay(calSel), list = by[calSel] || [];
  const items = []; { const seen = new Set(); for (const e of list) { const k = e.g ? "g:" + e.g.key : e.t.id; if (seen.has(k)) continue; seen.add(k); items.push({ ...e, key: k }); } }
  if (!items.some((x) => x.key === calPick)) calPick = items[0]?.key || null;
  const low = el("div", "clow" + (calNarrow ? " one" : ""));
  const h = el("div", "cdh");
  h.append(el("b", null, `${sd.getMonth() + 1}월 ${sd.getDate()}일 (${WDN[sd.getDay()]})${calSel === today ? " · 오늘" : ""}`), el("span", "n", items.length ? `${items.length}개` : ""));
  if (HOLI[calSel]) h.append(el("span", "chol", HOLI[calSel]));
  // 넣기 칸(＋·입력·🎤)은 날짜 줄 오른쪽에 하나만 — [＋ 넣기] 단추는 같은 일이라 뺌(사용자 2026-12-18: "위쪽 할 일 등록 칸은 아래쪽 날짜 오른쪽으로 넣고, 넣기 버튼을 지우는 것이 더 좋을 것 같은데 중복도 안 되고")
  if (qb) { if (!only) h.append(qb); else box.before(qb); }
  const left = el("ul", "cdl");
  if (calNarrow) {
    for (const e of items) left.append(e.g ? e.g.row() : row(e.t));
  } else {
    for (const e of items) {
      const t = e.t, li = el("li", "cli" + (e.key === calPick ? " on" : "") + (e.cat === "grp" ? " grp" : ""));
      const ck = el("button", "ck"); ck.type = "button";
      const nx = t ? nextStep(t) : null;
      ck.setAttribute("aria-label", e.g ? "내가 끝냄" : nx ? "다음 단계 완료: " + nx.title : "완료");
      ck.onclick = (ev) => { ev.stopPropagation(); if (e.g) { e.g.done(); return; } if (nx) toggleStep(t, nx.id); else updTodo(t.id, { done: true, doneAt: Date.now() }); };
      const tt = el("span", "clt"); if (t?.pri) tt.append(el("span", "pri", PRI_ICON[t.pri] + " ")); tt.append(e.g ? e.g.label : t.title); tt.title = e.g ? e.g.label : t.title;
      const pill = t ? ((e.si ? `${e.si}/${e.sn} · ` : "") + (e.time && calSel !== today ? e.time + " · " : "") + (pillText(t) || "")) : (e.time || "");
      li.append(ck, tt); if (pill) li.append(el("span", "dd " + (t ? pillTone(t) : "later"), pill));
      li.tabIndex = 0; li.setAttribute("role", "button");
      li.onclick = () => { calPick = e.key; render(); }; li.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); li.onclick(); } };
      left.append(li);
    }
  }
  if (!items.length) left.append(el("li", "empty cempty", only ? "이날 그룹 일정이 없어요." : "이날 할 일이 없어요."));
  if (noDate) { const nd = el("li", "cnod"); const go = el("button", null, "☰ 목록"); go.type = "button"; go.onclick = () => setCal(false); nd.append(`날짜 없는 할 일 ${noDate}개는 `, go, "에서 보여요"); left.append(nd); }
  const lw = el("div", "clw"); lw.append(left);
  low.append(h, lw);
  if (!calNarrow) {
    const right = el("div", "cdet"), cur = items.find((x) => x.key === calPick);
    if (cur) {
      const li = cur.g ? cur.g.row(true) : row(cur.t);   // 펼친 모양은 이 칸에서만(openIds 에 넣지 않음 → ☰ 목록으로 가면 접혀 있음, 2026-12-18)
      li.classList.add("open"); li.querySelectorAll(":scope > .tx, :scope > .dd").forEach((x) => { x.onclick = null; x.onmouseenter = null; x.removeAttribute("role"); x.removeAttribute("tabindex"); });
      const ul = el("ul", "cdetl"); ul.append(li); right.append(ul);
    } else right.append(el("p", "cdemp", items.length ? "왼쪽에서 할 일을 고르면 여기에 자세히 보여요." : only ? "이날은 그룹 일정이 없어요." : "이날은 비어 있어요. [＋ 넣기]로 할 일을 넣어요."));
    low.append(right);
  }
  box.append(low);
  if (calNarrow) box.scrollTop = scroll;
  else { lw.scrollTop = calScroll.l; const r = low.querySelector(".cdet"); if (r && calScroll.k === calPick) r.scrollTop = calScroll.r; }
  calScroll.k = calPick;
  lw.addEventListener("scroll", () => { calScroll.l = lw.scrollTop; }, { passive: true });
  low.querySelector(".cdet")?.addEventListener("scroll", (ev) => { calScroll.r = ev.target.scrollTop; }, { passive: true });
  const q = $("#qIn"); if (q) q.placeholder = only ? QIN_PH : "이날 할 일 적고 Enter";
  if (qFocus && qi && qi.isConnected) { qi.focus(); try { qi.setSelectionRange(qSel[0], qSel[1]); } catch {} }
}
function calAdd(d) { view("add"); mPick.patch({ date: d }); mTouched.date = true; mAutoVals.date = ""; }
// 좁으면(오른쪽에 붙인 좁은 패널·작은 창) 칸에 글자 대신 색 점 + 아래는 목록 줄
{ const box = $("#cal"); if (box) { const fit = () => { if (!box.clientWidth) return; const n = box.clientWidth < 460; box.classList.toggle("narrow", n); if (n !== calNarrow) { calNarrow = n; if (calOn) render(); } }; try { new ResizeObserver(fit).observe(box); } catch {} addEventListener("resize", fit); } }
// 아래에 더 있으면 끝을 흐리게 + "▼ n개 더"(누르면 한 화면 아래로)
function moreCheck() {
  const ul = $("#list"), b = $("#moreBelow"); if (!ul || !b) return;
  const r = ul.getBoundingClientRect();
  const left = [...ul.querySelectorAll(":scope > .it")].filter((x) => x.getBoundingClientRect().top >= r.bottom - 8).length;
  // 위에 붙은 묶음 제목에만 바탕을 깐다(평소엔 투명, 수정 58)
  ul.querySelectorAll(":scope > .gh").forEach((g) => g.classList.toggle("stuck", ul.scrollTop > 0 && g.getBoundingClientRect().top - r.top < 1));
  const more = ul.scrollHeight - ul.scrollTop - ul.clientHeight > 4;
  ul.classList.toggle("more", more);
  b.hidden = !more || !left; b.textContent = `▼ ${left}개 더`;
}
{
  const ul = $("#list"), b = $("#moreBelow");
  if (ul) { ul.addEventListener("scroll", moreCheck, { passive: true }); addEventListener("resize", moreCheck); try { new ResizeObserver(moreCheck).observe(ul); } catch {} }
  if (b) b.onclick = () => ul.scrollBy({ top: Math.max(80, ul.clientHeight - 60), behavior: "smooth" });
}
function setCount(open) {
  const d = new Date(), left = open.filter((t) => !t.info).length;
  $("#count").classList.remove("hot");
  $("#count").textContent = left ? `남은 일 ${left}` : "";
  $("#count").title = `${d.getMonth() + 1}월 ${d.getDate()}일 ${WDN[d.getDay()]}요일`;
}

/* ----- 패널 화면 전환 ----- */
function view(name) {
  document.querySelectorAll("[data-view]").forEach((v) => (v.hidden = v.dataset.view !== name));
  $("#panel").dataset.v = name;
  if (name === "paste") { $("#paste").value = ""; $("#sug").hidden = true; setTimeout(() => $("#paste").focus(), 30); }
  if (name === "add") setTimeout(() => $("#mTitle").focus(), 30);
  if (name === "set") { accRefresh(); if (!accKeep) accOpen(null); }
  accKeep = false;
}

/* ----- 설정 화면: 펼치기 목록(수정 69, 시안 A안) — 칸 이름과 지금 값만 보이고, 누르면 아래로 펼친다(한 번에 하나) -----
   <section data-acc="그림" data-acc-t="이름"> 을 칸으로 바꾼다. 프로그램 전용 칸은 window.kongi.accAdd(section, 요약 함수)로 더한다. */
const ACC = new Map();   // section → 지금 값 요약 함수
let accKeep = false;
function accAdd(sec, sum) {
  if (ACC.has(sec)) return;
  const t = (!KAPP && sec.dataset.accTw) || sec.dataset.accT || "";
  const head = el("button", "acch"); head.type = "button"; head.setAttribute("aria-expanded", "false");
  head.append(el("span", "acce", sec.dataset.acc || "•"), el("b", null, t), el("span", "accs"), el("span", "acca", "›"));
  const body = el("div", "accb"), inner = el("div", "acci");
  inner.append(...sec.childNodes); body.append(inner); body.inert = true;
  sec.classList.add("acc"); sec.replaceChildren(head, body);
  head.onclick = () => accOpen(sec.classList.contains("open") ? null : sec.id);
  ACC.set(sec, sum || (() => ""));
}
function accOpen(id) {
  accKeep = !!id;
  for (const sec of ACC.keys()) {
    const on = !!id && sec.id === id; sec.classList.toggle("open", on);
    sec.querySelector(".acch").setAttribute("aria-expanded", on ? "true" : "false"); sec.querySelector(".accb").inert = !on;
    if (on) setTimeout(() => sec.scrollIntoView({ block: "nearest", behavior: "smooth" }), 300);
  }
}
function accRefresh() { for (const [sec, sum] of ACC) { let v = ""; try { v = sum() || ""; } catch {} sec.querySelector(".accs").textContent = v; } }
{ // 설정 칸 요약(지금 값)
  const S = (id, f) => { const x = document.getElementById(id); if (x) accAdd(x, f); };
  S("skinBox", () => skin?.img ? "내 사진" : ($("#botPick .botbtn.on")?.textContent || ""));
  S("classBox", () => !settings.autoHide ? "꺼짐" : classNow() ? "지금 숨는 중" : settings.periods.length ? `숨김 시간 ${settings.periods.length}개` : "숨김 시간 없음");
  S("snzBox", () => settings.snoozeOn === false ? "다시 알림 꺼짐" : "다시 알림 켜짐");
  S("sizeBox", () => SIZE_NAME[sizePick]);
  S("lookBox", () => { const c = BG_COLORS.find(([v]) => v === (look.bg || "")); return (c ? c[1] : "직접 고른 색") + " · 투명 " + ($("#alphaIn").value || 0) + "%"; });
  S("progBox", () => KAPP ? "자동 실행 · 모니터" : "단축키 · 트레이");
  S("moveBox", () => "내보내기 · 가져오기");
  $("[data-view=set]").addEventListener("click", () => setTimeout(accRefresh, 0));
  $("[data-view=set]").addEventListener("input", () => setTimeout(accRefresh, 0));
}

/* ----- 일정 고르기: [📅 날짜] [🕑 시각] [📍 장소] 단추, 누르면 작은 창 ----- */
const fmtTime = (t) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : "시"}`; };
const fmtDay = (d) => { const x = parseDay(d); return `${x.getMonth() + 1}/${x.getDate()}(${WDN[x.getDay()]})`; };
const TIMES_AM = ["08:30", "09:00", "10:00", "11:00"], TIMES_PM = ["13:00", "14:00", "14:30", "15:00", "16:00", "17:00"];
function makePicker(root, onChange) {
  const st = { date: "", time: "", place: "", hint: "" };
  let open = null, month = null;
  const pills = el("div", "pill3");
  const pd = el("button", "pill"), pt = el("button", "pill"), pp = el("button", "pill");
  [pd, pt, pp].forEach((b) => (b.type = "button"));
  pills.append(pd, pt, pp);
  const pop = el("div", "pop"); pop.hidden = true;
  const sum = el("p", "picksum");
  root.replaceChildren(pills, pop, sum);
  const paint = () => {
    const set = (b, icon, val, empty, warn) => { b.replaceChildren(el("span", "pi", icon), el("b", null, val || empty)); b.classList.toggle("on", !!val); b.classList.toggle("warn", !!warn); b.classList.toggle("open", open === b.dataset.k); };
    pd.dataset.k = "date"; pt.dataset.k = "time"; pp.dataset.k = "place";
    set(pd, "📅", st.date && fmtDay(st.date), "날짜");
    set(pt, "🕑", st.time && st.time, st.hint && !st.time ? st.hint + " ?" : "시각", st.hint && !st.time);
    set(pp, "📍", st.place, "장소");
    sum.textContent = st.date ? fmtDue({ due: st.date, time: st.time }) + (st.place ? " · 📍" + st.place : "") : "";
    sum.hidden = !st.date;
  };
  const change = () => { paint(); onChange && onChange(st); };
  const close = () => { open = null; pop.hidden = true; paint(); };
  const chip = (label, on, fn) => { const c = el("button", "chip" + (on ? " on" : ""), label); c.type = "button"; c.onclick = fn; return c; };
  function showDate() {
    const base = st.date ? parseDay(st.date) : day0(new Date());
    if (!month) month = new Date(base.getFullYear(), base.getMonth(), 1);
    const head = el("div", "mh"), prev = el("button", "nav", "‹"), next = el("button", "nav", "›");
    prev.type = next.type = "button";
    prev.onclick = () => { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); showDate(); };
    next.onclick = () => { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); showDate(); };
    head.append(prev, el("span", null, `${month.getFullYear()}년 ${month.getMonth() + 1}월`), next);
    const cal = el("div", "cal");
    for (const w of WDN) cal.append(el("span", "h" + (w === "일" ? " su" : ""), w));
    const start = addDays(month, -month.getDay()), today = todayYmd();
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i); if (i >= 35 && d.getMonth() !== month.getMonth()) break;
      const v = ymd(d), b = el("button", "d", String(d.getDate())); b.type = "button";
      if (d.getMonth() !== month.getMonth()) b.classList.add("o");
      if (d.getDay() === 0) b.classList.add("su");
      if (v === today) b.classList.add("t");
      if (v === st.date) b.classList.add("s");
      b.onclick = () => { st.date = v; close(); change(); };
      cal.append(b);
    }
    const foot = el("div", "chips"); foot.append(chip("오늘", st.date === today, () => { st.date = today; close(); change(); }), chip("내일", false, () => { st.date = ymd(addDays(day0(new Date()), 1)); close(); change(); }), chip("날짜 없음", !st.date, () => { st.date = ""; st.time = ""; close(); change(); }));
    pop.replaceChildren(head, cal, foot);
  }
  function showTime() {
    const list = st.hint === "오전" ? TIMES_AM : st.hint === "오후" ? TIMES_PM : [...TIMES_AM.slice(1), ...TIMES_PM];
    const c = el("div", "chips");
    c.append(chip("없음", !st.time, () => { st.time = ""; close(); change(); }));
    list.forEach((t) => c.append(chip(t, st.time === t, () => { st.time = t; close(); change(); })));
    const own = el("div", "own"), inp = el("input"); inp.type = "time"; inp.value = st.time || ""; inp.setAttribute("aria-label", "시각 직접");
    inp.onchange = () => { st.time = inp.value; change(); };
    own.append(el("span", null, "직접"), inp);
    pop.replaceChildren(st.hint && !st.time ? el("p", "hint", `쪽지에 '${st.hint}'만 있어요. 몇 시인지 골라 주세요.`) : "", c, own);
  }
  function showPlace() {
    const inp = el("input"); inp.type = "text"; inp.placeholder = "예: 과학실 (안 적어도 돼요)"; inp.value = st.place;
    inp.oninput = () => { st.place = inp.value.trim(); paint(); onChange && onChange(st); };
    inp.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); e.stopPropagation(); close(); } };
    const recent = [...new Set(store.todos.map((t) => t.place).filter(Boolean).reverse())].slice(0, 4);
    const c = el("div", "chips"); recent.forEach((p) => c.append(chip(p, st.place === p, () => { st.place = p; close(); change(); })));
    if (st.place) c.append(chip("장소 지우기", false, () => { st.place = ""; close(); change(); }));
    pop.replaceChildren(inp, c); setTimeout(() => inp.focus(), 20);
  }
  for (const b of [pd, pt, pp]) b.onclick = () => {
    if (open === b.dataset.k) { close(); return; }
    open = b.dataset.k; month = null; pop.hidden = false;
    (open === "date" ? showDate : open === "time" ? showTime : showPlace)(); paint();
  };
  paint();
  return {
    get: () => ({ ...st }),
    set(v) { Object.assign(st, { date: "", time: "", place: "", hint: "" }, v || {}); open = null; pop.hidden = true; month = null; paint(); },
    patch(v) { Object.assign(st, v); paint(); },
  };
}
// 글에서 장소 찾기: "장소: ○○", "○○에서", "○○실/강당/도서관…"
const PLACE_WORD = /(?:(?:본관|별관|신관|후관|[0-9]+층)\s?)?(?:[가-힣A-Za-z0-9]{0,8}(?:실|관|강당|운동장|교실|도서관|체육관|연수원|교육청|센터|홀|본관|별관|청사)|[가-힣A-Za-z0-9]{1,8}(?:초등학교|중학교|고등학교|대학교)|[0-9]+층)/;   // 학교 이름("가나중학교") 장소로(2026-12-17)
// 쉼표로 나눈 칸 하나가 통째로 기관·학교 이름이면 장소(2026-12-17): "협의회, 1월 5일, 가나중학교·가나중·영재교육원·○○교육지원청"
const SITE_WORD = /[가-힣A-Za-z0-9]{1,10}(?:초등학교|중학교|고등학교|대학교|학교|교육원|교육지원청|지원청|연구원|연구소|문화원|회관|시청|구청|군청|도청|박물관|미술관|기념관|공원|호텔|수련원|야영장|초|중|고|역)/;
function findPlace(text) {
  const s = String(text || "");
  let m = s.match(/장\s*소\s*[:：]\s*([^\n,·]{1,24})/); if (m) return m[1].trim().replace(/[.。]$/, "");
  // 수정 102: 따옴표 안(영상·작품 이름)은 장소로 읽지 않고, "흐르는 교실"·"행복한 교실"처럼 꾸미는 말 뒤 교실이나 번호 없는 "교실" 한 마디도 장소가 아님
  const q = s.replace(/「[^」]*」|『[^』]*』|"[^"]*"|“[^”]*”|'[^']*'|‘[^’]*’|《[^》]*》|<[^>]*>/g, (w) => "_".repeat(w.length));
  // 번호·층이 붙은 교실은 한 덩어리 장소: "2-1 교실", "2학년 1반 교실", "본관 2층 교실에서"
  let c = q.match(/(?:^|\s)((?:(?:본관|별관|신관|후관)\s*)?(?:[0-9]+층\s*)?(?:[0-9]+\s*(?:-|학년)\s*[0-9]+\s*반?\s*)?교실)(?=\s*(?:에서|으로|로|에)?(?:[\s,.)]|$))/);
  if (c && /[0-9]|관/.test(c[1])) return c[1].trim();
  const re = new RegExp("(" + PLACE_WORD.source + "(?:\\s+" + PLACE_WORD.source + ")*)\\s*(?:에서|으로|로|에)?(?=[\\s,.)]|$)", "g");   // 이어진 장소는 한 덩어리: "가나중학교 재능개발실"(2026-12-17)
  while ((m = re.exec(q))) {
    const w = m[1].trim(), tail = m[0].slice(m[1].length).trim();
    if (/교무실로|보내|제출/.test(q.slice(m.index, m.index + m[0].length + 4))) return "";
    if (/교실$/.test(w)) {
      const pre = w.slice(0, -2), before = q.slice(0, m.index);
      if (/(?:는|은|한|운|던|의|인|된|진|린|른)$/.test(pre)) continue;                      // "흐르는교실"
      if (!pre && /[가-힣](?:는|은|한|운|던|의|인|된|진|린|른)\s+$/.test(before)) continue;   // "흐르는 교실", "행복한 교실"
      if (!pre && !tail && !/(?:[0-9]+\s*[-학반층]\s*[0-9]*\s*반?|본관|별관|신관|후관)\s*$/.test(before)) continue;   // 그냥 "교실"(교실에서·2-1 교실은 장소)
    }
    return w;
  }
  return "";
}
// 제출처(수정 90·91): "제출 이은진 부장", "교무실로 제출", "이은진에게 회신", "제출장소 행정실", "교무부 제출해 주세요", "제출 이은진"
// → 받는 사람·곳은 제출처(place)로, 할 일 이름에서는 뺀다. 날짜·시각을 뺀 나머지 글에서 찾는다
// 이름 자리에 날짜 뒤 토씨가 끼지 않게(2026-12-14, quick.mjs 와 같게): "12월 15일까지 이은진부장" → "이은진부장"
const WHO = "(?:(?!(?:까지|부터|에서|에게|한테|으로|께서|계획서|보고서|신청서|동의서|확인서|결과서|이수증|수료증|증명서|영수증|명단|명부|자료|서류|파일|사진|결과|양식|공문|예산안|예산|안내문|통지표|일람표|점검표|조사서)\\s)[가-힣]{2,4}\\s?)?[가-힣]{0,5}?(?:부장|선생님|선생|쌤|교감|교장|주무관|실무사|실장|팀장|계장|담당자|담당|장학사)님?";
const DEPT = "[가-힣A-Za-z0-9]{1,8}(?:부|과|팀|실|청|센터|위원회)";
const SEND = "(?:제출|회신|송부|보고|전달)";
// 내는 말 끝 다듬기(수정 96): "제출해 주세요·제출 바랍니다·제출하기·제출할 것·제출 요망" → "제출"
const ACT = "(?:제출|회신|송부|보고|전달|신청|등록|입력|작성)";
function normVerb(text) {
  return String(text || "")
    .replace(/([가-힣A-Za-z0-9-]+?)(으로|로|에게|께|한테)\s*보내\s*(?:주세요|주시기\s*바랍니다|주십시오|주시면\s*(?:됩니다|돼요)|줘요|줘|기)(?![가-힣])/g, (w, a, j) => (NOT_TO.test(a) ? w : a + j + " 제출"))   // "2반으로 보내주세요" → "2반으로 제출"(2026-12-16)
    .replace(/보내\s*(?:주세요|주시기\s*바랍니다|주십시오|줘요|줘)(?![가-힣])/g, "보내기")
    .replace(new RegExp(ACT + "(?:\\s*(?:해|하여)\\s*(?:주세요|주시기\\s*바랍니다|주십시오|줘요|줘)|\\s*(?:부탁\\s*(?:드립니다|드려요|드림|해요|합니다|함)|바랍니다|바람|요망|하세요|해요|합니다|해야\\s*(?:함|해|합니다|됨))|하기|할\\s*것)(?![가-힣])", "g"), (w) => w.match(new RegExp(ACT))[0]);
}
const NOT_TO = /^(?:메일|이메일|메신저|업무메신저|쿨메신저|문서|파일|공문|종이|출력물|출력|한글|엑셀|pdf|사진|카톡|카카오톡|온라인|우편|직접|서면|구글폼|폼|나이스|에듀파인|양식|서류|자료|완료|하기|예정|요망|바람|바랍니다|필수|마감|기한|기간|기일|부탁|요청|여부|확인|준비|방법|대상|내용|현황|결과|계획|명단|명부|출석부|기록부|생활기록부|생기부|학적부|장부|건강기록부|일지|대장|후|전|및|건|함|요|까지|부터|에서|안에|안|내|내에|중|중에|오늘|내일|모레|오전|오후)$/i;
const okTo = (w) => !!w && !NOT_TO.test(w.trim());
const isPerson = (place) => new RegExp("^" + WHO + "$").test(String(place || "").trim());
// "이은진 부장에게", "교감님께", "교무실에", 이름만이면 조사 없이
const toWho = (place) => (/님$/.test(place) ? "께" : isPerson(place) ? "에게" : /(?:실|부|과|팀|청|처|센터|위원회|관|교|원|소|홀|층)$/.test(place) ? "에" : "");
function findRecipient(text) {
  const s = String(text || ""); let m;
  const word = "(" + WHO + "|[가-힣A-Za-z0-9]{2,12})";
  // 1) 이름표: "제출처: 행정실", "제출장소 행정실", "내는 곳 교무실"
  if ((m = s.match(new RegExp("(?:제출\\s*처|제출\\s*장소|제출\\s*할\\s*곳|제출하는\\s*곳|내는\\s*곳)\\s*[:：]?\\s*" + word + "(?:으로|로|에게|께|에)?(?=[\\s,.·]|$)"))) && okTo(m[1])) return { who: m[1].trim(), cut: m[0] };
  // 2) 보내는 말 뒤: "제출 이은진 부장", "제출 교무실", 글 끝이면 이름만도 "제출 이은진"
  if ((m = s.match(new RegExp(SEND + "\\s+(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + ")(?:으로|로|에게|께|에)?(?=[\\s,.]|$)"))) && okTo(m[1])) return { who: m[1].trim(), cut: m[0].slice(m[0].indexOf(m[1])) };
  // 3) "○○에게·께·한테" + 보내는 말
  if ((m = s.match(new RegExp("(^|\\s)" + word + "\\s*(?:에게|께|한테)(?=\\s|$)"))) && okTo(m[2]) && /제출|회신|송부|보고|전달|보내|드리|드려|내기|내요|내세요|내 주세요|내주세요/.test(s)) return { who: m[2].trim(), cut: m[0].slice(m[1].length) };
  // 4) "○○(으)로 제출"
  if ((m = s.match(new RegExp("(^|\\s)" + word + "\\s*(?:으로|(?<!으)로)\\s*(?=" + SEND + "|보내|송부)"))) && okTo(m[2])) return { who: m[2].trim(), cut: m[0].slice(m[1].length).trim() };
  // 4-2) "연구부에 회신", "행정실에 제출"(수정 96: 사람·부서·장소 말일 때만 "에")
  if ((m = s.match(new RegExp("(^|\\s)(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + ")에\\s*(?=" + SEND + "|보내)"))) && okTo(m[2])) return { who: m[2].trim(), cut: m[0].slice(m[1].length).trim() };
  // 5) 바로 앞: "교무부 제출해 주세요", "이은진 부장 제출", "교무실 제출"
  if ((m = s.match(new RegExp("(^|\\s)(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + ")\\s*(?=" + SEND + ")"))) && okTo(m[2])) return { who: m[2].trim(), cut: m[2] };
  // 5-2) 글 끝이면 이름만도 "제출 이은진"(계획서·영수증 같은 내는 물건은 빼고 — 수정 96)
  if ((m = s.match(new RegExp(SEND + "\\s+([가-힣A-Za-z0-9]{2,12})(?:으로|로|에게|께|에)?\\s*[.!]*\\s*$"))) && okTo(m[1]) && !/(?:서|증|록|표|지|철|물|문|들)$/.test(m[1])) return { who: m[1], cut: m[0].slice(m[0].indexOf(m[1])).trim() };
  // 6) 글 끝의 사람·부서·장소 + 글 안에 내는 말: "제출 계획서 교무부"(수정 96)
  if (new RegExp(SEND).test(s) && (m = s.match(new RegExp("\\s(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + ")(?:으로|로|에게|께|에)?\\s*[.!]*\\s*$"))) && okTo(m[1])) return { who: m[1].trim(), cut: m[0].trim() };
  // 7) 직책이 붙은 사람 + 글 안에 내는 말: "연구부장님 계획서 제출"(수정 97)
  if (new RegExp(SEND).test(s) && (m = s.match(new RegExp("(^|\\s)(" + WHO + ")(?=\\s)"))) && okTo(m[2])) return { who: m[2].trim(), cut: m[2] };
  return null;
}
// 펼친 곳 한 줄: 제출처면 "제출처: 이은진 부장"(이름·장소만, -에게·-께·제출 같은 말은 붙이지 않음 — 수정 95), 아니면 ""
function submitLine(place, title) {
  if (!place) return "";
  const act = /입력|제출|회신|등록|신청|작성|송부|보고|보내|전달/.test(String(title || ""));   // 이름 어디에든 내는 말이 있으면
  if (!isPerson(place) && !(act && !/회신$/.test(place))) return "";
  return `제출처: ${place}`;
}
// 숫자 없는 "오전/오후"
const halfDay = (text) => { const m = String(text || "").match(/(오전|오후)(?!\s*[0-9])/); return m ? m[1] : ""; };
// 직접 넣기: 적은 글에서 날짜·시각·장소를 찾는다(쪽지 분석과 같은 규칙 + 짧은 말 "16일", "내일", "다음 주 화")
// 직접 넣기 글 다듬기(2026-12-17 사용자: "영재협의회, 가나중. 270115 / 영재협의회. 가나중. 27.01.15. → 이름·장소·일정, 마침표도 쉼표처럼")
//  - 숫자 날짜: 270115·20270115 → 2027.1.15, 27115 → 2027.1.15, "27, 1, 15"·"27. 1. 15" → 2027.1.15
//  - 스페이스 두 번 이상도 칸 나누기
//  - 글자 뒤 마침표는 칸 나누기(쉼표와 같게): "영재협의회. 가나중." → "영재협의회, 가나중"
//  - 연도는 올해~2년 뒤만 날짜로(2026-12-17 점검): "21, 3, 5반"·"220315"(지난 해)는 적은 그대로
//  - 마침표는 한글·괄호 뒤, 또는 세 글자 이상 영어 낱말 뒤만: "Mr. Kim"·"e.g." 는 그대로
function normQuick(text, today) {
  let s = String(text || "");
  const now = (today instanceof Date ? today : new Date()).getFullYear();
  const Y = (y) => (y.length === 2 ? "20" + y : y);
  const ok = (y) => +Y(y) >= now && +Y(y) <= now + 2;
  s = s.replace(/(^|[^0-9])((?:20)?2[0-9])(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])(?![0-9])/g, (w, a, y, m, d) => (ok(y) ? `${a}${Y(y)}.${+m}.${+d}` : w));
  s = s.replace(/(^|[^0-9.\/:-])(2[0-9])([1-9])(0[1-9]|[12][0-9]|3[01])(?![0-9])/g, (w, a, y, m, d) => (ok(y) ? `${a}${Y(y)}.${m}.${+d}` : w));
  s = s.replace(/(^|[^0-9])((?:20)?2[0-9])\s*[.,]\s*(0?[1-9]|1[0-2])\s*[.,]\s*(0?[1-9]|[12][0-9]|3[01])(?![0-9])\.?/g, (w, a, y, m, d) => (ok(y) ? `${a}${Y(y)}.${+m}.${+d}` : w));
  s = s.replace(/(\S)[ \t\u3000]{2,}(?=\S)/g, "$1, ");   // 스페이스 두 번 이상도 칸 나누기(2026-12-17): "영재협의회  가나중  270115"
  const P = /(^|[^A-Za-z.])([가-힣)\]]|[A-Za-z]{3,})\s*\.+(?=\s*\S)/g;
  s = s.replace(P, "$1$2, ").replace(P, "$1$2, ").replace(/([가-힣)\]]|(?<![A-Za-z.])[A-Za-z]{3,})\s*\.+\s*$/, "$1");
  return s;
}
function readQuick(text, today = new Date()) {
  const r = readQuick0(text, today);
  // 날짜 없이 시각만 적으면(2026-12-17 점검 "회의 3시  교무실"): 그 시각이 지나지 않았으면 오늘, 지났으면 내일
  if (r.time && !r.date) { const [h, m] = r.time.split(":").map(Number), t = new Date(today); const d = day0(today); if (t.getHours() * 60 + t.getMinutes() >= h * 60 + m) d.setDate(d.getDate() + 1); r.date = ymd(d); }
  r.cut.today = today;
  return r;
}
function readQuick0(text, today = new Date()) {
  text = normQuick(text, today);
  // 수정 103: 쉼표로 나눠 적으면 날짜·시각·장소·받는 사람만 있는 칸은 정보로, 나머지 칸은 그대로 이름으로(순서 상관없음)
  // 예: "2-1 음악이 흐르는 교실 방송, 내일 3시, 방송실" → 이름 "2-1 음악이 흐르는 교실 방송" · 내일 15:00 · 장소 방송실
  const segs = String(text || "").split(/[,，]/);
  if (segs.length > 1) {
    const field = (seg) => {
      const t = seg.trim(); if (!t) return null;
      const PL = "(?:" + PLACE_WORD.source + "|" + SITE_WORD.source + ")";
      // 칸이 통째로 장소 낱말 여러 개면 한 장소: "가나중학교 재능개발실", "본관 2층 시청각실"(2026-12-17)
      const many = t.match(new RegExp("^(" + PL + "(?:\\s+" + PL + ")+)\\s*(?:에서|으로|로|에)?$"));
      if (many) return { date: "", time: "", hint: "", place: many[1].trim(), cut: [t] };
      const who = t.match(new RegExp("^(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + "|" + SITE_WORD.source + ")\\s*(?:으로|로|에게|께|한테|에서|에)?$"));
      if (who && okTo(who[1]) && (who[1].trim().length >= 3 || isPerson(who[1]) || new RegExp("^(?:" + PLACE_WORD.source + "|" + SITE_WORD.source + ")$").test(who[1].trim()))) return { date: "", time: "", hint: "", place: who[1].trim(), cut: [t] };
      const r = readQuick1(t, today);
      let rest = t; for (const w of r.cut.filter(Boolean).sort((x, y) => y.length - x.length)) rest = rest.replace(w, " ");
      rest = rest.replace(/장\s*소\s*[:：]?|제출\s*처\s*[:：]?|(?:에서|까지|부터|에게|께|한테|으로|로|에)(?=\s|$)|[.。!~·:：\s]/g, "");
      return rest ? null : { ...r, cut: [t] };
    };
    const fs = segs.map(field);
    if (fs.some(Boolean)) {
      const out = { date: "", time: "", place: "", hint: "", cut: [] };
      segs.forEach((seg, i) => {
        const f = fs[i];
        if (f) { for (const k of ["date", "time", "place", "hint"]) if (!out[k] && f[k]) out[k] = f[k]; out.cut.push(seg.trim()); return; }
        if (!seg.trim()) return;
        const r = readQuick1(seg, today);   // 이름 칸: 날짜·시각만 꺼내고 장소·받는 사람은 그대로 둠
        if (r.date && !out.date) { out.date = r.date; if (r.time && !out.time) out.time = r.time; out.cut.push(...r.cut.filter((w) => w && w !== r.place)); }
        else if (r.time && !out.time) { out.time = r.time; out.cut.push(...r.cut.filter((w) => w && w !== r.place)); }
      });
      // 이름 칸이 둘 이상이면 첫 칸이 이름, 뒤 칸 중 장소·사람 낱말이 든 칸(이름이 "제출·회신…"이면 아무 칸이나)은 제출처·장소(2026-12-17)
      // 예: "보고서 제출하기, 행정실 바구니, 27.01.15" → 이름 "보고서 제출" · 제출처 "행정실 바구니" · 1/15
      const names = segs.map((seg, i) => (fs[i] || !seg.trim() ? null : seg.trim())).filter(Boolean);
      if (!out.place && names.length >= 2 && !/^[0-9\s\-~·학년반]+$/.test(names[0])) {   // "2-1, 2-2 반 시험지 배부"는 한 이름(2026-12-17 점검)
        const act = new RegExp(ACT + "|보내").test(names[0]);
        const spot = new RegExp("(?:^|\\s)(?:" + PLACE_WORD.source + "|" + SITE_WORD.source + "|" + WHO + "|" + DEPT + ")(?=\\s|$)");
        for (const n of names.slice(1)) {
          const c = n.replace(/\s*(?:으로|로|에게|께|한테|에서|에)$/, "").trim();
          if (c.length > 20 || c.split(/\s+/).length > 4 || readQuick1(n, today).date || NOT_TO.test(c)) continue;   // "메일·이메일로"는 방법이라 이름에 둠(2026-12-17 점검)
          if (act || spot.test(c)) { out.place = c; out.cut.push(n); break; }
        }
      }
      if (out.time) out.hint = "";
      out.cut.exact = true;   // 쉼표로 나눠 직접 적은 이름은 줄이지 않는다(cleanTitle, 2026-12-17)
      return out;
    }
  }
  return readQuick1(text, today);
}
function readQuick1(text, today = new Date()) {
  const s = normVerb(text); const out = { date: "", time: "", place: "", hint: "", cut: [] };
  const c = findDeadlines(s, today).sort((a, b) => b.score - a.score)[0];
  if (c) { out.date = c.date; out.time = c.time || ""; out.cut.push(c.match); }
  else {
    const t0 = day0(today); let m;
    // 기간 말(수정 57): "이번 주 안에" → 이번 주 금요일, "이번 달 안에·12월 중에" → 그달 마지막 날, "중순" → 20일, "초" → 10일
    if ((m = s.match(/(이번|다음|금)\s*주\s*(?:안에|안|중에|중|내에|내|까지)/))) { out.date = ymd(nextWeekday(t0, 5, m[1] === "다음" ? 1 : 0)); out.cut.push(m[0]); }
    else if ((m = s.match(/(?:(?:이번|이)\s*달|금월)\s*(?:안에|안|중에|중|내에|내|까지|말까지|말)/))) { out.date = ymd(new Date(t0.getFullYear(), t0.getMonth() + 1, 0)); out.cut.push(m[0]); }
    else if ((m = s.match(/([0-9]{1,2})\s*월\s*(중순|초순|초|말|중|안)(?:에|까지)?/))) {
      const mo = +m[1] - 1; let y = t0.getFullYear(); if (mo < t0.getMonth()) y++;
      const d = /중순/.test(m[2]) ? 20 : /초/.test(m[2]) ? 10 : new Date(y, mo + 1, 0).getDate();
      if (mo >= 0 && mo < 12) { out.date = ymd(new Date(y, mo, d)); out.cut.push(m[0]); }
    }
    else if ((m = s.match(/(오늘|내일|모레)/))) { out.date = ymd(addDays(t0, { 오늘: 0, 내일: 1, 모레: 2 }[m[1]])); out.cut.push(m[0]); }
    else if ((m = s.match(/(이번|다음)\s*주\s*([월화수목금토일])(?:요일)?/))) { out.date = ymd(nextWeekday(t0, WDN.indexOf(m[2]), m[1] === "다음" ? 1 : 0)); out.cut.push(m[0]); }
    else if ((m = s.match(/(?:([0-9]{1,2})\s*월\s*)?([0-9]{1,2})\s*일(?:\s*\(?[월화수목금토일](?:요일)?\)?)?/))) {
      const d = +m[2]; let y = t0.getFullYear(), mo = m[1] ? +m[1] - 1 : t0.getMonth();
      let x = new Date(y, mo, d); if (x < t0 && !m[1]) x = new Date(y, mo + 1, d); if (x < t0 && m[1]) x = new Date(y + 1, mo, d);
      if (x.getDate() === d) { out.date = ymd(x); out.cut.push(m[0]); }
    }
  }
  if (!out.time) {
    const m = s.match(/(오전|오후)?\s*([0-9]{1,2})\s*(?:시(?![간수기험각])\s*(?:([0-9]{1,2})\s*분|반)?|:\s*([0-9]{2}))/);
    if (m && !/일|월/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 1))) {
      let h = +m[2]; const mi = m[3] ? +m[3] : m[4] ? +m[4] : /반/.test(m[0]) ? 30 : 0;
      if (m[1] === "오후" && h < 12) h += 12; if (!m[1] && h >= 1 && h <= 6) h += 12;
      if (h < 24 && mi < 60) { out.time = String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0"); out.cut.push(m[0]); }
    }
  } else { const m = s.match(/(오전|오후)?\s*[0-9]{1,2}\s*(?:시(?![간수기험각])\s*(?:[0-9]{1,2}\s*분|반)?|:\s*[0-9]{2})/); if (m) out.cut.push(m[0]); }
  if (!out.time) out.hint = halfDay(s);
  if (out.hint) out.cut.push(out.hint);
  // 제출처(수정 91): 날짜·시각을 뺀 나머지에서 받는 사람·곳을 찾고, 없으면 장소
  let rest = s; for (const w of out.cut) rest = rest.replace(w, " ");
  const rcp = findRecipient(rest);
  if (rcp && s.includes(rcp.cut)) {
    out.place = rcp.who.replace(/([^생])님$/, "$1");   // 수정 97: 제출처는 직책까지만("교감님" → "교감", "선생님"은 그대로)
    // 받는 곳을 빼면 이름이 "제출" 한 마디만 남을 때는 이름에 남긴다: "교감님께 보고" → "교감님 보고"(수정 96)
    if (!new RegExp("^(?:" + ACT + "|보내기)$").test(cleanTitle(s, [...out.cut, rcp.cut]))) out.cut.push(rcp.cut);
  }
  else { out.place = findPlace(s); if (out.place) out.cut.push(out.place); }
  return out;
}
// 찾은 말을 빼고 남은 글 = 할 일 이름
function cleanTitle(text, cut) {
  text = normQuick(text, cut && cut.today);
  if (cut && cut.exact) {   // 쉼표로 나눠 적은 글(2026-12-17 사용자: "쉼표로 연결해서 직접 적은 것은 줄이지 말기"): 정보 칸·날짜만 빼고 적은 그대로
    // 정보 칸은 칸 통째로 뺀다(같은 말이 이름 칸에 있어도 그대로: "영재교육원 협의회, 1월 5일, 영재교육원", 2026-12-17 점검)
    const parts = String(text || "").split(/[,，]/).map((x) => x.trim()), more = [];
    for (const w of cut.filter(Boolean)) { const i = parts.lastIndexOf(w.trim()); if (i >= 0) parts[i] = ""; else more.push(w); }
    let e = " " + parts.filter(Boolean).join(", ").replace(/^\s*[0-9]{1,2}[.)]\s*(?=[가-힣A-Za-z])/, "") + " ";   // 목록 번호 "7." 빼기
    for (const w of more.sort((a, b) => b.length - a.length)) e = e.replace(w, " ");
    e = e.replace(/\s*[,，](?:\s*[,，])+/g, ",").replace(/^\s*[,，]+|[,，]+\s*$/g, "").replace(/\s*[,，]\s*/g, ", ")
      .replace(/(^|\s)(?:까지|에서|에|부터)(?=[\s,]|$)/g, " ").replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, "").trim();
    // 끝의 부탁·지시 말만 뺀다(2026-12-17 사용자: "~해 주세요, ~하세요, ~하기 등은 한정적으로 삭제해도 됨"): 칸마다 끝에서만
    e = e.split(", ").map(politeTail).join(", ");
    return e || String(text || "").trim();
  }
  let s = " " + normVerb(text).replace(/^\s*[0-9]{1,2}[.)]\s+(?=\S)/, "") + " ";   // 쪽지 목록 번호 "7. " 빼기
  for (const w of cut.filter(Boolean).sort((a, b) => b.length - a.length)) s = s.replace(w, " ");
  s = s.replace(/\s*[,，](?:\s*[,，])+/g, ",").replace(/^\s*[,，]+|[,，]+\s*$/g, "").replace(/\s*[,，]\s*/g, ", ");   // 쉼표 칸을 뺀 자리 정리(수정 103)
  s = s.replace(/장\s*소\s*[:：]/g, " ").replace(/[.。!?！？~]+(?=\s)/g, " ").replace(/\s*(?:에서|까지|에)(?=\s)/g, " ").replace(/\s+/g, " ").trim();
  s = spokenTail(s);
  // 수정 96: 내는 말은 끝으로 "제출 계획서" → "계획서 제출", 받는 곳 조사 빼기 "교무실로 제출" → "교무실 제출"
  s = s.replace(new RegExp("^(" + ACT + ")\\s+(?!.*" + ACT + ")(.*(?:서|증|록|표|지|철|물|문|자료|계획|명단|사진|파일))$"), "$2 $1");   // 뒤가 내는 물건일 때만("제출 서류 정리"는 그대로)
  s = s.replace(new RegExp("([가-힣A-Za-z0-9]+?)(?:으로|로|에게|께|한테|에)\\s+(" + ACT + "|보내기)$"), "$1 $2");
  s = s.replace(new RegExp("([^생])님\\s+(" + ACT + "|보내기)$"), "$1 $2");   // 수정 97: "교감님 보고" → "교감 보고"
  return s.length >= 2 ? s : String(text || "").trim();
}
// 말하듯 적은 끝말 다듬기(수정 57): "계획서를 제출해 주세요" → "계획서 제출", "교육이 있습니다" → "교육", "제출 부탁드립니다" → "제출"
// 할 일 이름 끝의 부탁·지시 말: "입력해 주세요" → "입력", "제출 바랍니다" → "제출", "준비하세요·준비하기" → "준비"
function politeTail(x) {
  const t0 = x;
  x = normVerb(x).replace(/\s*(?:좀\s*)?(?:해|하여)?\s*(?:주세요|주시기\s*바랍니다|주십시오|주시면\s*(?:됩니다|돼요)|줘요|줘)$/, "")
    .replace(/\s*(?:부탁\s*(?:드립니다|드려요|드림|해요|합니다)|바랍니다|바람|요망)$/, "")
    .replace(/(\S)\s*(?:하세요|하십시오|합시다|할\s*것)$/, "$1").replace(/([가-힣]{2,}|[가-힣A-Za-z0-9]\s)\s*하기$/, "$1").trim();   // "말하기"는 그대로(2026-12-17 점검)
  return x.length >= 2 ? x : t0;
}
function spokenTail(s) {
  const t0 = s;
  s = s.replace(/\s*(?:좀\s*)?(?:해|하여)?\s*(?:주세요|주시기\s*바랍니다|주십시오|주시면\s*(?:됩니다|돼요)|줘요|줘)$/, "");
  s = s.replace(/\s*(?:부탁\s*(?:드립니다|드려요|드림|해요|합니다|함)|바랍니다|하세요|합니다|해요|하기로\s*(?:함|했어요|했음)|해야\s*(?:함|해|합니다|돼|됨|된다))$/, "");
  s = s.replace(/^(.*?\S{2,}?)(?:이|가)?\s+(?:있습니다|있어요|있음|있대요|있다|예정입니다|예정이에요|예정임|예정)$/, "$1");
  s = s.replace(/(\S)(?:입니다|이에요|예요)$/, "$1");
  s = s.replace(/([가-힣]{2,})\s*하기$/, "$1");   // "점검하기"·"회신 하기" → 끝 "하기" 빼기("말하기"는 그대로, 2026-12-17 점검)
  s = s.replace(/(\S{2,})(?:을|를)\s+(\S+)$/, "$1 $2");
  s = s.replace(/(?:^|\s)(?:에서|에|까지|부터|은|는|이|가|을|를|로|으로|에게)(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
  return s.length >= 2 ? s : t0;
}

/* ----- 쪽지 붙여넣기 → 제안 ----- */
let cur = null, pickedDate = null;
const sPick = makePicker($("#sPick"), () => upd());
const mPick = makePicker($("#mPick"), (st) => { const p = st; for (const k of ["date", "time", "place"]) if (p[k] !== mAutoVals[k]) mTouched[k] = true; });
function suggest() {
  const text = $("#paste").value;
  if (!text.trim()) { $("#sug").hidden = true; return; }
  cur = suggestTodo(text); pickedDate = null; sPri.set(0); sCat.set(defCat());
  const choice = cur.kind === "choice";
  $("#sug").hidden = false;
  $("#sTitle").value = cur.title;
  const b = $("#sBadge");
  b.className = "badge " + (cur.kind === "due" && cur.sure ? "ok" : "warn");
  if (cur.past) b.className = "badge warn";
  b.textContent = cur.past ? "이미 지난 일정이에요" : cur.steps && cur.steps.length ? `단계 ${cur.steps.length}개 찾음` : choice ? "날짜를 골라 주세요" : cur.kind === "due" ? (cur.sure ? "일정 찾음" : "일정 확인 필요") : cur.kind === "todo" ? "일정 없는 할 일" : "안내로 보여요";
  const rb = $("#sReqs"); rb.replaceChildren();
  const isGroups = !choice && !!(cur.groups && cur.groups.length > 1);   // 섞인 일정 쪽지: 같은 일끼리 묶음 + 따로(수정 86)
  const isSteps = !choice && !isGroups && !!(cur.steps && cur.steps.length);
  const useReq = !choice && cur.kind !== "info" && (isGroups || isSteps || cur.requests.length > 0);
  $("#sReqBox").hidden = !useReq; $("#sReqBox").dataset.mode = isGroups ? "groups" : isSteps ? "steps" : ""; $("#sug").classList.toggle("steps-mode", isSteps || isGroups);   // 단계마다 날짜가 있으니 일정 고르기는 숨김
  if (isGroups) {
    cur.units = cur.groups.map((g) => ({ name: g.title, single: !!g.single, on: true, steps: g.steps.map((x) => ({ ...x })) }));
    b.textContent = `할 일 ${cur.units.length}개 찾음`;
    $("#sTitle").value = cur.units.map((u) => u.name).join(" · ").slice(0, 60);
  }
  $("#sReqLab").textContent = isGroups ? "같은 일끼리 묶었어요 · ↗ 로 따로 빼거나 [묶음 풀기] 할 수 있어요. 이름·글은 고칠 수 있어요" : isSteps ? "세부 단계 · 한 묶음 안에 단계별로 넣어요. 뺄 단계는 체크를 풀고, 글은 고칠 수 있어요" : "찾은 할 일 · 넣을 것을 고르고, 글은 고칠 수 있어요";
  if (isSteps) cur.requests = cur.steps.map((s) => ({ task: s.title, from: s.title, due: s.due, time: s.time, place: s.place, note: s.note }));
  if (isGroups) renderUnits();
  else if (useReq) cur.requests.forEach((q) => {
    const li = el("li", "req"); const cb = el("input"); cb.type = "checkbox"; cb.checked = true; cb.onchange = upd;
    const inp = el("input"); inp.type = "text"; inp.value = q.task; inp.title = q.from; li.append(cb, inp);
    if (q.due) { li.dataset.due = q.due; li.dataset.time = q.time || ""; li.dataset.place = q.place || ""; li.append(el("span", "rdue", fmtDue({ due: q.due, time: q.time }))); }
    if (q.note) li.dataset.note = q.note;
    rb.append(li);
  });
  sPick.set({ date: choice ? "" : cur.due || "", time: choice ? "" : cur.time || "", place: cur.place || findPlace(text), hint: !cur.time ? halfDay(text) : "" });
  $("#sMemo").value = cur.memo || "";
  $("#sDateLabel").textContent = choice ? "가능한 날짜 · 하나를 고르세요" : "쪽지에서 찾은 일정";
  const box = $("#sChips"); box.replaceChildren();
  const list = choice ? cur.options : cur.candidates.filter((c) => c.score >= -3 || c.date === cur.due);
  list.forEach((c) => {
    const btn = el("button", "chip" + (!choice && c.date === cur.due && c.time === cur.time ? " on" : ""), fmtDue({ due: c.date, time: c.time }));
    btn.title = `"${c.match}"`;
    btn.dataset.date = c.date; btn.dataset.time = c.time || "";
    btn.onclick = () => { sPick.patch({ date: c.date, time: c.time || sPick.get().time }); pickedDate = c; syncChips(); upd(); };
    box.append(btn);
  });
  const add = $("#sAdd"), alt = $("#sAlt");
  if (choice) { alt.hidden = false; alt.textContent = "모두 안 돼요 (넣지 않기)"; alt.dataset.mode = "none"; }
  else if (cur.kind === "info") { alt.hidden = false; alt.textContent = "할 일로 넣기"; alt.dataset.mode = "todo"; }
  else if (isGroups) { alt.hidden = false; alt.textContent = "모두 한 묶음으로"; alt.dataset.mode = "bundle"; }
  else { alt.hidden = false; alt.textContent = "넣지 않기"; alt.dataset.mode = "none"; }
  add.dataset.kind = cur.kind;
  upd();
}
// 섞인 일정 쪽지(수정 86): 묶음(이름 + 단계 줄마다 [따로]) · 따로(한 줄, 묶음이 있으면 [묶음에 넣기 ▾])
function stepWhen(x) { return x.due ? fmtDue({ due: x.due, time: x.time }) : "날짜 없음"; }
function renderUnits() {
  const rb = $("#sReqs"); rb.replaceChildren();
  const U = cur.units, groups = U.filter((u) => !u.single);
  U.forEach((u, ui) => {
    const li = el("li", "unit" + (u.single ? " one" : "")), head = el("div", "uh");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = u.on; cb.setAttribute("aria-label", "넣기"); cb.onchange = () => { u.on = cb.checked; upd(); };
    const nm = el("input"); nm.type = "text"; nm.value = u.single ? u.steps[0].title : u.name; nm.setAttribute("aria-label", u.single ? "할 일 이름" : "묶음 이름");
    nm.oninput = () => { if (u.single) u.steps[0].title = nm.value; else u.name = nm.value; };
    head.append(cb, nm);
    if (!u.single) {
      head.append(el("span", "un", `단계 ${u.steps.length}`));
      const fr = el("button", "mini", "묶음 풀기"); fr.type = "button";
      fr.onclick = () => { U.splice(ui, 1, ...u.steps.map((x) => ({ name: x.title, single: true, on: u.on, steps: [x] }))); renderUnits(); upd(); };
      head.append(fr);
    } else if (groups.length) {
      const sel = el("select", "mini"); sel.setAttribute("aria-label", "묶음에 넣기");
      sel.append(Object.assign(el("option", null, "묶음에 넣기"), { value: "" }), ...groups.map((g) => Object.assign(el("option", null, g.name), { value: String(U.indexOf(g)) })));
      sel.onchange = () => { const g = U[+sel.value]; if (!g) return; g.steps.push(u.steps[0]); g.steps.sort((x, y) => (x.due || "9").localeCompare(y.due || "9")); U.splice(ui, 1); renderUnits(); upd(); };
      head.append(sel);
    }
    li.append(head);
    if (u.single) {
      const x = u.steps[0];
      li.append(el("div", "us one", [stepWhen(x), x.place, x.note].filter(Boolean).join(" · ")));
    } else u.steps.forEach((x, si) => {
      const r = el("div", "us");
      const ti = el("input"); ti.type = "text"; ti.value = x.title; ti.setAttribute("aria-label", "단계 이름"); ti.oninput = () => { x.title = ti.value; };
      if (x.note || x.place) ti.title = [x.place, x.note].filter(Boolean).join(" · ");
      const out = el("button", "mini ico", "↗"); out.type = "button"; out.title = "따로 빼기 — 이 단계만 따로 할 일로"; out.setAttribute("aria-label", "따로 빼기: " + x.title);
      out.onclick = () => {
        u.steps.splice(si, 1);
        U.splice(ui + 1, 0, { name: x.title, single: true, on: u.on, steps: [x] });
        if (u.steps.length === 1) { u.single = true; u.name = u.steps[0].title; }
        renderUnits(); upd();
      };
      r.append(ti, out, el("span", "ud", [stepWhen(x), x.place, x.note].filter(Boolean).join(" · ")));
      li.append(r);
    });
    rb.append(li);
  });
}
// 아래에서 고른 날짜가 위쪽 찾은 일정 단추에도 보이게(같은 날이면 파랗게)
function syncChips() {
  const p = sPick.get();
  $("#sChips").querySelectorAll(".chip").forEach((b) => b.classList.toggle("on", b.dataset.date === p.date && (!b.dataset.time || b.dataset.time === p.time)));
  $("#sDateLabel").hidden = $("#sChips").children.length === 0;
  $("#sChips").hidden = $("#sChips").children.length === 0;
}
function upd() {
  const add = $("#sAdd"); if (!cur) return;
  syncChips();
  if (cur.kind === "choice") { add.textContent = "이 날로 넣기"; add.disabled = !sPick.get().date; return; }
  if (cur.kind === "info") { add.textContent = "참고로 넣기"; add.disabled = false; return; }
  if ($("#sReqBox").dataset.mode === "groups" && !$("#sReqBox").hidden) {
    const on = cur.units.filter((u) => u.on), g = on.filter((u) => !u.single).length;
    add.textContent = on.length ? `고른 ${on.length}개 넣기` + (g && on.length > g ? ` (묶음 ${g} · 따로 ${on.length - g})` : g ? ` (묶음 ${g})` : "") : "고른 것이 없어요"; add.disabled = !on.length; return;
  }
  const items = [...$("#sReqs").querySelectorAll("li")];
  if ($("#sReqBox").hidden || !items.length) { add.textContent = "할 일에 넣기"; add.disabled = false; return; }
  const n = items.filter((li) => li.querySelector("input[type=checkbox]").checked).length;
  if ($("#sReqBox").dataset.mode === "steps") { add.textContent = n ? `한 묶음으로 넣기 (단계 ${n}개)` : "고른 단계가 없어요"; add.disabled = !n; return; }
  add.textContent = n ? `고른 ${n}개 넣기` : "고른 것이 없어요"; add.disabled = !n;
}
function putSuggestion(asInfo, quick) {
  quietPut = !!quick;   // 빠르게 넣기는 넣은 결과를 알림으로 따로 보여 준다
  try { return putSuggestion0(asInfo); } finally { quietPut = false; }
}
function putSuggestion0(asInfo) {
  const n0 = lastAdded.length; putSuggestion1(asInfo);
  const pri = sPri.get(), cat = sCat.get(); lastAdded.slice(n0).forEach((id) => updTodo(id, { cat, ...(pri ? { pri } : {}) }));
}
function putSuggestion1(asInfo) {
  const from = $("#sTitle").value.trim() || "(제목 없음)";
  const p = sPick.get(); const due = p.date || null, time = (due && p.time) || null, place = p.place || null;
  const memo = $("#sMemo").value.trim() || null;
  const src = $("#paste").value.trim().slice(0, 4000) || null, links = cur && cur.links && cur.links.length ? cur.links : null;
  const mode = $("#sReqBox").hidden ? "" : $("#sReqBox").dataset.mode;
  const mkStep = (x) => ({ id: uid(), title: x.title, due: x.due || null, time: x.time || null, done: false, ...(x.place ? { place: x.place } : {}), ...(x.note ? { note: x.note } : {}) });
  if (mode === "groups" && !asInfo) {   // 섞인 일정 쪽지(수정 86): 묶음은 단계로, 따로는 한 줄씩. 설명·장소는 그 일에
    const all = bundleAll; bundleAll = false;
    const on = all ? [{ name: from, single: false, steps: cur.units.flatMap((u) => u.steps) }] : cur.units.filter((u) => u.on);
    let n = 0;
    for (const u of on) {
      const st = u.steps.filter((x) => String(x.title).trim());
      if (!st.length) continue;
      if (u.single || st.length === 1) { const x = st[0]; addTodo({ title: x.title.trim(), due: x.due || null, time: x.time || null, place: x.place || null, memo: x.note || null, src, links }); n++; continue; }
      const steps = st.map(mkStep).sort((x, y) => (x.due || "9").localeCompare(y.due || "9"));
      addTodo({ title: (u.name || "").trim() || steps[0].title, steps, due: steps[0].due, time: steps[0].time, src, links }); n++;
    }
    view("list"); say(all ? `단계 ${on[0].steps.length}개를 한 묶음으로 넣었어요!` : `${n}개 넣었어요!`, 2500); return;
  }
  const items = $("#sReqBox").hidden ? [] : [...$("#sReqs").querySelectorAll("li")]
    .filter((li) => li.querySelector("input[type=checkbox]").checked)
    .map((li) => ({ title: li.querySelector("input[type=text]").value.trim(), due: li.dataset.due, time: li.dataset.time, place: li.dataset.place, note: li.dataset.note })).filter((x) => x.title);
  if (items.length && !asInfo && $("#sReqBox").dataset.mode === "steps") {
    const steps = items.map(mkStep).sort((x, y) => (x.due || "9").localeCompare(y.due || "9"));
    const nx = steps[0];
    addTodo({ title: from, steps, due: nx.due, time: nx.time, place, memo, src, links });
    view("list"); say(`단계 ${steps.length}개를 한 묶음으로 넣었어요!`, 2500); return;
  }
  if (items.length && !asInfo) items.forEach((x) => x.due ? addTodo({ title: x.title, from, due: x.due, time: x.time || null, place: x.place || place, memo, src, links })
    : addTodo({ title: x.title, from, due, time, place, memo, src, links }));
  else addTodo({ title: from, due, time, place, memo, src, links, info: !!asInfo && !due });
  view("list"); say(items.length > 1 ? `${items.length}개 넣었어요!` : "넣었어요!", 2500);
}

/* ----- 중요도 고르기: [보통] [중요] [매우 중요] ----- */
function priChips(root) {
  let v = 0;
  const bs = [0, 1, 2].map((p) => { const b = el("button", null, p ? PRI_ICON[p] + " " + PRI_NAME[p] : "보통"); b.type = "button"; b.dataset.p = p; b.onclick = () => set(p); return b; });
  root.replaceChildren(...bs);
  function set(p) { v = +p || 0; bs.forEach((b) => b.classList.toggle("on", +b.dataset.p === v)); }
  set(0); return { get: () => v, set };
}
const sPri = priChips($("#sPri")), mPri = priChips($("#mPri")), ePri = priChips($("#ePri"));
/* ----- 분류 고르기: [개인] [학교] [학급] ----- */
function catChips(root) {
  let v = "me"; const fns = [];
  const bs = CATS.map(([c, name]) => { const b = el("button", null, name); b.type = "button"; b.dataset.c = c; b.onclick = () => { set(c); fns.forEach((f) => f(c)); }; return b; });
  root.replaceChildren(...bs);
  function set(c) { v = CAT_NAME[c] ? c : "me"; bs.forEach((b) => { b.classList.toggle("on", b.dataset.c === v); b.setAttribute("aria-pressed", String(b.dataset.c === v)); }); }
  set("me"); return { get: () => v, set, onPick: (f) => fns.push(f) };
}
const sCat = catChips($("#sCat")), mCat = catChips($("#mCat")), eCat = catChips($("#eCat"));
mCat.set(defCat());
// 글 앞·뒤의 "중요", "매우 중요"(말로 넣을 때도)를 중요도로 읽고 글에서 뺀다
function readPri(text) {
  let s = String(text || "").trim(), pri = 0, m;
  const word = "(매우|아주|정말|엄청)?\\s*중요(?:함|해요|합니다|해|한\\s*일)?";
  if ((m = s.match(new RegExp("^" + word + "[\\s,:.!·]+")))) { pri = m[1] ? 2 : 1; s = s.slice(m[0].length); }
  else if ((m = s.match(new RegExp("[\\s,·]+" + word + "[.!]*$")))) { pri = m[1] ? 2 : 1; s = s.slice(0, m.index); }
  return { pri, text: s.trim() };
}

/* ----- 고치기(수정 45): 이미 넣은 할 일의 이름·일정·단계·메모를 고친다 ----- */
let editId = null;
const ePick = makePicker($("#ePick"), () => {});
function openEdit(id) {
  const t = store.todos.find((x) => x.id === id); if (!t) return;
  editId = id; togglePanel(true); view("edit");
  $("#eTitle").value = t.title || "";
  const hasSteps = !!(t.steps && t.steps.length);
  $("#eWhenBox").hidden = hasSteps; $("#eStepsBox").hidden = !hasSteps;
  ePick.set({ date: t.due || "", time: t.time || "", place: t.place || "" });
  const ol = $("#eSteps"); ol.replaceChildren();
  (t.steps || []).forEach((s) => {
    const li = el("li"); li.dataset.id = s.id;
    const n = el("input"); n.type = "text"; n.value = s.title; n.setAttribute("aria-label", "단계 이름");
    const d = el("input"); d.type = "date"; d.value = s.due || ""; d.setAttribute("aria-label", "단계 날짜");
    li.append(n, d); ol.append(li);
  });
  $("#eNote").value = t.note || ""; ePri.set(t.pri || 0); eCat.set(catOf(t));
  if (hooks.editOpen) hooks.editOpen(t);   // 프로그램: 자료 제출 켜기·끄기
  $("#eMemoBox").hidden = !t.memo; $("#eMemo").value = t.memo || "";
  setTimeout(() => $("#eTitle").focus(), 30);
}
function saveEdit() {
  const t = store.todos.find((x) => x.id === editId); if (!t) { view("list"); return; }
  const title = $("#eTitle").value.trim(); if (!title) { $("#eTitle").focus(); return; }
  const patch = { title, note: $("#eNote").value.trim() || null, pri: ePri.get() || null, cat: eCat.get() };
  if (t.memo) patch.memo = $("#eMemo").value.trim() || null;
  if (t.steps && t.steps.length) {
    const steps = [...$("#eSteps").children].map((li) => { const s = t.steps.find((x) => x.id === li.dataset.id) || {}; const [n, d] = li.querySelectorAll("input"); return { ...s, title: n.value.trim() || s.title, due: d.value || null }; })
      .sort((x, y) => (x.due || "9").localeCompare(y.due || "9"));
    const nx = steps.find((s) => !s.done);
    Object.assign(patch, { steps, due: nx ? nx.due : t.due, time: nx ? nx.time || null : t.time });
  } else {
    const p = ePick.get(); Object.assign(patch, { due: p.date || null, time: (p.date && p.time) || null, place: p.place || null });
  }
  if (patch.due !== t.due || patch.time !== t.time) Object.assign(patch, { alerted: [], snooze: null });   // 날짜가 바뀌면 알림을 새로
  const after = hooks.editSave ? hooks.editSave(t, patch) : null;   // 프로그램: 자료 제출(collect)을 patch 에 넣고, 저장 뒤 할 일(한글 양식 만들기 등)
  if (after === false) return;
  updTodo(t.id, patch); openIds.add(t.id); editId = null; view("list"); if (typeof after === "function") after(); else toast("고쳤어요");
}
$("#eSave").onclick = saveEdit;
$("#eCancel").onclick = () => { editId = null; view("list"); };
$("#eTitle").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) saveEdit(); });

/* ----- 직접 입력: 할 일 이름 + [날짜][시각][장소] 단추, 이름에 날짜를 적으면 단추가 저절로 채워짐 ----- */
const mTouched = { date: false, time: false, place: false };
let mAutoVals = { date: "", time: "", place: "" }, mFound = null;
function mAuto() {
  const text = $("#mTitle").value; mFound = readQuick(text);
  const p = mPick.get(), patch = {};
  for (const k of ["date", "time", "place"]) if (!mTouched[k] || p[k] === mAutoVals[k]) { patch[k] = mFound[k]; mTouched[k] = false; }
  patch.hint = "";   // 설명 칸 빼기(2026-12-12)
  mAutoVals = { date: patch.date ?? p.date, time: patch.time ?? p.time, place: patch.place ?? p.place };
  mPick.patch(patch);
  const name = cleanTitle(text, mFound.cut), got = mFound.date || mFound.time || mFound.place;
  $("#mAuto").hidden = true;   // 설명 문구는 빼기(2026-12-12)
  $("#mAuto").textContent = got ? `적은 글에서 일정을 찾아 채웠어요 · 넣을 이름: ${name}` : "";
}
function addManual() {
  const text = $("#mTitle").value.trim(); if (!text) { $("#mTitle").focus(); return; }
  const p = mPick.get(); const found = mFound || readQuick(text);
  const pr = readPri(text), pri = mPri.get() || pr.pri;
  const title = cleanTitle(pr.text, found.cut);
  const note = ($("#mNote")?.value || "").trim();
  if (note && !p.date) { const f2 = readQuick(note); if (f2.date) { p.date = f2.date; if (!p.time && f2.time) p.time = f2.time; } }   // 일정이 비었으면 메모의 날짜로
  const links = findLinks(text + "\n" + note);
  addTodo({ title: links.length ? title.replace(/\s*(?:https?:\/\/|www\.)\S+/gi, "").trim() || title : title, note: note || null, due: p.date || null, time: (p.date && p.time) || null, place: p.place || null, links: links.length ? links : null, pri: pri || null, cat: mCat.get(), ...(hooks.addExtra ? hooks.addExtra() : {}) });
  if (hooks.addReset) hooks.addReset();
  $("#mTitle").value = ""; if ($("#mNote")) $("#mNote").value = ""; mPick.set({}); mPri.set(0); mCat.set(defCat()); mFound = null; Object.assign(mTouched, { date: false, time: false, place: false }); mAutoVals = { date: "", time: "", place: "" }; $("#mAuto").hidden = true;
  view("list"); say("넣었어요!", 2000);
}

/* ----- 알림 토스트 (되돌리기) ----- */
let toastTimer;
function toast(text, action, fn, ms = 5000) {
  const t = $("#toast"); t.replaceChildren(el("span", null, text));
  const acts = Array.isArray(action) ? action : action ? [[action, fn]] : [];   // [[글, 할 일], …] 도 받는다
  acts.forEach(([label, f], i) => { const b = el("button", i ? "sub" : null, label); b.onclick = () => { t.hidden = true; f(); }; t.append(b); });
  t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), ms);
}

/* ===== 펫 ===== */
let savedPos = null; try { savedPos = JSON.parse(localStorage.getItem("kongi-pos") || "null"); } catch {}
const pet = { x: savedPos?.x ?? 60, y: savedPos?.y ?? 6, dir: 1, speed: 34, state: "walk", pauseUntil: 0, look: 0, quiet: localStorage.getItem("kongi-quiet") === "1", hidden: false };
const P = $("#pet"), stage = $("#stage");
let bubbleTimer, bubbleTodo = null, petAsked = false;
let quietPut = false;
function say(text, ms = 6000, todo = null, actions = true) {
  if (quietPut) return;
  const extra = Array.isArray(actions) ? actions : null;   // [["단추 이름", 누르면 할 일], …] — 프로그램 알림(새 판 설치 등, 수정 106)
  if (!$("#panel").hidden && !todo && !extra) { toast(text); return; }
  petAsked = false;
  const b = $("#bubble"); $("#bText").textContent = text; bubbleTodo = todo;
  $("#bActs").hidden = !(todo && actions === true);
  let bx = $("#bExtra"); if (!bx) { bx = el("div", "bacts"); bx.id = "bExtra"; $("#bActs").after(bx); }
  bx.replaceChildren(...(extra || []).map(([t, fn], i) => { const x = el("button", i ? "btn sm g" : "btn sm", t); x.type = "button"; x.onclick = (e) => { e.stopPropagation(); fn(); }; return x; }));
  bx.hidden = !(extra && extra.length);
  $("#bLater").hidden = settings.snoozeOn === false;
  b.hidden = false; pet.state = "talk"; placeFloat();
  clearTimeout(bubbleTimer); if (ms) bubbleTimer = setTimeout(hush, ms);
}
function hush() { $("#bSnz").hidden = true; $("#bubble").hidden = true; if ($("#bExtra")) $("#bExtra").hidden = true; bubbleTodo = null; petAsked = false; if (pet.state === "talk") pet.state = "walk"; }
function placeFloat() {
  const W = stage.clientWidth, px = pet.x + 28;
  stage.style.setProperty("--py", pet.y + "px");
  // 콩이가 높이 있어 목록 칸 자리가 좁으면 목록은 원래 자리(아래)에
  const room = stage.clientHeight - pet.y - 86 - parseFloat(getComputedStyle(stage).getPropertyValue("--top") || 12);
  stage.style.setProperty("--pp", (room >= 440 ? pet.y : 6) + "px");
  for (const id of ["#bubble", "#panel"]) {
    const f = $(id); if (f.hidden) continue;
    if (id === "#panel" && DOCK === "right") { f.style.left = ""; continue; }
    const w = f.offsetWidth; const left = Math.max(8, Math.min(W - w - 8, px - w / 2));
    f.style.left = left + "px";
    f.style.setProperty("--tail", Math.max(18, Math.min(w - 18, px - left)) + "px");
  }
}
function togglePanel(force) {
  const p = $("#panel"); const show = force ?? p.hidden;
  p.hidden = !show; if (show) { hush(); view("list"); pet.state = "sit"; } else pet.state = "walk";
  placeFloat(); hitAll();
}
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const W = stage.clientWidth;
  const busy = !$("#panel").hidden || !$("#bubble").hidden || pet.quiet || pet.near;
  if (!busy && now > pet.pauseUntil) {
    if (pet.y > 6) pet.y = Math.max(6, pet.y - 240 * dt); // 걸을 때는 바닥으로
    pet.x += pet.dir * pet.speed * dt;
    if (pet.x < 8 || pet.x > W - 64) { pet.dir *= -1; pet.x = Math.max(8, Math.min(W - 64, pet.x)); }
    if (Math.random() < dt * 0.12) pet.pauseUntil = now + 1500 + Math.random() * 2500;
    if (Math.random() < dt * 0.05) pet.dir *= -1;
  }
  const walking = !busy && now > pet.pauseUntil;
  if (!drag.on) { pet.x = Math.max(8, Math.min(W - 64, pet.x)); pet.y = Math.max(6, Math.min(stage.clientHeight - 72, pet.y)); }
  P.style.transform = `translate(${pet.x}px, ${-(pet.y - 6)}px)`;
  P.classList.toggle("walking", walking);
  P.classList.toggle("left", pet.dir < 0);
  P.classList.toggle("talk", pet.state === "talk");
  P.style.setProperty("--look", pet.look.toFixed(2));
  if (!$("#bubble").hidden || !$("#panel").hidden) placeFloat();
  requestAnimationFrame(tick);
}
/* 끌어서 옮기면 그 자리에 고정 */
const drag = { on: false, moved: false, sx: 0, sy: 0, px: 0, py: 0 };
P.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  Object.assign(drag, { on: true, moved: false, sx: e.clientX, sy: e.clientY, px: pet.x, py: pet.y });
  P.setPointerCapture(e.pointerId);
});
P.addEventListener("pointermove", (e) => {
  if (!drag.on) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true; P.classList.add("dragging");
  pet.x = drag.px + dx; pet.y = drag.py - dy;
});
P.addEventListener("pointerup", () => {
  if (!drag.on) return;
  drag.on = false; P.classList.remove("dragging");
  if (drag.moved) {
    pet.x = Math.max(8, Math.min(stage.clientWidth - 64, pet.x)); pet.y = Math.max(6, Math.min(stage.clientHeight - 72, pet.y));
    try { localStorage.setItem("kongi-pos", JSON.stringify({ x: Math.round(pet.x), y: Math.round(pet.y) })); } catch {}
    if (!pet.quiet) setQuiet(true, "여기 있을게요. 다시 걷게 하려면 오른쪽 클릭!");
  }
});
const CHEERS = ["오늘 한 가지만 끝내도 충분해요.", "물 한 잔 마시고 해요!", "쪽지는 복사해서 저한테 주세요.", "선생님, 잘하고 계세요.", "급한 것부터 하나씩!"];
P.addEventListener("click", (e) => {
  e.stopPropagation();
  if (drag.moved) { drag.moved = false; return; }
  P.classList.remove("jump"); void P.offsetWidth; P.classList.add("jump");
  hush(); togglePanel(); return; // 누르면 바로 할 일 칸 열기·닫기
  if (!$("#panel").hidden) { togglePanel(false); return; }
  const open = store.todos.filter((t) => !t.done && !t.info);
  const soon = open.filter((t) => t.due).sort((a, b) => dueAt(a) - dueAt(b))[0];
  if (soon) say(`가장 가까운 일: ${soon.title} (${fmtDue(soon)})\n한 번 더 누르면 목록, Ctrl+V 하면 쪽지 넣기`, 6000);
  else if (open.length) say(`일정 없는 일이 ${open.length}개 있어요.\n한 번 더 누르면 목록, Ctrl+V 하면 쪽지 넣기`, 6000);
  else say(CHEERS[Math.floor(Math.random() * CHEERS.length)] + "\n한 번 더 누르면 목록, Ctrl+V 하면 쪽지 넣기", 5000);
  petAsked = true;
});
P.addEventListener("contextmenu", async (e) => {
  e.preventDefault();
  const items = [
    { label: "쪽지 붙여넣기", click: () => { togglePanel(true); view("paste"); } },
    { label: "할 일 직접 넣기", click: () => { togglePanel(true); view("add"); } },
    { label: "할 일 목록", click: () => togglePanel(true) },
    { type: "separator" },
    { label: pet.quiet ? "다시 걸어 다니기" : "이 자리에 고정 (끌어서 옮겨도 고정돼요)", click: () => setQuiet(!pet.quiet) },
    { label: "모습 바꾸기 (사진 스킨)", click: () => { togglePanel(true); view("set"); accOpen("skinBox"); } },
    { label: "수업 시작 · 콩이 숨기기", click: () => setAway(true) },
    { label: "설정 (숨김 시간)", click: () => { togglePanel(true); view("set"); accOpen("classBox"); } },
    { label: "사용 안내", click: () => { togglePanel(true); view("help"); } },
    { type: "separator" },
    ...(KAPP ? [] : [{ label: "새 판 받기 (콩이 다시 열기)", click: reopenForUpdate }]),
    { label: "다시 읽기 (F5)", click: () => location.reload() },
    { label: DOCK === "right" ? "목록을 콩이 위에 작게" : "목록을 화면 오른쪽에 길게", click: () => setDock(DOCK === "right" ? "pet" : "right") },
    ...(pbox ? [{ label: "목록 칸을 오른쪽 끝 처음 자리로", click: resetPanel }] : []),
    { label: OPEN_AT_START ? "켤 때 목록 열기 끄기" : "켤 때 목록 열어 두기", click: () => setOpenAtStart(!OPEN_AT_START) },
    { label: ON_TOP ? "다른 앱이 위로 오게 (항상 위 끄기)" : "콩이를 늘 맨 위에 (항상 위)", click: () => setOnTop(!ON_TOP) },
    ...(overlay && !KAPP ? [{ label: "창으로 돌아가기", click: () => switchMode("window") }] : []),
    { label: "콩이 끄기", click: quitApp },
  ];
  if (D?.Menu) { try { await D.Menu.popup(items); return; } catch {} }
  togglePanel(true); // 창 메뉴가 없으면 패널로
});
function setQuiet(q, msg) {
  pet.quiet = q; try { localStorage.setItem("kongi-quiet", q ? "1" : "0"); } catch {}
  if (q) try { localStorage.setItem("kongi-pos", JSON.stringify({ x: Math.round(pet.x), y: Math.round(pet.y) })); } catch {}
  $("#quietBtn") && ($("#quietBtn").textContent = q ? "다시 걸어 다니기" : "이 자리에 고정");
  say(msg || (q ? "여기 가만히 있을게요." : "산책 갈게요!"), 2500);
  if (trayOn) setTray();
}

/* ----- 모습(스킨): 사진 → 캐릭터 ----- */
const BOTS = ["kbean", "pea", "soy", "cat", "ham", "ghost", "kitty", "witch"], DEFAULT_BOT = "kbean";   // 콩 모양 콩이 3가지, 기본 = 강낭콩 콩이(2026-12-16)
//   // 달력 고양이·마녀 유령 추가(수정 62)   // 기본 봇: 컴퓨터 고양이, 햄찌, 쪽지 유령(처음 모습)
let skin = null; try { skin = JSON.parse(localStorage.getItem("kongi-skin") || "null"); } catch {}
let skinDoc = null;
function applySkin() {
  const img = $("#skinImg"), svg = P.querySelector("svg");
  const bot = skin?.img ? "" : BOTS.includes(skin?.bot) ? skin.bot : DEFAULT_BOT;   // 기본 봇(수정 36·37): 사진이 없으면 고른 봇, 안 골랐으면 강낭콩 콩이(2026-12-16, 전에는 쪽지 유령)
  BOTS.forEach((k) => { P.querySelector("svg." + k).style.display = !skin?.img && bot === k ? "" : "none"; });
  if (skin?.img) { img.src = skin.img; img.hidden = false; svg.style.display = "none"; }
  else { img.hidden = true; img.removeAttribute("src"); svg.style.display = bot ? "none" : ""; }
  $("#skinPrev").replaceChildren(); if (skin?.img) { const i = el("img"); i.src = skin.img; i.alt = "지금 모습"; $("#skinPrev").append(i); }
  $("#skinReset").hidden = !skin?.img;
  document.querySelectorAll("#botPick .botbtn").forEach((b) => b.classList.toggle("on", !skin?.img && b.dataset.bot === bot));
}
// 기본 모습 고르기 단추: 각 봇 그림을 작게 보여 준다
document.querySelectorAll("#botPick .botbtn").forEach((b) => {
  const src = b.dataset.bot ? P.querySelector("svg." + b.dataset.bot) : P.querySelector("svg");
  const s = src.cloneNode(true); s.removeAttribute("style"); s.classList.add("thumb");
  // 그라데이션 id 를 복사본에서는 새 이름으로(수정 44): 같은 id 가 둘이면 숨겨진 설정 화면 쪽을 가리켜 바탕화면 콩이 몸이 투명해졌다
  s.querySelectorAll("[id]").forEach((n) => {
    const id = n.id, nid = id + "-t" + (b.dataset.bot || "k"); n.id = nid;
    s.querySelectorAll("*").forEach((m) => { for (const at of ["fill", "stroke", "href", "mask", "clip-path", "filter"]) { const v = m.getAttribute(at); if (v && v.includes("#" + id)) m.setAttribute(at, v.split("#" + id + ")").join("#" + nid + ")").replace(new RegExp("^#" + id + "$"), "#" + nid)); } });
  });
  b.prepend(s);
  b.onclick = () => { saveSkin(b.dataset.bot ? { bot: b.dataset.bot } : null); toast(b.textContent.trim() + " 모습으로 바꿨어요"); };
});
async function saveSkin(s) {
  skin = s; applySkin();
  try { if (s) localStorage.setItem("kongi-skin", JSON.stringify(s)); else localStorage.removeItem("kongi-skin"); } catch {}
  if (skinDoc) { try { if (s) await skinDoc.set(s); else await skinDoc.delete(); } catch { toast("계정에 모습을 저장하지 못했어요. 이 컴퓨터에는 바뀌었어요"); } }
}
function loadImage(file) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(file); const i = new Image(); i.onload = () => { res(i); }; i.onerror = rej; i.src = u; });
}
// 이 컴퓨터 안에서 만화 스티커로 바꾸기: 가운데를 정사각형으로 자르고, 색을 단순하게, 테두리를 진하게, 콩 모양으로 오린 뒤 흰 테두리
function cartoonize(img, zoom = 1) {
  const S = 176, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d", { willReadFrequently: true });
  const side = Math.min(img.width, img.height) / zoom, sx = (img.width - side) / 2, sy = Math.max(0, (img.height - side) / 2 - side * 0.08);
  g.filter = "blur(1.2px) saturate(1.35) contrast(1.1)"; g.drawImage(img, sx, sy, side, side, 0, 0, S, S); g.filter = "none";
  const d = g.getImageData(0, 0, S, S), px = d.data, gray = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) { const r = px[i * 4], gg = px[i * 4 + 1], b = px[i * 4 + 2]; gray[i] = 0.3 * r + 0.59 * gg + 0.11 * b;
    for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.round(px[i * 4 + k] / 48) * 48 + 16; }
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x, gx = gray[i + 1] - gray[i - 1] + (gray[i - S + 1] - gray[i - S - 1] + gray[i + S + 1] - gray[i + S - 1]) / 2,
      gy = gray[i + S] - gray[i - S] + (gray[i + S - 1] - gray[i - S - 1] + gray[i + S + 1] - gray[i - S + 1]) / 2;
    if (Math.hypot(gx, gy) > 70) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 40; }
  }
  g.putImageData(d, 0, 0);
  const out = document.createElement("canvas"); out.width = 160; out.height = 184; const o = out.getContext("2d");
  const bean = (ctx, pad) => { ctx.beginPath(); ctx.moveTo(14 + pad, 170 - pad); ctx.bezierCurveTo(4 + pad, 70, 40, 16 + pad, 80, 16 + pad); ctx.bezierCurveTo(120, 16 + pad, 156 - pad, 70, 146 - pad, 170 - pad); ctx.quadraticCurveTo(80, 186 - pad, 14 + pad, 170 - pad); ctx.closePath(); };
  o.fillStyle = "#fff"; bean(o, 0); o.fill();
  o.save(); bean(o, 6); o.clip(); o.drawImage(c, 6, 10, 148, 168); o.restore();
  o.strokeStyle = "rgba(0,0,0,.18)"; o.lineWidth = 2; bean(o, 0); o.stroke();
  return out.toDataURL("image/webp", 0.85).startsWith("data:image/webp") ? out.toDataURL("image/webp", 0.85) : out.toDataURL("image/png");
}
let pickedPhoto = null;
$("#skinFile").addEventListener("change", async () => {
  const f = $("#skinFile").files[0]; if (!f) return;
  if (!/^image\//.test(f.type)) { toast("사진 파일을 골라 주세요"); return; }
  try { pickedPhoto = { file: f, img: await loadImage(f) }; } catch { toast("사진을 열지 못했어요"); return; }
  $("#skinMake").hidden = false; $("#skinZoom").value = "1"; previewLocal();
});
function previewLocal() {
  if (!pickedPhoto) return;
  const url = cartoonize(pickedPhoto.img, +$("#skinZoom").value);
  $("#skinTry").replaceChildren(); const i = el("img"); i.src = url; i.alt = "만든 모습 미리보기"; $("#skinTry").append(i);
  $("#skinTry").dataset.url = url;
}
$("#skinZoom").addEventListener("input", previewLocal);
$("#skinUse").onclick = () => { const url = $("#skinTry").dataset.url; if (!url) return; saveSkin({ kind: "sticker", img: url }); $("#skinMake").hidden = true; toast("새 모습으로 바꿨어요"); };
$("#skinReset").onclick = () => saveSkin(null);
// Claude 에게 캐릭터로 그려 달라기(선택): 사진이 Claude 로 전송됨
async function sanitizeSvg(text) {
  const m = String(text).match(/<svg[\s\S]*<\/svg>/i); if (!m) return null;
  const doc = new DOMParser().parseFromString(m[0], "image/svg+xml");
  const svg = doc.documentElement; if (svg.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) return null;
  doc.querySelectorAll("script,foreignObject,image,use,a,style,iframe").forEach((n) => n.remove());
  doc.querySelectorAll("*").forEach((n) => { for (const at of [...n.attributes]) { if (/^on/i.test(at.name) || /href$/i.test(at.name) || /url\(\s*['"]?(?!#)/i.test(at.value)) n.removeAttribute(at.name); } });
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const str = new XMLSerializer().serializeToString(svg);
  return str.length < 60000 ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(str) : null;
}
$("#skinAi").onclick = async () => {
  if (!pickedPhoto) return;
  const btn = $("#skinAi"); const sample = await claude.use("sample").catch(() => null);
  const lim = sample ? await sample.limits().catch(() => null) : null;
  if (!sample || !lim?.images) { toast("이 화면에서는 Claude 그리기를 쓸 수 없어요. 이 컴퓨터에서 만든 스티커를 써 주세요"); return; }
  btn.disabled = true; btn.textContent = "Claude가 그리는 중…";
  try {
    const r = await sample("Draw ONE cute, simple chibi mascot character inspired by the main person, pet or character in this photo, as a small desktop pet. Keep recognisable features (hair style and colour, glasses, clothing colours, fur colour) but make it a friendly cartoon, not a realistic portrait. Output ONLY one SVG element: viewBox=\"0 0 80 92\", the character standing on the bottom edge, flat colours with soft shading, thick dark outline, big eyes, no text, no background, no <image>, <script>, <style> or external references. No explanation.", { images: [pickedPhoto.file], modelTier: "default" });
    const url = await sanitizeSvg(r.text);
    if (!url) throw new Error("svg");
    $("#skinTry").replaceChildren(); const i = el("img"); i.src = url; i.alt = "Claude가 그린 모습 미리보기"; $("#skinTry").append(i); $("#skinTry").dataset.url = url;
    toast("다 그렸어요. 마음에 들면 '이 모습 쓰기'를 눌러 주세요");
  } catch (e) { toast(e?.code === "not_granted" ? "Claude 그리기를 허락하지 않았어요" : "그림을 만들지 못했어요. 다시 해 보거나 스티커를 써 주세요"); }
  btn.disabled = false; btn.textContent = "Claude에게 캐릭터로 그려 달라기";
};

/* ----- 수업 중에는 숨기: 시간표(자동) + 손으로 켜고 끄기 ----- */
const hm = (d) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
function classNow(now = new Date()) {
  if (!settings.autoHide) return null;
  const wd = now.getDay(); if (wd === 0 || wd === 6) return null;
  const t = hm(now);
  return settings.periods.find((p) => p.days[wd - 1] && p.s <= t && t < p.e) || null;
}
let manualAway = localStorage.getItem("kongi-away") === "1", wasAway = null, showUntil = 0;
const classHides = () => { const c = classNow(); return c && Date.now() >= showUntil ? c : null; };
function isAway() { return manualAway || !!classHides(); }
// 바탕화면 모드에서 숨을 때(앱을 켠 때 포함) 10초 동안 "쉬는 중 · 불러오기" 띠를 보여 줌: 아무것도 안 보여 고장 난 줄 모르게
let flashTimer = 0;
function flashAway() {
  const h = document.documentElement; h.classList.add("awayflash"); clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { h.classList.remove("awayflash"); setHit(false); }, 10000);
}
function applyAway() {
  const cls = classHides(), away = manualAway || !!cls;
  document.documentElement.classList.toggle("away", away);
  const n = $("#awayNote");
  if (n) { n.hidden = !away; if (away) $("#awayText").textContent = manualAway ? "콩이를 숨겨 두었어요. 업무할 때 다시 불러 주세요." : `숨김 시간이라 콩이가 쉬고 있어요 (${cls.e}까지). 할 일 알림은 숨김 시간이 끝나면 알려 드려요.`; }
  if (away && wasAway !== true) { hush(); if (overlay) { togglePanel(false); setHit(false); flashAway(); } }
  if (!away && wasAway === true) setTimeout(checkAlerts, 800);
  if (wasAway !== away && D?.tray) setTrayIfOn();
  wasAway = away;
}
function setAway(v) {
  manualAway = v; try { localStorage.setItem("kongi-away", v ? "1" : "0"); } catch {}
  if (!v) { const c = classNow(); if (c) { const [h, m] = c.e.split(":").map(Number); const end = new Date(); end.setHours(h, m, 0, 0); showUntil = +end; } }
  else showUntil = 0;
  applyAway(); if (!v) say("다시 왔어요!", 2000);
}
function renderClass() {
  const box = $("#classBox"); if (!box) return;
  $("#autoHide").checked = !!settings.autoHide;
  $("#snoozeOn").checked = settings.snoozeOn !== false;   // 다시 알림(수정 47): 기본 켬
  const tb = $("#periods"); tb.replaceChildren();
  settings.periods.forEach((p, i) => {
    const tr = el("tr");
    const tt = el("td", "pt");
    for (const k of ["s", "e"]) {
      const inp = el("input"); inp.type = "text"; inp.inputMode = "numeric"; inp.maxLength = 5; inp.placeholder = "09:00"; inp.value = p[k]; inp.setAttribute("aria-label", `숨김 시간 ${i + 1} ${k === "s" ? "시작" : "끝"}`);
      inp.onchange = () => {
        const m = inp.value.trim().match(/^(\d{1,2})\s*[:.시]?\s*(\d{2})?/);
        const h = m ? +m[1] : NaN, mi = m && m[2] ? +m[2] : 0;
        if (!(h >= 0 && h < 24 && mi < 60)) { inp.value = p[k]; toast("시간은 09:40 처럼 적어 주세요"); return; }
        p[k] = String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0"); inp.value = p[k]; changedSettings();
      };
      tt.append(inp); if (k === "s") tt.append(el("span", null, "~"));
    }
    tr.append(tt);
    p.days.forEach((on, d) => {
      const td = el("td"); const cb = el("input"); cb.type = "checkbox"; cb.checked = on; cb.setAttribute("aria-label", `${"월화수목금"[d]}요일 숨김 시간 ${i + 1}`);
      cb.onchange = () => { p.days[d] = cb.checked; changedSettings(); }; td.append(cb); tr.append(td);
    });
    const td = el("td"); const x = el("button", "del", "×"); x.setAttribute("aria-label", `숨김 시간 ${i + 1} 빼기`);
    x.onclick = () => { settings.periods.splice(i, 1); changedSettings(); renderClass(); }; td.append(x); tr.append(td);
    tb.append(tr);
  });
  $("#periodsHint").textContent = settings.periods.length ? "체크한 요일의 그 시간에 콩이가 숨어요." : "아직 숨김 시간이 없어요. '＋ 숨김 시간 더하기'로 넣어 주세요.";
  const c = classNow(); $("#classNow").textContent = !settings.autoHide ? "꺼져 있어요" : c ? `지금 숨김 시간 (${c.e}까지)` : "지금은 숨김 시간이 아니에요";
}
function changedSettings() { save(); applyAway(); const c = classNow(); $("#classNow").textContent = !settings.autoHide ? "꺼져 있어요" : c ? `지금 숨김 시간 (${c.e}까지)` : "지금은 숨김 시간이 아니에요"; }
$("#autoHide").onchange = () => { settings.autoHide = $("#autoHide").checked; changedSettings(); };
$("#snoozeOn").onchange = () => { settings.snoozeOn = $("#snoozeOn").checked; save(); toast(settings.snoozeOn ? "다시 알림을 써요" : "다시 알림을 끄고 단추를 숨겼어요"); };
$("#addPeriod").onclick = () => {
  const last = settings.periods[settings.periods.length - 1], plus = (t, m) => { const [h, mi] = t.split(":").map(Number), x = h * 60 + mi + m; return String(Math.floor(x / 60) % 24).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0"); };
  const s = last ? plus(last.e, 10) : "09:00";
  settings.periods.push({ s, e: plus(s, 40), days: [true, true, true, true, true] });
  if (!settings.autoHide) { settings.autoHide = true; toast("숨김 시간을 넣어서 '콩이 숨기기'를 켰어요"); }   // 넣으면 바로 쓰이게
  changedSettings(); renderClass();
};
$("#awayNow").onclick = () => setAway(true);
$("#awayBack").onclick = () => setAway(false);

/* ----- 마감 알림: 말풍선 ----- */
function alertsFor(t) {
  const out = [], at = dueAt(t); if (!at || t.done || t.info) return out;
  const where = (t.place ? ` (📍${t.place})` : "") + (hooks.alertExtra ? hooks.alertExtra(t) : "");
  const day = parseDay(t.due);
  // 다가오는 일정(수정 46): 이틀 전·하루 전 오후 3시에 한 번씩(시각이 있는 일정도)
  const d2 = addDays(day, -2); d2.setHours(15, 0);
  out.push({ key: "d-2", at: d2, msg: `모레예요: ${t.title}${where}` });
  if (t.time) {
    const d1 = addDays(day, -1); d1.setHours(15, 0);
    out.push({ key: "d-1", at: d1, msg: `내일 ${fmtTime(t.time)}이에요: ${t.title}${where}` });
    const left = () => { const m = Math.max(1, Math.round((at - Date.now()) / 60e3)); return m >= 60 ? "1시간" : m + "분"; };
    out.push({ key: "60", at: new Date(at - 60 * 60e3), msg: () => `${left()} 뒤 ${t.time}: ${t.title}${where}` });
    out.push({ key: "10", at: new Date(at - 10 * 60e3), msg: () => `${left()} 뒤예요! ${t.title}${where}` });
    out.push({ key: "0", at, msg: () => (Date.now() - at > 5 * 60e3 ? `시간이 지났어요 (${t.time}): ${t.title}${where}` : `지금이에요: ${t.title}${where}`) });
  } else {
    const eve = addDays(day, -1); eve.setHours(15, 0);
    out.push({ key: "d-1", at: eve, msg: `내일이에요: ${t.title}${where}` });
    const morn = new Date(day); morn.setHours(8, 30);
    out.push({ key: "d0", at: morn, msg: `오늘이에요: ${t.title}${where}` });
  }
  return out;
}
function checkAlerts() {
  if (isAway()) return; // 수업 중·숨김: 쉬는 시간에 알려요
  if (!$("#bubble").hidden && bubbleTodo) return; // 앞 알림을 보는 중
  if (!$("#panel").hidden && document.hasFocus()) return; // 목록을 보는 중이면 닫은 뒤에
  const now = new Date();
  for (const t of store.todos) {
    if (t.snooze && now < new Date(t.snooze)) continue;
    if (t.snooze && !t.done) {   // 고른 시각이 됐으면 한 번 다시 알린다(수정 46)
      t.snooze = null; save();
      say(`다시 알려 드려요: ${t.title}` + (t.due ? ` · ${pillText(t)}` : ""), 0, t);
      if (D?.window && !document.hasFocus()) D.window.show().catch(() => {});
      return;
    }
    const due = alertsFor(t).filter((a) => a.at <= now && !(t.alerted || []).includes(a.key));
    if (!due.length) continue;
    const a = due[due.length - 1]; // 가장 최근 시점만 말하고 지난 것은 함께 넘김
    t.alerted = [...new Set([...(t.alerted || []), ...due.map((x) => x.key)])];
    save();
    say(typeof a.msg === "function" ? a.msg() : a.msg, 0, t);
    if (D?.window && !document.hasFocus()) D.window.show().catch(() => {});
    return;
  }
}
$("#bDone").onclick = () => { if (bubbleTodo) updTodo(bubbleTodo.id, { done: true, doneAt: Date.now() }); hush(); say("수고하셨어요!", 2000); };
$("#bLater").onclick = () => { $("#bSnz").hidden = !$("#bSnz").hidden; clearTimeout(bubbleTimer); placeFloat(); };
function snoozeFor(m) {
  const t = bubbleTodo; if (!t || !(m > 0)) return;
  updTodo(t.id, { snooze: new Date(Date.now() + m * 60e3).toISOString() });
  hush(); say(m >= 1440 ? "내일 이 시간에 다시 알려 드릴게요" : `${m >= 60 ? m / 60 + "시간" : m + "분"} 뒤에 다시 알려 드릴게요`, 2500);
}
document.querySelectorAll("#bSnz [data-snz]").forEach((b) => (b.onclick = () => snoozeFor(+b.dataset.snz)));
$("#snzH").onchange = (e) => { const m = +e.target.value; e.target.value = ""; snoozeFor(m); };   // 1~12시간 뒤(수정 85)
$("#snzH").onfocus = () => clearTimeout(bubbleTimer);
// 이 일 알림 끄기: 지금 있는 알림 시점을 모두 '알림 함'으로 → 날짜·시각을 바꾸면 다시 알림(수정 85)
$("#snzOff").onclick = () => {
  const t = bubbleTodo; if (!t) return;
  updTodo(t.id, { snooze: null, alerted: [...new Set([...(t.alerted || []), ...alertsFor(t).map((a) => a.key)])] });
  hush(); say("이 일은 더 알리지 않을게요", 2500);
};
$("#bOpen").onclick = () => { hush(); togglePanel(true); };

/* ----- 패널 버튼 연결 ----- */
document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => view(b.dataset.go)));
// 사용 안내: 설치 전 첫 화면의 안내를 설정의 '사용 안내'에도 그대로(한 곳에서만 고친다)
{ const g = $("#guideBody").cloneNode(true); g.removeAttribute("id"); $("#helpBody").append(g); }
// 글자 크기(수정 24·25, 기본 작게): 자동 = 화면 높이(작업 표시줄 뺀, 윈도우 배율 반영된 CSS px)로 기준 글자를 정하고,
// 윈도우 글꼴 확대로 커진 기본 글자(font:message-box)를 그 기준에 맞게 줄인다. 이 기기에만 저장.
const SIZE_KEY = "kongi-size", SIZE_BASE = { s: 13, m: 15, l: 17 }, SIZE_NAME = { auto: "자동", s: "작게", m: "보통", l: "크게" };
let sizePick = localStorage.getItem(SIZE_KEY) || "s"; if (!SIZE_NAME[sizePick]) sizePick = "s";  // 기본은 작게(수정 25)
function autoBase() { const h = screen.availHeight || innerHeight; return h >= 1000 ? 15 : h >= 820 ? 14 : 13; }
function applySize() {
  const f = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const base = sizePick === "auto" ? autoBase() : SIZE_BASE[sizePick];
  const z = Math.max(0.6, Math.min(1.4, base / f));
  document.documentElement.style.setProperty("--z", z.toFixed(3));
  document.querySelectorAll("#sizeChips [data-size]").forEach((c) => c.classList.toggle("on", c.dataset.size === sizePick));
  const n = $("#sizeNote"); if (n) n.textContent = (sizePick === "auto" ? "화면 크기와 윈도우 배율·글자 크기를 보고 맞췄어요. " : "") + "이 컴퓨터에만 저장돼요.";
  if (typeof fitPanel === "function") try { fitPanel(); } catch {}
}
document.querySelectorAll("#sizeChips [data-size]").forEach((c) => (c.onclick = () => { sizePick = c.dataset.size; try { localStorage.setItem(SIZE_KEY, sizePick); } catch {} applySize(); toast("글자 크기: " + SIZE_NAME[sizePick]); }));
applySize();
// 목록 칸 바탕색·투명도(수정 60): 이 컴퓨터에만 저장
const LOOK_KEY = "kongi-look", BG_COLORS = [["", "흰색", "#ffffff"], ["#fff8d6", "연노랑"], ["#e6f1ff", "연하늘"], ["#fdebf1", "연분홍"], ["#e9f7e4", "연두"], ["#efeafb", "연보라"], ["#f0f0f2", "연회색"]];
let look = {}; try { look = JSON.parse(localStorage.getItem(LOOK_KEY) || "{}") || {}; } catch {}
function applyLook() {
  const p = $("#panel"); if (!p) return;
  if (look.bg) p.style.setProperty("--pbg", look.bg); else p.style.removeProperty("--pbg");
  if (look.t != null) { p.style.setProperty("--pa", (100 - look.t) + "%"); p.style.setProperty("--pa2", Math.min(100, 106 - look.t) + "%"); p.style.setProperty("--pa3", Math.max(75, 100 - look.t) + "%"); } else ["--pa", "--pa2", "--pa3"].forEach((k) => p.style.removeProperty(k));
  const t = look.t != null ? look.t : document.documentElement.classList.contains("overlay") ? 15 : 0;
  $("#alphaIn").value = t; $("#alphaVal").textContent = t + "%";
  const known = BG_COLORS.some(([v]) => v === (look.bg || ""));
  document.querySelectorAll("#bgChips .chip:not(.bgpick)").forEach((c) => c.classList.toggle("on", (c.dataset.bg || "") === (look.bg || "")));
  const bp = $("#bgChips .bgpick"); if (bp) { bp.classList.toggle("on", !known); bp.style.setProperty("--sw", !known ? look.bg : "conic-gradient(#f66,#fd6,#6d6,#6cf,#a7f,#f6c,#f66)"); bp.querySelector("input").value = /^#[0-9a-f]{6}$/i.test(look.bg || "") ? look.bg : "#e6f1ff"; }
}
function saveLook() { try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch {} applyLook(); }
BG_COLORS.forEach(([v, name, sw]) => { const c = el("button", "chip", name); c.type = "button"; c.dataset.bg = v; c.style.setProperty("--sw", sw || v); c.onclick = () => { look.bg = v || null; saveLook(); }; $("#bgChips").append(c); });
{ // 팔레트에서 직접 고르기
  const c = el("label", "chip bgpick", "직접 고르기"); const inp = el("input"); inp.type = "color"; inp.setAttribute("aria-label", "목록 칸 바탕색 직접 고르기");
  inp.addEventListener("input", () => { look.bg = inp.value; saveLook(); }); c.append(inp); $("#bgChips").append(c);
}
$("#alphaIn").addEventListener("input", (e) => { look.t = +e.target.value; saveLook(); });
$("#lookReset").onclick = () => { look = {}; saveLook(); toast("목록 칸 바탕을 처음대로 돌려놓았어요"); };
applyLook();
addEventListener("resize", () => { if (sizePick === "auto") applySize(); });
// 윈도우 배율을 바꾸면(모니터 옮김 포함) 다시 맞춘다
(function watchDpr() { try { matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => { applySize(); watchDpr(); }, { once: true }); } catch {} })();
$("#close").onclick = () => togglePanel(false);
$("#paste").addEventListener("input", suggest);
$("#sAdd").onclick = () => putSuggestion($("#sAdd").dataset.kind === "info" && !sPick.get().date);
let bundleAll = false;
$("#sAlt").onclick = () => { if ($("#sAlt").dataset.mode === "bundle") { bundleAll = true; putSuggestion(false); return; } if ($("#sAlt").dataset.mode === "none") { const t = $("#sTitle").value; view("list"); say(`"${t}" 은(는) 넣지 않았어요.`, 3000); } else putSuggestion(false); };
$("#mAdd").onclick = addManual;
// 개수 칸: 누르면 그것만, 다시 누르면 전체
document.querySelectorAll(".cats button").forEach((b) => (b.onclick = () => { if (!b.dataset.c) listFilter = ""; setCat(b.dataset.c); }));   // [전체] 는 오늘·곧·미정·지난 일정 고르기도 풂
document.querySelectorAll(".tile").forEach((b) => (b.onclick = () => { listFilter = listFilter === b.dataset.f ? "" : b.dataset.f; render(); }));
// 한 칸 입력: 쪽지를 붙여 넣으면 쪽지 분석, 짧게 적고 Enter 면 바로 넣기(날짜·시각·장소는 글에서 찾음)
const qIn = $("#qIn");
qIn.addEventListener("paste", (e) => {
  const text = e.clipboardData?.getData("text/plain") || "";
  if (!/\n/.test(text.trim()) && text.length < 60) return; // 한 줄 짧은 글은 그냥 칸에
  e.preventDefault(); qIn.value = "";
  quickPut(text);
});
qIn.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  if (dict?.active()) { e.preventDefault(); dictThenAdd = true; dict.stop().catch(() => {}); return; }
  const text = qIn.value.trim(); if (!text) { view("add"); return; }
  $("#mTitle").value = text; mAuto(); if (calOn && !mPick.get().date) mPick.patch({ date: calSel });   // 달력에서 날짜를 고른 채 적으면 그 날로
  lastAdded = []; addManual(); qIn.value = "";
  // 무엇으로 들어갔는지 알려 주기(말로 넣었을 때 특히): 되돌리기·고치기(수정 57)
  const t = store.todos.find((x) => x.id === lastAdded[0]); if (!t) return;
  freshIds.add(t.id); render(); setTimeout(() => { freshIds.delete(t.id); render(); }, 4000);
  const undo = () => { store.todos = store.todos.filter((x) => x.id !== t.id); save(); render(); };
  toast(`✓ ${t.pri ? PRI_ICON[t.pri] + " " : ""}"${t.title}" 넣었어요` + (t.due ? " · " + fmtDue(t) : " · 날짜 없음") + (t.place ? " · " + t.place : ""), [["되돌리기", undo], ["고치기", () => openEdit(t.id)]], null, 6000);
});
/* ----- 말로 할 일 넣기(수정 55): Claude 받아쓰기(dictation). 안 되는 곳(설치한 앱 창 등)은 윈도우 받아쓰기(Win+H) 안내 ----- */
let dict = null, dictBuf = "", dictThenAdd = false;
claude.use("dictation").then((d) => {
  dict = d; if (!d) return;
  d.onPartial(({ text }) => { if (!d.active()) return; qIn.value = (dictBuf + " " + text).trim(); qIn.classList.toggle("partial", !!text); });
  d.onFinal(({ text }) => { dictBuf = (dictBuf + text).replace(/^\s+/, ""); qIn.value = dictBuf; qIn.classList.remove("partial"); });
  d.onState(({ state, reason }) => {
    const on = state !== "idle";
    $("#qMic").classList.toggle("on", on); $(".quick").classList.toggle("listening", on);
    $("#qMic").setAttribute("aria-label", on ? "그만 듣기" : "말로 할 일 넣기"); $("#qMic").title = on ? "그만 듣기 (다 말하면 Enter)" : "말로 할 일 넣기";
    if (on) return;
    qIn.classList.remove("partial"); qIn.value = dictBuf.trim() || qIn.value;
    if (dictThenAdd) { dictThenAdd = false; if (qIn.value.trim()) qIn.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })); return; }
    if (reason === "unavailable") { dict = null; micFallback(); return; }
    if (reason === "rate_limited" || reason === "upstream_error") toast("받아쓰기가 잠깐 안 돼요. 조금 뒤에 다시 눌러 주세요");
    if (qIn.value.trim()) { qIn.focus(); say("맞으면 Enter, 틀린 곳은 고친 뒤 Enter 하세요", 3500); }
  });
}).catch(() => {});
const isMac = /Mac/.test(navigator.platform || navigator.userAgent);
function micFallback() {
  qIn.focus();
  toast(isMac ? "받아쓰기: fn 키를 두 번 누르고 말하세요. 다 말하면 Enter" : "받아쓰기: Win 키 + H 를 누르고 말하세요. 다 말하면 Enter", null, null, 7000);
}
$("#qMic").onclick = () => {
  if (!dict) { micFallback(); return; }
  if (dict.active()) { dict.stop().catch(() => {}); return; }
  dictBuf = qIn.value.trim(); dictThenAdd = false;
  dict.start().catch((e) => {
    const c = e?.code;
    if (c === "not_granted") { dict = null; toast("마이크를 허락하지 않았어요. 대신 " + (isMac ? "fn 두 번" : "Win+H") + " 받아쓰기를 쓸 수 있어요", null, null, 6000); }
    else if (c === "unavailable") { dict = null; micFallback(); }
    else if (c === "rate_limited" || c === "upstream_error") toast("받아쓰기가 잠깐 안 돼요. 조금 뒤에 다시 눌러 주세요");
  });
  qIn.focus();
};
$("#qPlus").onclick = () => { const text = qIn.value.trim(); view("add"); if (text) { $("#mTitle").value = text; qIn.value = ""; mAuto(); } };
$("#mTitle").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) addManual(); });
let mTimer = 0;
$("#mTitle").addEventListener("input", () => { clearTimeout(mTimer); mTimer = setTimeout(mAuto, 250); });
// 콩이를 누른 뒤(입력 칸 밖에서) Ctrl+V 하면 바로 제안 화면으로
document.addEventListener("paste", (e) => {
  if (e.target.closest && e.target.closest("input, textarea")) return;
  const text = e.clipboardData?.getData("text/plain") || "";
  if (!text.trim()) return;
  e.preventDefault();
  quickPut(text);
});
// 빠르게 넣기(수정 40): 쪽지를 붙여 넣으면 확인 화면 없이 바로 할 일에 넣고, 알림에서 되돌리기·고치기.
// 확인이 필요한 쪽지(할 일이 아닌 안내, 날짜를 골라야 하는 것, 이미 지난 일정)는 지금처럼 제안 화면을 연다
function quickPut(text) {
  if (tryImport(text)) return;   // 콩이 '복사하기'로 옮긴 할 일 묶음이면 가져오기
  togglePanel(true); view("paste"); $("#paste").value = text; suggest();
  if (!cur || cur.kind === "choice" || cur.kind === "info" || cur.past) {
    setTimeout(() => $("#sug").scrollIntoView({ block: "start", behavior: "smooth" }), 50); return;
  }
  lastAdded = []; putSuggestion(false, true);
  const ids = lastAdded.slice(); if (!ids.length) return;
  const items = ids.map((id) => store.todos.find((t) => t.id === id)).filter(Boolean), one = items[0];
  ids.forEach((id) => freshIds.add(id)); render();
  setTimeout(() => { ids.forEach((id) => freshIds.delete(id)); render(); }, 4000);
  const undo = () => { const set = new Set(ids); store.todos = store.todos.filter((t) => !set.has(t.id)); save(); render(); };
  const fix = () => { undo(); view("paste"); $("#paste").value = text; suggest(); setTimeout(() => $("#sug").scrollIntoView({ block: "start", behavior: "smooth" }), 50); };
  const what = items.length > 1 ? `${items.length}개 넣었어요` : `"${one.title}" 넣었어요`;
  const when = items.length > 1 ? "" : one.steps && one.steps.length ? ` · 단계 ${one.steps.length}개` : one.due ? " · " + fmtDue(one) : " · 날짜를 못 찾았어요";
  toast("✓ " + what + when, [["되돌리기", undo], ["고치기", fix]], null, 6000);
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#panel").hidden) togglePanel(false); else hush(); } });

/* ===== 데스크톱 앱 (Claude 데스크톱 앱에 설치했을 때) ===== */
let D = null, overlay = false, ignoring = false;
const PREF = "kongi-mode"; // "overlay" | "window"
function drawIcon(size = 256) {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d"); const s = size / 256;
  g.scale(s, s);
  const grd = g.createLinearGradient(0, 40, 0, 230); grd.addColorStop(0, "#7cc4ff"); grd.addColorStop(1, "#2f7de0");
  g.fillStyle = grd; g.beginPath(); g.moveTo(40, 200); g.bezierCurveTo(30, 80, 80, 40, 128, 40); g.bezierCurveTo(176, 40, 226, 80, 216, 200); g.quadraticCurveTo(128, 226, 40, 200); g.fill();
  g.fillStyle = "#fff"; for (const x of [96, 160]) { g.beginPath(); g.ellipse(x, 120, 22, 26, 0, 0, 7); g.fill(); }
  g.fillStyle = "#1d2433"; for (const x of [100, 164]) { g.beginPath(); g.ellipse(x, 124, 11, 13, 0, 0, 7); g.fill(); }
  g.strokeStyle = "#1d2433"; g.lineWidth = 7; g.lineCap = "round"; g.beginPath(); g.arc(128, 160, 20, 0.2, Math.PI - 0.2); g.stroke();
  g.fillStyle = "#ffcc3d"; g.save(); g.translate(150, 46); g.rotate(0.5); g.fillRect(-8, -40, 16, 44); g.fillStyle = "#f6a6b2"; g.fillRect(-8, -48, 16, 9); g.restore();
  return c.toDataURL("image/png");
}
// 나눠 주는 링크(배포판). 아티팩트 안에서는 자기 공유 주소를 알 수 없어 여기에 적어 둔다
const SHARE_URL = "https://claude.ai/artifact/DWCWgeDUJRtnU8Rc9Qye67";
$("#copyLink").onclick = async () => {
  try { await navigator.clipboard.writeText(SHARE_URL); toast("링크를 복사했어요. Claude 앱에서 붙여 넣어 열어 주세요"); }
  catch { toast("복사하지 못했어요. 주소: " + SHARE_URL, null, null, 12000); }
};
function setupInstallUi() {
  const box = $("#install"), btn = $("#installBtn");
  const offer = (state) => {
    if (state === "opened" || state === "cancelled") return;
    const open = state === "installed" && D?.install?.open;
    if (open || state === "available") {
      box.hidden = false; btn.hidden = false; btn.textContent = open ? "설치한 앱 열기" : "데스크톱 앱으로 설치";
      btn.onclick = () => D.install[open ? "open" : "request"]().then(offer, () => {});
    } else { box.hidden = true; $("#getApp").hidden = false; }   // 웹: 앱 받기 → 링크 복사 → 앱에서 설치 안내(수정 49)
  };
  D?.install?.state().then(offer, () => offer("unavailable")) ?? offer("unavailable");
}
const WIN_OPTS = { width: 380, height: 640, minWidth: 340, minHeight: 420 };
// 목록 칸: "right" = 화면 오른쪽에 메모장처럼 길게(기본), "pet" = 콩이 위 말풍선 모양
let DOCK = localStorage.getItem("kongi-dock") || "right";
let OPEN_AT_START = localStorage.getItem("kongi-open") === "1";
// 오른쪽 목록 칸의 자리: 화면 오른쪽 끝에서 얼마나 떨어졌는지(r)·위(t)·폭(w)·높이(h). 없으면 오른쪽 끝에 위아래로 길게
let pbox = null; try { pbox = JSON.parse(localStorage.getItem("kongi-panel") || "null"); } catch {}
let pdrag = null;
function fitPanel() {
  const p = $("#panel"); if (!p) return;
  const W = innerWidth, H = innerHeight;
  if (!pbox) { ["--pr", "--pt", "--pw", "--ph", "--pcw"].forEach((k) => p.style.removeProperty(k)); return; }
  const w = Math.max(220, Math.min(W - 16, pbox.w)), h = Math.max(260, Math.min(H - 16, pbox.h));
  const r = Math.max(0, Math.min(W - w, pbox.r)), t = Math.max(0, Math.min(H - h, pbox.t));
  p.style.setProperty("--pr", r + "px"); p.style.setProperty("--pt", t + "px"); p.style.setProperty("--pw", w + "px"); p.style.setProperty("--ph", h + "px");
  // 달력 폭은 목록 폭과 따로(사용자 2026-12-18: "월 달력을 가로로 키우면 목록 보기로 돌아갈 때 폭이 그대로 유지됨 → 목록 보기는 원래 폭으로")
  if (pbox.cw) p.style.setProperty("--pcw", Math.max(300, Math.min(W - 16, pbox.cw)) + "px"); else p.style.removeProperty("--pcw");
}
function resetPanel() { pbox = null; try { localStorage.removeItem("kongi-panel"); } catch {} fitPanel(); toast("목록 칸을 오른쪽 끝으로 돌려놓았어요"); }
function startPanelDrag(e, mode) {
  if (!overlay || DOCK !== "right" || e.button !== 0) return;
  if (mode === "move" && e.target.closest("button, input, textarea, select, a, label")) return;   // label: 수업모드 스위치(수정 99)
  const p = $("#panel"), b = p.getBoundingClientRect();
  const cal = p.hasAttribute("data-cal");
  pdrag = { mode, sx: e.clientX, sy: e.clientY, r: innerWidth - b.right, t: b.top, w: b.width, h: b.height, cal, lw: cal ? (pbox?.w ?? 266) : b.width, cw: cal ? b.width : pbox?.cw };
  e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); setHit(true);
  document.documentElement.classList.add("pdragging");
}
function movePanelDrag(e) {
  if (!pdrag) return;
  const dx = e.clientX - pdrag.sx, dy = e.clientY - pdrag.sy, s = pdrag;
  const keepW = s.lw ?? s.w, keepCw = s.cw;   // 달력일 때 끈 폭은 달력 폭(cw)에만, 목록일 때는 목록 폭(w)에만
  const nw = s.mode.includes("l") ? s.w - dx : s.w;
  if (s.mode === "move") pbox = { r: s.r - dx, t: s.t + dy, w: keepW, h: s.h, cw: keepCw };
  else pbox = { r: s.r, t: s.t, w: s.cal ? keepW : nw, h: s.mode.includes("b") ? s.h + dy : s.h, cw: s.cal ? nw : keepCw };
  if (!pbox.cw) delete pbox.cw;
  fitPanel();
}
function endPanelDrag() {
  if (!pdrag) return; pdrag = null; document.documentElement.classList.remove("pdragging");
  try { localStorage.setItem("kongi-panel", JSON.stringify(pbox)); } catch {}
}
/* ----- 목록 칸 끌기(위 줄)·크기 바꾸기(왼쪽·아래 가장자리) ----- */
{
  const p = $("#panel");
  for (const k of ["l", "b", "lb"]) { const g = el("div", "rz rz-" + k); g.setAttribute("aria-hidden", "true"); p.append(g); g.addEventListener("pointerdown", (e) => startPanelDrag(e, k)); g.addEventListener("pointermove", movePanelDrag); g.addEventListener("pointerup", endPanelDrag); g.addEventListener("pointercancel", endPanelDrag); }
  const head = $("#panel .ph");
  head.addEventListener("pointerdown", (e) => startPanelDrag(e, "move")); head.addEventListener("pointermove", movePanelDrag); head.addEventListener("pointerup", endPanelDrag); head.addEventListener("pointercancel", endPanelDrag);
  fitPanel();
}
function applyDock() { document.documentElement.classList.toggle("dockR", DOCK === "right"); }
function setDock(v) { DOCK = v; try { localStorage.setItem("kongi-dock", v); } catch {} applyDock(); placeFloat(); renderPermsAgain(); }
function setOpenAtStart(v) { OPEN_AT_START = v; try { localStorage.setItem("kongi-open", v ? "1" : "0"); } catch {} renderPermsAgain(); toast(v ? "앱을 켜면 할 일 목록이 바로 열려요" : "콩이를 누를 때만 목록이 열려요"); }
let lastPerms = {};
function renderPermsAgain() { if (D?.permissions) renderPerms(lastPerms); }
applyDock();
// 항상 위: 기본은 끔 → 다른 앱을 고르면 그 앱이 콩이 위로 온다. 알림 때는 콩이가 잠깐 앞으로 나온다.
let ON_TOP = localStorage.getItem("kongi-top") === "1";
const OVL_OPTS = { dragHeight: 0, frame: false, transparent: true, alwaysOnTop: ON_TOP, resizable: false, hasShadow: false, maximizable: false, fullscreenable: false };
function setOnTop(v) { ON_TOP = v; if (trayOn) setTray(); try { localStorage.setItem("kongi-top", v ? "1" : "0"); } catch {} if (overlay) D.window.setOptions({ ...OVL_OPTS, alwaysOnTop: v }).catch(() => {}); else toast(v ? "바탕화면에 꺼냈을 때 늘 맨 위에 있어요" : "다른 앱을 고르면 그 앱이 위로 와요"); }
async function setupDesktop() {
  D.app.dock.setIcon(drawIcon()).catch(() => {});
  let st = {}; try { st = await D.permissions.state(); } catch {}
  const wantOverlay = (localStorage.getItem(PREF) || "overlay") === "overlay" && st.overlay === "granted";
  let r; try { r = await D.window.setOptions(wantOverlay ? OVL_OPTS : WIN_OPTS); } catch { r = null; }
  if (r?.reloading) return; // 창을 다시 만드는 중: 새로 열린 페이지가 이어서 한다
  overlay = wantOverlay && r?.applied === "now";
  document.documentElement.classList.toggle("overlay", overlay); applyLook();
  document.documentElement.classList.add("installed");
  if (overlay) { await placeStrip(); if (isAway()) flashAway(); }
  if (st["menu-bar"] === "granted") setTray();
  if (st.shortcuts === "granted") setShortcut();
  renderPerms(st);
  if (!overlay) {
    placeSmall();
    offerOverlay(st.overlay, r?.applied);
    // 기본은 바탕화면 모드: 창으로 돌아가기를 고른 적이 없으면, 열 때 바로 허락을 묻고 꺼낸다
    const auto = (localStorage.getItem(PREF) || "overlay") === "overlay";
    if (auto && st.overlay !== "denied" && st.overlay !== "unavailable") {
      if (document.visibilityState === "visible") goOverlay(true);
      else document.addEventListener("visibilitychange", function once() { if (document.visibilityState === "visible") { document.removeEventListener("visibilitychange", once); goOverlay(true); } });
      // 허락은 클릭에서만 물을 수 있어서 위 자동 시도가 조용히 실패할 수 있다(새 판이 올라온 날):
      // 창 안 아무 곳이나 처음 누르면 그 클릭으로 허락을 묻고 바로 바탕화면으로 꺼낸다(단추를 찾지 않아도 됨)
      document.addEventListener("click", function firstClick(e) {
        document.removeEventListener("click", firstClick, true);
        if (overlay || e.target.closest?.("#outBox")) return; // 꺼내기 단추는 자기가 처리
        goOverlay();
      }, true);
      if (st.overlay !== "granted") $("#outNote").textContent = "새 판이 올라와서 '화면 위에 띄우기' 허락을 한 번 더 받아요. 이 창 아무 곳이나 한 번 누르고 '허용'을 고르면 바로 바탕화면으로 나가요.";
    }
  }
}
// 창 모드(처음 설치·새 판으로 허락을 다시 물을 때): 할 일 창 너비로 화면 오른쪽에 위아래 가득
async function placeSmall() {
  try {
    const ds = await D.screen.getAllDisplays();
    const d = ds.find((x) => x.bounds.x === 0 && x.bounds.y === 0) || ds[0], wa = d.workArea;
    const w = Math.min(380, wa.width - 16); // 세로는 화면(작업 표시줄 뺀 곳) 높이 그대로
    await D.window.setBounds({ x: wa.x + wa.width - w, y: wa.y, width: w, height: wa.height });
  } catch {}
}
// 창 모드일 때: 바탕화면에 꺼내는 큰 단추(허락은 클릭에서만 물을 수 있음). 새 판이 올라오면 허락을 다시 물어요.
function offerOverlay(state, applied) {
  const box = $("#outBox"), btn = $("#outBtn"), note = $("#outNote");
  if (state === "unavailable") { box.hidden = false; btn.hidden = true; note.textContent = "이 컴퓨터에서는 바탕화면에 띄우기를 쓸 수 없어요(Claude 설정에서 꺼져 있거나 아직 준비 중이에요). 잠시 뒤 앱을 다시 열어 보세요."; return; }
  box.hidden = false; btn.hidden = false;
  if (state === "denied") {
    btn.textContent = "🖥 '화면 위에 띄우기' 허락 열기";
    note.textContent = "전에 '허락 안 함'을 눌렀어요. 허락 창에서 '화면 위에 띄우기(overlay)'를 켠 뒤 다시 눌러 주세요.";
    btn.onclick = async () => { await D.permissions.manage().catch(() => {}); const s = await D.permissions.state().catch(() => ({})); if (s.overlay === "granted") goOverlay(); else offerOverlay(s.overlay); };
    return;
  }
  if (state === "granted" && applied === "next_open") note.textContent = "다음에 앱을 열 때 바탕화면으로 나와요. 지금 바로 보려면 단추를 눌러 주세요.";
  btn.onclick = () => goOverlay();
}
async function goOverlay(auto) {
  try { localStorage.setItem(PREF, "overlay"); } catch {}
  let s; try { s = await D.permissions.request(["overlay", "menu-bar"]); } /* 단축키는 설정에서 따로(처음 묻는 창을 줄임) */ catch { if (!auto) toast("허락을 묻지 못했어요. 이 창을 한 번 누른 뒤 다시 해 주세요"); return; }
  if (s.overlay !== "granted") { offerOverlay(s.overlay); return; }
  let r; try { r = await D.window.setOptions(OVL_OPTS); } catch { toast("바탕화면으로 꺼내지 못했어요"); return; }
  if (r?.applied === "next_open") { $("#outNote").textContent = "앱을 완전히 닫았다가(작업 표시줄 오른쪽 콩이 아이콘 → 종료) 다시 열면 바탕화면으로 나와요."; }
}
// 화면 배율·해상도가 바뀌면(예: 175% → 100%) 창을 새 작업 영역에 다시 맞춘다
let lastWA = "";
async function watchScreen() {
  if (!overlay) return;
  try {
    const ds = await D.screen.getAllDisplays();
    const d = ds.find((x) => x.bounds.x === 0 && x.bounds.y === 0) || ds[0];
    const k = JSON.stringify(d.workArea) + d.scaleFactor;
    if (k !== lastWA) { lastWA = k; await placeStrip(d); }
  } catch {}
}
setInterval(watchScreen, 3000);
window.addEventListener("resize", () => { fitPanel(); setTimeout(watchScreen, 300); });
async function placeStrip(d0) {
  try {
    const ds = d0 ? [d0] : await D.screen.getAllDisplays();
    const d = ds.find((x) => x.bounds.x === 0 && x.bounds.y === 0) || ds[0];
    lastWA = JSON.stringify(d.workArea) + d.scaleFactor;
    const H = d.workArea.height; // 오른쪽 목록 칸이 화면 위아래로 길게 들어가도록 작업 영역 전체(투명한 곳은 클릭이 통과)
    await D.window.setBounds({ x: d.workArea.x, y: d.workArea.y + d.workArea.height - H, width: d.workArea.width, height: H });
    winB = await D.window.getBounds().catch(() => null);
    // 창 맨 위에 Claude 가 붙이는 안내 띠("콘텐츠는 사용자가 생성한 것으로…")가 있으면 그 높이만큼 창을 화면 위로 올려 띠를 화면 밖으로(수정 64).
    // 띠 높이 = 창 높이 - 페이지 높이. 띠가 없으면 0 이라 그대로. 윈도우가 막으면 지금처럼 보일 뿐.
    await new Promise((r) => setTimeout(r, 120));
    const top = winB ? Math.round(winB.height - innerHeight) : 0;
    if (top > 4 && top < 80) {
      try { await D.window.setBounds({ x: d.workArea.x, y: d.workArea.y - top, width: d.workArea.width, height: H + top }); } catch {}
      winB = await D.window.getBounds().catch(() => winB);
    }
    ignoring = false; await setHit(false); fitPanel();
  } catch {}
}
function hitAll() { if (overlay) setHit(false); }
// 콩이·말풍선·목록 위에서만 마우스를 받고, 나머지(투명한 곳)는 뒤의 다른 앱으로 통과시킨다.
// 호출이 겹치거나 실패해도 상태가 어긋나지 않게 한 번에 하나씩, 성공한 뒤에만 상태를 바꾼다.
let hitWant = null, hitBusy = false;
async function setHit(over) {
  if (!overlay) return;
  hitWant = over; if (hitBusy) return; hitBusy = true;
  while (hitWant !== null) {
    const w = hitWant; hitWant = null;
    if (w === !ignoring) continue;
    try { await D.window.setIgnoreMouseEvents(!w, w ? undefined : { forward: true }); ignoring = !w; } catch {}
  }
  hitBusy = false;
}
// 마우스가 가만히 있거나(콩이가 걸어 나감·말풍선이 닫힘) 움직임 알림이 빠져도 0.25초마다 다시 확인
let winB = null, lastMove = 0;
async function hitPoll() {
  if (!overlay || !D?.screen) return;
  try {
    if (!winB) winB = await D.window.getBounds();
    const c = await D.screen.getCursorScreenPoint();
    const inset = Math.max(0, Math.round(winB.height - innerHeight));   // 창 위 안내 띠만큼 페이지가 아래에서 시작
    const x = c.x - winB.x, y = c.y - winB.y - inset;
    const inside = x >= 0 && y >= 0 && x < winB.width && y < winB.height;
    if (Date.now() - lastMove < 600) return;  // 마우스가 움직이는 중이면 움직임 알림(정확한 자리)을 믿는다 — 둘이 엇갈려 켜졌다 꺼졌다 하지 않게
    const over = inside && overHit(x, y);
    if (!drag.on && !catchAll && !pdrag) setHit(over);
  } catch {}
}
setInterval(hitPoll, 150);
// 클릭 받을 곳: 콩이·말풍선·목록 위, 그리고 그 둘레 16px(느린 컴퓨터에서도 누르기 전에 미리 클릭을 받게, 수정 53)
function overHit(x, y) {
  if (document.elementFromPoint(x, y)?.closest(".hit")) return true;
  const m = 16;
  for (const h of document.querySelectorAll(".hit")) {
    if (h.hidden) continue;
    const r = h.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m) return true;
  }
  return false;
}
document.addEventListener("mousemove", (e) => {
  const r = P.getBoundingClientRect(); const cx = r.left + r.width / 2;
  const dist = Math.hypot(e.clientX - cx, e.clientY - (r.top + r.height / 2));
  pet.near = dist < 120; pet.look = Math.max(-1, Math.min(1, (e.clientX - cx) / 160));
  lastMove = Date.now();
  if (overlay && !catchAll && !pdrag) setHit(overHit(e.clientX, e.clientY));
});
document.addEventListener("mouseleave", () => { pet.near = false; if (overlay && !catchAll) setHit(false); });
function setTray() {
  trayOn = true;
  D.tray.set({
    icon: drawIcon(64), iconIsTemplate: false, toolTip: "할 일 콩이",
    menu: [
      { label: "할 일 목록", click: () => { D.window.show().catch(() => {}); togglePanel(true); } },
      { label: "쪽지 붙여넣기 (Ctrl+Shift+T)", click: openPaste },
      { label: isAway() ? (manualAway ? "콩이 불러오기 (Ctrl+Shift+K)" : "숨김 시간 (자동 숨김)") : "콩이 숨기기 (Ctrl+Shift+K)", enabled: manualAway || !isAway(), click: () => setAway(!manualAway) },
      { label: pet.quiet ? "다시 걸어 다니기" : "이 자리에 고정", click: () => setQuiet(!pet.quiet) },
      ...(KAPP ? [] : [{ label: overlay ? "창으로 보기" : "화면에 꺼내기", click: () => switchMode(overlay ? "window" : "overlay") }]),
      { label: ON_TOP ? "항상 위 끄기" : "콩이를 늘 맨 위에", click: () => setOnTop(!ON_TOP) },
      ...(KAPP ? [] : [{ label: "새 판 받기 (콩이 다시 열기)", click: reopenForUpdate }]),
      { label: "다시 읽기", click: () => location.reload() },
      ...(KAPP ? [] : [{ label: "콩이 끄기", click: quitApp }]),   // 프로그램은 트레이 아래쪽 '끝내기'
    ],
  }).catch(() => {});
}
function openPaste() { D?.window.show().catch(() => {}); togglePanel(true); view("paste"); }
let trayOn = false;
// Claude 의 "새 버전이 있습니다 → 새로고침" 알림은 콩이 창 안에 그려지는데, 투명한 곳은 클릭이 뒤로 빠져
// 그 단추가 눌리지 않는다. 20초 동안 창 전체가 클릭을 받게 해서 알림 단추를 누를 수 있게 한다.
// (콩이의 location.reload() 는 지금 판을 다시 읽을 뿐 새 판을 받지 않는다)
let catchAll = false, catchTimer = 0;
// 새 판 받기(수정 38): location.reload() 는 지금 판을 다시 읽을 뿐이다. 창 설정을 바꾸면 Claude 가 창을 새로 만들며
// 최신 판을 불러오므로("창으로 보기 → 바탕화면에 꺼내기"와 같은 일), 잠깐 다른 창 설정을 주어 창을 다시 만든다.
// 다시 열린 페이지는 저장된 모드(바탕화면/창)로 돌아간다. 새 판이면 '화면 위에 띄우기' 허락을 한 번 더 묻는다.
async function reopenForUpdate() {
  if (!D?.window) { location.reload(); return; }
  say("새 판을 받으려고 콩이를 다시 열어요…", 3000, null, false);
  const opts = overlay ? WIN_OPTS : { ...WIN_OPTS, minHeight: WIN_OPTS.minHeight + 1 };
  setTimeout(async () => {
    let r = null; try { r = await D.window.setOptions(opts); } catch {}
    if (!r?.reloading) location.reload();
  }, 600);
}
function letNoticeClick() {
  if (!overlay) { toast("가운데 알림의 '새로고침'을 눌러 주세요"); return; }
  catchAll = true; clearTimeout(catchTimer); setHit(true);
  document.documentElement.classList.add("catchall");
  say("20초 동안 Claude 알림의 '새로고침' 단추를 누를 수 있어요.\n(이동안은 다른 앱이 눌리지 않아요)", 20000, null, false);
  catchTimer = setTimeout(() => { catchAll = false; document.documentElement.classList.remove("catchall"); setHit(false); }, 20000);
}
// 바탕화면 모드는 테두리·× 단추가 없으므로 끄기를 따로 둔다
function quitApp() {
  if (KAPP) { kongiApp.quit(); return; }
  try { window.close(); } catch {}
  setTimeout(() => { D?.window?.hide().catch(() => {}); }, 400);
}
// 새로고침 키: 창 테두리가 없어도 F5 · Ctrl+R 로 다시 읽기
document.addEventListener("keydown", (e) => {
  if (e.key === "F5" || ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "r")) { e.preventDefault(); location.reload(); }
});
function setTrayIfOn() { if (trayOn) setTray(); }
function setShortcut() { D.globalShortcut.register("Control+Shift+T", () => { if (manualAway) setAway(false); openPaste(); }).catch(() => {}); D.globalShortcut.register("Control+Shift+K", () => { setAway(!manualAway); if (!manualAway) D.window.show().catch(() => {}); }).catch(() => {}); }
async function switchMode(m) {
  try { localStorage.setItem(PREF, m); } catch {}
  if (m === "overlay") { try { const s = await D.permissions.request(["overlay"]); if (s.overlay !== "granted") { renderPerms(s); return; } } catch { return; } }
  try { await D.window.setOptions(m === "overlay" ? OVL_OPTS : WIN_OPTS); } catch {}
  if (m !== "overlay") placeSmall();
}
function renderPerms(st) {
  lastPerms = st || {};
  if (KAPP) { renderProgramSettings(); return; }
  const box = $("#perms"); box.replaceChildren();
  const rows = [
    ["overlay", overlay ? "창으로 보기" : "화면 아래에 꺼내기", "다른 창 위, 화면 아래를 걸어 다녀요", () => switchMode(overlay ? "window" : "overlay")],
    ["shortcuts", "단축키", "Ctrl+Shift+T 쪽지 붙여넣기 · Ctrl+Shift+K 콩이 숨기기/불러오기", async () => { const s = await D.permissions.request(["shortcuts"]).catch(() => null); if (s?.shortcuts === "granted") setShortcut(); renderPerms(s || st); }],
    ["dock", DOCK === "right" ? "할 일 목록 · 화면 오른쪽" : "할 일 목록 · 콩이 위", DOCK === "right" ? "콩이를 누르면 메모장처럼 화면 오른쪽에 길게 열려요" : "콩이를 누르면 콩이 위에 작게 열려요", () => setDock(DOCK === "right" ? "pet" : "right")],
    ["open", OPEN_AT_START ? "켤 때 목록 열기 · 켜짐" : "켤 때 목록 열기 · 꺼짐", "앱을 켜면 할 일 목록을 처음부터 열어 둬요", () => setOpenAtStart(!OPEN_AT_START)],
    ["top", ON_TOP ? "항상 위 · 켜짐" : "항상 위 · 꺼짐", ON_TOP ? "콩이가 늘 다른 앱 위에 있어요" : "다른 앱을 고르면 그 앱이 콩이 위로 와요. 알림 때는 콩이가 앞으로 나와요", () => setOnTop(!ON_TOP)],
    ["menu-bar", "트레이 아이콘", "작업 표시줄 오른쪽 아이콘에서 열기·숨기기", async () => { const s = await D.permissions.request(["menu-bar"]).catch(() => null); if (s?.["menu-bar"] === "granted") setTray(); renderPerms(s || st); }],
  ];
  for (const [k, label, help, fn] of rows) {
    const li = el("li", "perm"); const t = el("span"); t.append(el("b", null, label), el("small", null, help));
    const s = st[k];
    const b = el("button", "btn sm", k === "dock" ? (DOCK === "right" ? "콩이 위로" : "오른쪽으로") : k === "open" ? (OPEN_AT_START ? "끄기" : "켜기") : k === "top" ? (ON_TOP ? "끄기" : "켜기") : k === "overlay" ? (overlay ? "창으로" : "꺼내기") : s === "granted" ? "켜짐" : s === "denied" ? "권한 열기" : "켜기");
    const own = k === "top" || k === "dock" || k === "open";
    b.disabled = k !== "overlay" && !own && s === "granted";
    b.onclick = !own && s === "denied" ? () => D.permissions.manage().catch(() => {}) : fn;
    li.append(t, b); box.append(li);
  }
}

/* ----- 할 일 옮기기: 아티팩트 콩이 → Windows 프로그램(내보내기·가져오기) ----- */
const EXPORT_APP = "kongi-todo";
function exportText() {
  return JSON.stringify({ app: EXPORT_APP, v: 1, exportedAt: new Date().toISOString(), todos: store.todos, settings, skin, look, size: sizePick });
}
function exportName() { const d = new Date(); return `콩이-할일-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.json`; }
$("#expFile").onclick = async () => {
  const text = exportText();
  if (KAPP) { const ok = await kongiApp.saveExport(exportName(), text).catch(() => false); if (ok) toast("내보냈어요"); return; }
  try {
    const a = el("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = exportName();
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast("'" + exportName() + "' 파일로 내려받았어요. 안 받아졌으면 '복사하기'를 써 주세요", null, null, 7000);
  } catch { toast("파일로 내보내지 못했어요. '복사하기'를 써 주세요"); }
};
$("#expCopy").onclick = async () => {
  try { await navigator.clipboard.writeText(exportText()); toast(`할 일 ${store.todos.length}개를 복사했어요. 프로그램 콩이를 누르고 Ctrl+V 하면 옮겨져요`, null, null, 8000); }
  catch { toast("복사하지 못했어요. '파일로 내보내기'를 써 주세요"); }
};
$("#impFile").addEventListener("change", async (e) => {
  const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
  const text = await f.text().catch(() => "");
  if (!tryImport(text)) toast("콩이에서 내보낸 파일이 아니에요");
});
$("#impPaste").onclick = async () => {
  let text = ""; try { text = await navigator.clipboard.readText(); } catch {}
  if (!tryImport(text)) toast("복사한 할 일이 없어요. 아티팩트 콩이의 '복사하기'를 먼저 눌러 주세요", null, null, 6000);
};
// 내보낸 글이면 할 일을 합쳐 넣고 true. 같은 할 일(id)이 이미 있으면 그대로 둔다
function tryImport(text) {
  const t = (text || "").trim();
  if (!t.startsWith("{") || !t.includes(EXPORT_APP)) return false;
  let data; try { data = JSON.parse(t); } catch { return false; }
  if (data?.app !== EXPORT_APP || !Array.isArray(data.todos)) return false;
  const before = { todos: store.todos.map((x) => ({ ...x })), settings: JSON.parse(JSON.stringify(settings)) };
  const have = new Set(store.todos.map((x) => x.id));
  const add = data.todos.filter((x) => x && x.id && x.title != null && !have.has(x.id));
  store.todos = [...store.todos, ...add.map((x) => ({ ...x }))];
  if (data.settings && Array.isArray(data.settings.periods) && !settings.periods.length) settings = JSON.parse(JSON.stringify(data.settings));
  if (data.skin && !skin) saveSkin(data.skin);
  if (data.look && !Object.keys(look).length) { look = { ...data.look }; saveLook(); }
  save(); render(); renderClass(); applyAway();
  togglePanel(true); view("list");
  const same = data.todos.length - add.length;
  toast(`할 일 ${add.length}개를 가져왔어요` + (same ? ` · 이미 있던 ${same}개는 그대로` : ""), "되돌리기", () => { store.todos = before.todos; settings = before.settings; save(); render(); renderClass(); applyAway(); }, 8000);
  return true;
}

/* ----- Windows 프로그램 설정(아티팩트의 '데스크톱 앱 설정' 자리) ----- */
async function renderProgramSettings() {
  const box = $("#perms"); box.replaceChildren();
  let info = {}, ds = [];
  try { [info, ds] = await Promise.all([kongiApp.info(), kongiApp.displays()]); } catch {}
  const row = (label, help, btnText, fn) => {
    const li = el("li", "perm"); const t = el("span"); t.append(el("b", null, label), el("small", null, help)); li.append(t);
    if (btnText) { const b = el("button", "btn sm", btnText); b.onclick = fn; li.append(b); }
    box.append(li); return li;
  };
  row(info.autoStart ? "자동 실행 · 켜짐" : "자동 실행 · 꺼짐", "윈도우를 켜면 콩이도 저절로 켜져요", info.autoStart ? "끄기" : "켜기", async () => { await kongiApp.setAutoStart(!info.autoStart).catch(() => {}); renderProgramSettings(); });
  if (ds.length > 1) {
    const li = row("콩이를 띄울 모니터", "교사용 모니터를 골라 주세요. 학생이 보는 화면(TV·프로젝터)에는 띄우지 않아요");
    const ch = el("div", "chips monpick");
    ds.forEach((d, i) => { const c = el("button", "chip" + (d.current ? " on" : ""), (i + 1) + (d.primary ? " (주)" : "")); c.type = "button"; c.title = d.name; c.onclick = async () => { await kongiApp.chooseDisplay(d.id).catch(() => {}); toast(d.name + "에 띄웠어요"); renderProgramSettings(); }; ch.append(c); });
    li.append(ch);
  }
  row(DOCK === "right" ? "할 일 목록 · 화면 오른쪽" : "할 일 목록 · 콩이 위", DOCK === "right" ? "콩이를 누르면 메모장처럼 화면 오른쪽에 길게 열려요" : "콩이를 누르면 콩이 위에 작게 열려요", DOCK === "right" ? "콩이 위로" : "오른쪽으로", () => setDock(DOCK === "right" ? "pet" : "right"));
  row(OPEN_AT_START ? "켤 때 목록 열기 · 켜짐" : "켤 때 목록 열기 · 꺼짐", "콩이를 켜면 할 일 목록을 처음부터 열어 둬요", OPEN_AT_START ? "끄기" : "켜기", () => setOpenAtStart(!OPEN_AT_START));
  row(ON_TOP ? "항상 위 · 켜짐" : "항상 위 · 꺼짐", ON_TOP ? "콩이가 늘 다른 창 위에 있어요" : "다른 창을 고르면 그 창이 콩이 위로 와요. 알림 때는 콩이가 앞으로 나와요", ON_TOP ? "끄기" : "켜기", () => { setOnTop(!ON_TOP); renderProgramSettings(); });
  row("단축키", "Ctrl+Shift+T 쪽지 붙여넣기 · Ctrl+Shift+K 콩이 숨기기/불러오기");
  row("저장 폴더", "할 일은 이 컴퓨터의 내 폴더에 저장되고, 하루 한 번 backup 폴더에 복사돼요", "열기", () => kongiApp.openDataDir().catch(() => {}));
}
if (KAPP) {
  kongiApp.onTrayOpen(() => togglePanel(true));
  kongiApp.onDisplayChanged(() => { if (overlay) placeStrip(); });
  kongiApp.onProgramChanged(() => { if (!$("#panel").hidden) renderProgramSettings(); });
}

/* ----- 프로그램 전용 기능에 넘겨줄 것(아티팩트에서는 쓰는 곳이 없음) ----- */
window.kongi = { accAdd, accOpen, hooks, add: addTodo, quickPut, setTodos: (list) => { store.todos = fixPlaces(list); save(); render(); }, cats: { m: mCat, e: eCat, s: sCat }, catOf, get todos() { return store.todos; }, setFilter: (f) => { listFilter = listFilter === f ? "" : f; render(); }, save, render, updTodo, toast, say, hush, view, togglePanel, el, $, openIds, setHit, fmtDue, pillText, pillTone, readQuick, cleanTitle, get listCat() { return listCat; }, get listFilter() { return listFilter; } };

/* ----- 시작 ----- */
(async () => {
  requestAnimationFrame(tick);
  renderClass(); applyAway(); applySkin();
  $("#quietBtn").textContent = pet.quiet ? "다시 걸어 다니기" : "이 자리에 고정";
  $("#quietBtn").onclick = () => setQuiet(!pet.quiet);
  setInterval(() => { applyAway(); checkAlerts(); }, 20000);
  initStore().then(() => setTimeout(checkAlerts, 1500));
  try { D = await claude.use("desktop"); } catch { D = null; }
  if (D?.window && D?.permissions) { try { await setupDesktop(); } catch {} } else { setupInstallUi(); $("#perms").replaceChildren(el("li", "perm-note", "설정은 데스크톱 앱으로 설치한 뒤에 바꿀 수 있어요.")); }
  // 설치 전(웹에서 처음 연 사람)은 사용 안내가 먼저 보이게 목록은 닫아 둔다. 콩이를 누르면 열림
  if (!overlay && $("#outBox").hidden && document.documentElement.classList.contains("installed")) togglePanel(true);
  P.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); P.click(); } });
  // 새 판으로 바뀌면 한 번 알려 주기(판 이름은 index.html 의 <html data-ver>)
  const VER = document.documentElement.dataset.ver || "";
  const verEl = document.querySelector(".ver"); if (verEl && VER) verEl.textContent = "콩이 판 " + VER;
  if (KAPP) kongiApp.info().then((i) => { if (verEl) verEl.textContent = `프로그램 ${i.version}${i.test ? " · 시험판 " + i.test : ""} (콩이 판 ${VER})`; }).catch(() => {});
  let seenVer = ""; try { seenVer = localStorage.getItem("kongi-ver") || ""; localStorage.setItem("kongi-ver", VER); } catch {}
  if (VER && seenVer && seenVer !== VER && !isAway()) setTimeout(() => say(`새 판(${VER})으로 바뀌었어요!`, 5000), 1500);
  if (overlay && OPEN_AT_START && !isAway()) togglePanel(true);
  else if (overlay && !isAway()) setTimeout(() => { const n = store.todos.filter((t) => !t.done && !t.info && t.due && dayGap(t.due) <= 0).length; if (!bubbleTodo) say(n ? `안녕하세요! 오늘까지 할 일이 ${n}개 있어요.` : "안녕하세요! 쪽지를 복사해서 저를 누르고 Ctrl+V 해 주세요.", 4000); }, 1200);
})();
}
