// 학생 화면(/join.html). 학생은 계정이 없고, 교사 명단의 학년·반·이름과 맞으면 서버가 세션을 준다.
//  ① 입장: 참여 코드(QR·링크로 왔으면 건너뜀) → ② 같은 기기의 이전 학생이면 "○○ 학생이 맞나요?" → ③ 이름(자동: 담임 반 고정 / 수동: 학년·반 선택)
//  ④ 수업 중(?as=student&c=<수업 흐름 id>): 앱만 화면 전체에. 교사가 바꾸면 새 앱이 처음부터. 수업이 아니면 대기·안내 3종.
//  링크 토큰·참여 코드는 주소의 # 뒤로만 받아(서버 기록에 남지 않게) 읽은 뒤 지운다. 학생 이름은 textContent 로만 넣는다.
import { studentCall, loadStudent, saveStudent, clearStudent, studentLogout, getClient, startIdleLogout } from "/shared/index.js";
import { normJoinCode, isUuid } from "/shared/util.js";
import { PATHS } from "/shared/config.js";
import { h } from "/shared/ui.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const q = new URLSearchParams(location.search);

const MSG = {
  code: "참여 코드나 링크가 올바르지 않아요. 선생님께 다시 물어봐 주세요.",
  chars: "참여 코드에 쓰지 않는 글자가 있어요(I, O, 0, 1). 다시 확인해 주세요.",
  len: "참여 코드는 6글자예요. 다시 확인해 주세요.",
  name: "이름을 입력해 주세요.",
  idle: "오래 사용하지 않아 나가졌어요. 다시 들어와 주세요.",
  expired: "입장 시간이 끝났어요. 다시 들어와 주세요.",
  net: "인터넷 연결을 확인해 주세요.",
};
const WAIT = {
  off: ["🌙", ["지금은 수업 시간이", "아니에요"], "선생님이 수업을 시작하면 화면이 바뀌어요."],
  prep: ["⏳", ["선생님이 활동을", "준비하고 있어요"], "잠시만 기다려 주세요."],
  no: ["🔒", ["지금은 참여할 수", "없어요"], "선생님께 확인해 주세요."],
};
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

/* ───────── ①②③ 입장 ───────── */
function entry() {
  let ref = null, info = null;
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

  async function start() {
    if (!ref) {
      go("code");
      const why = q.get("reason");
      if (MSG[why]) err("code", MSG[why]);
      return;
    }
    const s = loadStudent();
    const r = await studentCall("student-join", { action: "info", ...ref, session_token: s?.token });
    if (!r.data.ok) { forget(); go("code"); err("code", r.data.message || MSG.code); return; }
    info = r.data;
    if (info.current) {
      $("[data-prev-class]").textContent = `${info.current.grade}학년 ${info.current.class_no}반`;
      $("[data-prev-name]").textContent = info.current.name;
      go("confirm"); return;
    }
    showName();
  }
  function showName() {
    const auto = info.class_mode === "auto" && info.fixed;
    $("[data-auto]").hidden = !auto; $("[data-manual]").hidden = !!auto;
    if (auto) { $("[data-auto-grade]").textContent = `${info.fixed.grade}학년`; $("[data-auto-class]").textContent = `${info.fixed.class_no}반`; }
    lines($("[data-name-title]"), auto ? ["이름을", "입력하세요"] : ["학년·반·이름을", "입력하세요"]);
    go("name");
    $("#s-name").focus();
  }
  async function enter(extra, view) {
    const btns = $$(`[data-view="${view}"] button`); btns.forEach((b) => { b.disabled = true; });
    const s = loadStudent();
    const r = await studentCall("student-join", { action: "enter", ...ref, session_token: s?.token, ...extra });
    btns.forEach((b) => { b.disabled = false; });
    if (!r.data.ok) {
      if (view === "confirm") { showName(); err("name", r.data.message || MSG.code); } else err(view, r.data.message || MSG.code);
      return;
    }
    saveStudent({ token: r.data.session_token, name: r.data.student.name, grade: r.data.student.grade, class_no: r.data.student.class_no });
    forget();
    location.replace(r.data.redirect || PATHS.landing);
  }

  $("#code-form").addEventListener("ss:code", (e) => {
    const raw = e.detail.value;
    if (raw.length !== 6) { err("code", MSG.len); return; }
    const code = normJoinCode(raw);
    if (!code) { err("code", MSG.chars); return; }
    ref = { join_code: code };
    try { sessionStorage.setItem("hub:joinRef", JSON.stringify(ref)); } catch { /* 무시 */ }
    start();
  });
  $("[data-yes]").addEventListener("click", () => enter({ resume: true }, "confirm"));
  $("[data-no]").addEventListener("click", async () => {
    const s = loadStudent(); clearStudent();
    if (s?.token) await studentCall("student-session", { action: "logout", session_token: s.token });
    info.current = null; showName();
  });
  $("#name-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("#s-name").value.trim();
    if (!name) { err("name", MSG.name); $("#s-name").focus(); return; }
    const extra = { name };
    if ($("[data-auto]").hidden) Object.assign(extra, { grade: Number($("#s-grade").value), class_no: Number($("#s-class").value) });
    enter(extra, "name");
  });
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
      if (!st.step) return wait("prep");
      // 새 틀을 만들어 앱이 처음부터 시작되게 한다
      stage.replaceChildren(h("iframe", { src: frameUrl(st.step.url, st.step.content_id), title: st.step.title, allow: "fullscreen; clipboard-write; camera; microphone; web-share", referrerpolicy: "no-referrer" }));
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
