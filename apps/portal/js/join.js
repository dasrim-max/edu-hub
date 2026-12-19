// 학생 화면(/join.html). 학생은 계정이 없고 실명을 적지 않는다(가명 방식, docs/학생-가명-설계.md).
//  ① 참여 코드(QR·링크로 왔으면 건너뜀) → ② 같은 기기의 이전 학생이면 "7번 · 파란고래 맞나요?" → ③ 학년·반(담임 반 링크면 건너뜀)
//  → 내 번호(1~30) → 처음이면 별명 고르기 + 비밀 그림 2개 정하기 / 다음부터는 비밀 그림 2개(확인 방식이 (다)면 번호만)
//  학급 QR(입장 방식 "학급으로"): ① → ③ 학년·반(담임 반 링크면 건너뜀) → "3학년 2반으로 들어가요" [들어가기] → 앱. 번호·별명·비밀 그림 없음
//  별명 QR(입장 방식 "별명으로", 2026-12-18): ① → (이 기기에서 쓰던 별명이면 "초록거북 맞나요?") → ③ 학년·반(담임 반 링크면 건너뜀)
//    → 별명 고르기 → 앱. 학생 명단·번호·비밀 그림 없음, 처음 들어온 때부터 1시간. 이 기기 열쇠(hub:nickDevice)로 같은 별명에 이어 들어온다
//  ④ 수업 중(?as=student&c=<수업 흐름 id>): 앱만 화면 전체에. 교사가 바꾸면 새 앱이 처음부터. 수업이 아니면 대기·안내 3종.
//  링크 토큰·참여 코드는 주소의 # 뒤로만 받아(서버 기록에 남지 않게) 읽은 뒤 지운다. 별명은 textContent 로만 넣는다.
import { studentCall, loadStudent, saveStudent, clearStudent, studentLogout, getClient, startIdleLogout } from "/shared/index.js";
import { normJoinCode, isUuid } from "/shared/util.js";
import { PATHS } from "/shared/config.js";
import { h } from "/shared/ui.js";
import { loadingBox, errorBox, emptyBox } from "/shared/dialog.js";
import { PICTURES, pictureSvg, pictureName } from "/shared/secret-pics.js";
import { loadTabletRoster, tabletNameOf } from "/shared/roster.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const q = new URLSearchParams(location.search);

const MSG = {
  code: "참여 코드나 링크가 올바르지 않아요. 선생님께 다시 물어봐 주세요.",
  chars: "참여 코드에 쓰지 않는 글자가 있어요(I, O, 0, 1). 다시 확인해 주세요.",
  len: "참여 코드는 6글자예요. 다시 확인해 주세요.",
  idle: "오래 사용하지 않아 나가졌어요. 다시 들어와 주세요.",
  expired: "입장 시간이 끝났어요. 다시 들어와 주세요.",
  net: "인터넷 연결을 확인해 주세요.",
};
const WAIT = {
  off: ["🌙", ["지금은 수업 시간이", "아니에요"], "선생님이 수업을 시작하면 화면이 바뀌어요."],
  prep: ["⏳", ["선생님이 활동을", "준비하고 있어요"], "잠시만 기다려 주세요."],
  no: ["🔒", ["지금은 참여할 수", "없어요"], "선생님께 확인해 주세요."],
  cls: ["🔒", ["이 활동은 학급으로", "참여할 수 없어요"], "선생님께 확인해 주세요."],
  nck: ["🔒", ["이 활동은 별명으로", "참여할 수 없어요"], "선생님께 확인해 주세요."],
};

/** 이 기기의 별명 입장 열쇠(무작위, 서버에는 링크별 해시만). 저장이 막힌 기기는 이번 탭에서만 */
let memDeviceKey = null;
function deviceKey() {
  try {
    let k = localStorage.getItem("hub:nickDevice");
    if (!/^[A-Za-z0-9_-]{43}$/.test(k || "")) { k = newKey(); localStorage.setItem("hub:nickDevice", k); }
    return k;
  } catch { return (memDeviceKey ??= newKey()); }
}
function newKey() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const lines = (el, arr) => el.replaceChildren(...arr.flatMap((t, i) => (i ? [h("br"), t] : [t])));

function go(view) {
  $$("[data-view]").forEach((v) => { v.hidden = v.dataset.view !== view; });
  $("[data-stu-top]").hidden = view === "class";          // 수업 중에는 쌤허브 요소 없음
  document.body.classList.toggle("is-class", view === "class");
  $$("[data-error]").forEach((e) => { e.hidden = true; });
  if (view !== "wait" && view !== "class") $(`[data-view="${view}"] input, [data-view="${view}"] button`)?.focus();
}
function err(view, text) { const e = $(`[data-view="${view}"] [data-error]`); e.textContent = text; e.hidden = false; }
function wait(kind) {
  const [emoji, title, text] = WAIT[kind];
  $("[data-wait-emoji]").textContent = emoji; lines($("[data-wait-title]"), title); $("[data-wait-text]").textContent = text;
  go("wait");
}

if (q.get("as") === "student" && isUuid(q.get("c"))) lesson(q.get("c"));
else entry();

/** 입장 배경 그림: 앱 하나를 연 초대면 그 앱 그림(같은 사이트 /경로 또는 https://), 아니면 공통 색 번짐 그대로 */
function showBg(src) {
  const img = $("[data-stu-bg]");
  if (!img || typeof src !== "string" || !/^(\/[^\s/][^\s]*|https:\/\/[^\s]+)$/.test(src)) return;
  img.onload = () => { img.hidden = false; };
  img.onerror = () => { img.hidden = true; };
  img.src = src;
}

/* ───────── ①②③ 입장 ───────── */
function entry() {
  let ref = null, info = null;
  let gc = null;          // { grade, class_no }
  let number = null;      // 고른 번호
  let setup = null;       // 처음 정하기: { nickname: bool, picture: bool, nicknames: [] }
  let nick = null;        // 고른 별명
  let pic = null;         // 비밀 그림: { mode: "setup"|"confirm"|"check", first: [a,b]|null, taps: [] }
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("t") || hash.get("c")) {
    // t: 링크·QR의 토큰, c: 첫 화면에서 넣은 참여 코드. 읽은 뒤 주소창에서 지우고 이 탭에서만 기억한다
    ref = hash.get("t") ? { link_token: hash.get("t") } : { join_code: normJoinCode(hash.get("c")) };
    if (!ref.link_token && !ref.join_code) ref = null;
    try { ref ? sessionStorage.setItem("hub:joinRef", JSON.stringify(ref)) : sessionStorage.removeItem("hub:joinRef"); } catch { /* 저장 불가 */ }
    history.replaceState(null, "", location.pathname + location.search);
  } else {
    try { ref = JSON.parse(sessionStorage.getItem("hub:joinRef") || "null"); } catch { ref = null; }
  }
  const forget = () => { ref = null; try { sessionStorage.removeItem("hub:joinRef"); } catch { /* 무시 */ } };

  for (let g = 1; g <= 6; g++) $("#s-grade").append(new Option(`${g}학년`, g));
  for (let c = 1; c <= 30; c++) $("#s-class").append(new Option(`${c}반`, c));

  /** 입장 서버 함수 부르기(링크·반·이 기기 세션을 붙여서) */
  const join = (action, extra = {}) => {
    const s = loadStudent();
    return studentCall("student-join", { action, ...ref, session_token: s?.token, device_key: deviceKey(), ...(gc || {}), ...extra });
  };
  /** 버튼을 잠깐 막고 부른다(두 번 누르기 방지) */
  async function busyCall(view, fn) {
    const btns = $$(`[data-view="${view}"] button`).filter((b) => !b.disabled); btns.forEach((b) => { b.disabled = true; });
    try { return await fn(); } finally { btns.forEach((b) => { b.disabled = false; }); }
  }

  async function start() {
    if (!ref) {
      go("code");
      const why = q.get("reason");
      if (MSG[why]) err("code", MSG[why]);
      return;
    }
    const r = await join("info");
    if (!r.data.ok) { forget(); go("code"); err("code", r.data.message || (r.status === 0 ? MSG.net : MSG.code)); return; }
    info = r.data;
    showBg(info.app_bg);
    if (info.entry_mode === "class") {
      // 같은 기기에 이 QR 로 들어온 학급 세션이 있으면 그 반으로 이어 들어가기
      if (info.current) { gc = { grade: info.current.grade, class_no: info.current.class_no }; showClassGo(); return; }
      chooseClass(); return;
    }
    if (info.entry_mode === "nick" && info.current) {
      // 이 기기에서 이 QR 로 쓰던 별명이 있으면 "초록거북 맞나요?"
      $("[data-prev-label]").textContent = info.current.label;
      $("[data-prev-class]").textContent = `${info.current.grade}학년 ${info.current.class_no}반`;
      go("confirm"); return;
    }
    if (info.current) {
      // 교사가 이 교실 태블릿에 실명 표를 넣어 두었으면 실명으로("김민준 맞나요?")
      try { await loadTabletRoster(); } catch { /* 저장소가 막혀 있으면 이름표 */ }
      $("[data-prev-label]").textContent = tabletNameOf(info.current) || info.current.label;
      $("[data-prev-class]").textContent = `${info.current.grade}학년 ${info.current.class_no}반`;
      go("confirm"); return;
    }
    chooseClass();
  }
  function chooseClass() {
    const auto = info.class_mode === "auto" && info.fixed;
    $("[data-back-class]").hidden = !!auto;
    if (auto) { gc = { grade: info.fixed.grade, class_no: info.fixed.class_no }; afterClass(); }
    else go("class-pick");
  }
  const isClassLink = () => info?.entry_mode === "class";
  const isNickLink = () => info?.entry_mode === "nick";
  const afterClass = () => (isClassLink() ? showClassGo() : isNickLink() ? showNickPick() : showNumbers());

  /* 별명으로 입장: 학생 명단 없이 별명만 고른다 */
  async function showNickPick() {
    $("[data-nicks]").replaceChildren(loadingBox());
    go("nick");
    const r = await join("nicknames");
    if (!r.data.ok) { $("[data-nicks]").replaceChildren(errorBox(r.data.message || MSG.net, showNickPick)); return; }
    showNicks(r.data.nicknames);
  }
  async function nickEnter() {
    const r = await busyCall("nick", () => join("nick_enter", { nickname: nick }));
    if (r.data.ok) { done(r.data); return; }
    if (r.data.error === "nickname_taken") { showNicks(r.data.nicknames); err("nick", r.data.message); return; }
    err("nick", r.data.message || MSG.net);
  }

  /* 학급으로 입장: "3학년 2반으로 들어가요" → [들어가기] */
  function showClassGo() {
    $("[data-classgo-label]").textContent = `${gc.grade}학년 ${gc.class_no}반`;
    $("[data-classgo-app]").textContent = info.app_name ? `${info.app_name} · 번호 없이 우리 반으로 참여해요.` : "번호 없이 우리 반으로 참여해요.";
    $("[data-classgo-back]").hidden = info.class_mode === "auto" && !!info.fixed;
    go("class-go");
  }
  async function classGo() {
    const r = await busyCall("class-go", () => join("class_enter"));
    if (r.data.ok) { done(r.data); return; }
    err("class-go", r.data.message || MSG.net);
  }

  /* 내 번호: 명단에 있는 번호만 누를 수 있다. 아직 별명을 안 정한 번호는 옅은 파랑 */
  async function showNumbers() {
    go("number");
    $("[data-number-class]").textContent = `${gc.grade}학년 ${gc.class_no}반`;
    const box = $("[data-numbers]");
    box.replaceChildren(loadingBox());
    const r = await join("numbers");
    if (!r.data.ok) { box.replaceChildren(errorBox(r.data.message || MSG.net, showNumbers)); return; }
    const have = new Map(r.data.numbers.map((n) => [n.number, n]));
    if (!have.size) { box.replaceChildren(emptyBox("아직 번호가 없어요", "선생님이 학생 명단에 번호를 만들면 들어올 수 있어요.")); return; }
    const max = Math.max(...have.keys());
    const btns = [];
    for (let n = 1; n <= Math.max(max, 20); n++) {
      const it = have.get(n);
      btns.push(h("button", { class: "ss-stu__num" + (it && !it.ready ? " is-new" : ""), type: "button", "data-number": n, disabled: !it, text: String(n), "aria-label": `${n}번` }));
    }
    box.replaceChildren(...btns);
    box.querySelector("button:not(:disabled)")?.focus();
  }
  async function pickNumber(n) {
    number = n;
    const r = await busyCall("number", () => join("start", { number }));
    if (r.status === 423) { go("locked"); return; }
    if (!r.data.ok) {
      if ($('[data-view="number"]').hidden) await showNumbers();      // 같은 기기 학생으로 바로 왔을 때
      err("number", r.data.message || MSG.net); return;
    }
    if (r.data.session_token) { done(r.data); return; }            // 확인 없음: 바로 입장
    if (r.data.need === "setup") {
      setup = { nickname: r.data.nickname, picture: r.data.picture };
      if (setup.nickname) showNicks(r.data.nicknames); else showPic("setup");
      return;
    }
    showPic("check");
  }

  /* 별명 고르기 */
  function showNicks(list) {
    nick = null;
    $("[data-nick-sub]").textContent = isNickLink()
      ? `${gc.grade}학년 ${gc.class_no}반 · 친구들 화면에는 별명만 보여요. 들어온 때부터 1시간 동안 참여해요.`
      : `${gc.grade}학년 ${gc.class_no}반 ${number}번 · 친구들 화면에는 번호와 별명이 보여요.`;
    $("[data-nick-next]").disabled = true;
    const box = $("[data-nicks]");
    if (!list?.length) box.replaceChildren(emptyBox("고를 수 있는 별명이 없어요", "선생님께 알려 주세요."));
    else box.replaceChildren(...list.map((w) => h("button", { class: "ss-stu__choice", type: "button", role: "radio", "aria-checked": "false", "data-nick": w, text: w })));
    go("nick");
  }
  async function moreNicks() {
    const r = await busyCall("nick", () => join("nicknames"));
    if (!r.data.ok) { err("nick", r.data.message || MSG.net); return; }
    showNicks(r.data.nicknames);
  }

  /* 비밀 그림: setup(처음 2개) → confirm(한 번 더) / check(다음부터) */
  function showPic(mode, first = null) {
    pic = { mode, first, taps: [] };
    const [title, sub] = mode === "setup" ? [["비밀 그림 2개를", "순서대로 골라요"], "나만 아는 그림이에요. 친구에게 보여 주지 마세요. 선생님이 보는 앞에서 정해요."]
      : mode === "confirm" ? [["한 번 더", "같은 순서로 눌러요"], "방금 고른 그림 2개를 같은 순서로 눌러요."]
      : [["비밀 그림 2개를", "순서대로 눌러요"], `${gc.grade}학년 ${gc.class_no}반 ${number}번`];
    lines($("[data-pic-title]"), title);
    $("[data-pic-sub]").textContent = sub;
    $("[data-pics]").replaceChildren(...PICTURES.map((_, i) => h("button", { class: "ss-stu__pic", type: "button", "data-pic": i, "aria-label": pictureName(i) }, pictureSvg(i))));
    dots();
    go("pic");
  }
  const dots = () => $$("[data-pic-dots] span").forEach((d, i) => d.classList.toggle("is-on", i < pic.taps.length));
  async function tapPic(i) {
    if (pic.taps.length >= 2 || pic.taps.includes(i)) return;
    pic.taps.push(i); dots();
    if (pic.taps.length < 2) return;
    const secret = pic.taps.slice();
    if (pic.mode === "setup") { setTimeout(() => showPic("confirm", secret), 250); return; }
    if (pic.mode === "confirm") {
      if (secret[0] !== pic.first[0] || secret[1] !== pic.first[1]) {
        showPic("setup"); err("pic", "처음 고른 그림과 달라요. 다시 2개를 골라 주세요."); return;
      }
      await saveSetup(secret); return;
    }
    const r = await busyCall("pic", () => join("enter", { number, secret }));
    if (r.data.ok) { done(r.data); return; }
    if (r.status === 423) { go("locked"); return; }
    pic.taps = []; dots();
    err("pic", r.data.message || MSG.net);
  }
  async function saveSetup(secret = null) {
    const view = secret ? "pic" : "nick";
    const r = await busyCall(view, () => join("setup", { number, nickname: nick, secret }));
    if (r.data.ok) { done(r.data); return; }
    if (r.data.error === "nickname_taken") { showNicks(r.data.nicknames); err("nick", r.data.message); return; }
    if (r.status === 423) { go("locked"); return; }
    if (r.data.error === "already_set") { await showNumbers(); err("number", r.data.message); return; }
    if (secret) { showPic("setup"); err("pic", r.data.message || MSG.net); } else err("nick", r.data.message || MSG.net);
  }

  function done(d) {
    const st = d.student;
    saveStudent({ token: d.session_token, kind: st.kind === "class" ? "class" : "student", id: st.id ?? null, number: st.number ?? null, nickname: st.nickname ?? null, grade: st.grade, class_no: st.class_no, nick: st.nick === true });
    forget();
    location.replace(d.redirect || PATHS.landing);
  }

  $("#code-form").addEventListener("ss:code", (e) => {
    const raw = e.detail.value;
    if (raw.length !== 6) { err("code", MSG.len); return; }
    const code = normJoinCode(raw);
    if (!code) { err("code", MSG.chars); return; }
    ref = { join_code: code };
    try { sessionStorage.setItem("hub:joinRef", JSON.stringify(ref)); } catch { /* 무시 */ }
    start().catch(() => { go("code"); err("code", MSG.net); });
  });
  // 같은 기기의 이전 학생: 확인 없음이면 바로, 비밀 그림이면 같은 학생이라도 그 번호의 비밀 그림부터(서버의 can_resume)
  $("[data-yes]").addEventListener("click", async () => {
    const cur = info.current;
    gc = { grade: cur.grade, class_no: cur.class_no };
    if (isNickLink()) {
      const r = await busyCall("confirm", () => join("nick_enter", { resume: true }));
      if (r.data.ok) { done(r.data); return; }
      info.current = null; showNickPick(); return;            // 1시간이 지났거나 지워진 별명: 새로 고르기
    }
    if (cur.can_resume) {
      const r = await busyCall("confirm", () => join("enter", { resume: true }));
      if (r.data.ok) { done(r.data); return; }
    }
    await pickNumber(cur.number);
  });
  $("[data-no]").addEventListener("click", async () => {
    const s = loadStudent(); clearStudent();
    if (s?.token) await studentCall("student-session", { action: "logout", session_token: s.token });
    info.current = null; chooseClass();
  });
  $("#class-form").addEventListener("submit", (e) => {
    e.preventDefault();
    gc = { grade: Number($("#s-grade").value), class_no: Number($("#s-class").value) };
    afterClass();
  });
  $("[data-back-class]").addEventListener("click", () => go("class-pick"));
  $("[data-classgo]").addEventListener("click", classGo);
  $("[data-classgo-back]").addEventListener("click", () => go("class-pick"));
  $("[data-numbers]").addEventListener("click", (e) => { const b = e.target.closest("[data-number]"); if (b && !b.disabled) pickNumber(Number(b.dataset.number)); });
  $("[data-nicks]").addEventListener("click", (e) => {
    const b = e.target.closest("[data-nick]"); if (!b) return;
    nick = b.dataset.nick;
    $$("[data-nick]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    $("[data-nick-next]").disabled = false;
  });
  $("[data-more-nicks]").addEventListener("click", moreNicks);
  $("[data-nick-next]").addEventListener("click", () => { if (!nick) return; if (isNickLink()) nickEnter(); else if (setup.picture) showPic("setup"); else saveSetup(); });
  $("[data-pics]").addEventListener("click", (e) => { const b = e.target.closest("[data-pic]"); if (b) tapPic(Number(b.dataset.pic)); });
  $("[data-pic-reset]").addEventListener("click", () => showPic(pic.mode === "confirm" ? "setup" : pic.mode));
  $("[data-locked-back]").addEventListener("click", () => showNumbers());
  // 같은 탭에서 새 QR 링크를 열어 # 뒤만 바뀐 경우에도 처음부터 다시
  addEventListener("hashchange", () => { const p = new URLSearchParams(location.hash.slice(1)); if (p.get("t") || p.get("c")) location.reload(); });
  addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
  start().catch(() => { go("code"); err("code", MSG.net); });
}

/* ───────── ④ 수업 중 ───────── */
async function lesson(flowId) {
  const s = loadStudent();
  if (!s?.token) { location.replace(PATHS.join); return; }
  const expired = () => { clearStudent(); location.replace(`${PATHS.join}?reason=expired`); };
  const stage = $('[data-view="class"]');
  /** 앱 주소에 학생용 쿼리(as=student, c=활동, 틀 안 표시 embed=1)를 붙인다 */
  const frameUrl = (base, contentId) => {
    const u = new URL(base, location.origin);
    u.searchParams.set("as", "student"); u.searchParams.set("c", contentId); u.searchParams.set("embed", "1");
    return u.pathname + u.search + u.hash;
  };

  // 자동 로그아웃(20분, 1분 전 경고)·세션 연장: 틀 안 앱의 조작도 함께 본다(공통 팝업)
  startIdleLogout({ logout: (o) => studentLogout(o) }, {
    onTouch: async () => { const t = await studentCall("student-session", { action: "touch", session_token: s.token }); if (t.status === 401) expired(); },
  });

  let shownNo = null, listening = false, busy = false, again = false;
  async function refresh() {
    if (busy) { again = true; return; }
    busy = true;
    try {
      const r = await studentCall("student-session", { action: "flow_state", session_token: s.token, flow_id: flowId });
      if (r.status === 401) return expired();
      if (r.status === 0) return;                                   // 잠깐 끊김: 지금 화면을 그대로 둔다
      if (!r.data.ok) { shownNo = null; return wait("no"); }
      const st = r.data;
      if (!listening && st.channel_key) { listening = true; listen(st.channel_key); }
      if (st.switch_no === shownNo) return;
      shownNo = st.switch_no;
      if (!st.live) return wait("off");
      if (st.class_blocked) return wait("cls");
      if (st.nick_blocked) return wait("nck");
      if (!st.step) return wait("prep");
      // 새 틀을 만들어 앱이 처음부터 시작되게 한다
      stage.replaceChildren(h("iframe", { src: frameUrl(st.step.url, st.step.content_id), title: st.step.title, allow: "fullscreen; clipboard-write; camera; microphone", referrerpolicy: "no-referrer" }));
      go("class");
    } finally {
      busy = false;
      if (again) { again = false; refresh(); }
    }
  }
  async function listen(key) {
    try {
      const sb = await getClient();
      sb.channel(`flow-${key}`).on("broadcast", { event: "switch" }, () => refresh()).subscribe((status) => {
        if (status === "SUBSCRIBED") refresh();                     // 연결되는 사이에 바뀐 것을 놓치지 않게
      });
    } catch { listening = false; /* 실시간 연결이 안 되면 주기 확인만으로 동작한다 */ }
  }
  await refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 30_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  addEventListener("online", refresh);
  addEventListener("pageshow", (e) => { if (e.persisted) refresh(); });
}
