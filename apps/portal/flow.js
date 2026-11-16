// 수업 흐름: 교사가 활동(앱 + 콘텐츠)을 순서대로 묶어 저장하고, 수업 중에 하나씩 전환한다.
// 포털이 바깥 틀이 되고 앱은 그 안의 iframe 으로 갈아 끼운다(같은 사이트 안 경로의 앱만).
//   교사: 전환은 DB 함수(lesson_flow_switch)로 하고, 실시간 채널로 "바뀌었다"는 신호만 보낸다.
//   학생: 신호를 받으면 서버 함수(student-session 의 flow_state)에서 실제 상태를 다시 읽는다.
//         신호를 놓쳐도 30초마다, 그리고 화면으로 돌아올 때 다시 확인한다.
// 모든 사용자 입력·DB 값은 textContent로만 넣는다(innerHTML 사용 안 함).
import { initHub, initStudent, studentCall, studentLogout, getClient } from "/shared/index.js";
import { h } from "/shared/ui.js";
import { isUuid, isSafeRelativePath } from "/shared/util.js";
import { iconEl, appLaunchUrl, openAppWindow } from "/portal-lib.js";

const SLUG = "flow", PAGE = "/flow.html", MAX_STEPS = 20;
const q = new URLSearchParams(location.search);
const root = document.getElementById("root");
const channelName = (key) => `flow-${key}`;
/** 앱 주소에 쿼리를 덧붙인다(틀 안에서 열렸다는 표시 embed=1 포함) */
function frameUrl(base, params) {
  const u = new URL(base, location.origin);
  for (const [k, v] of Object.entries({ ...params, embed: "1" })) u.searchParams.set(k, v);
  return u.pathname + u.search + u.hash;
}
/** 앱을 처음부터 시작시키기 위해 iframe 을 통째로 새로 만든다 */
function mountFrame(stage, src, title) {
  stage.replaceChildren(h("iframe", { src, title, allow: "fullscreen; clipboard-write", referrerpolicy: "no-referrer" }));
}
const wait = (stage, text) => stage.replaceChildren(h("div", { class: "wait", text }));

/* ───────── 학생: 아이콘 줄 없이 앱만 ───────── */
async function studentView(flowId) {
  document.body.className = "run";
  const stage = h("div", { class: "stage" });
  root.replaceWith(stage);
  wait(stage, "불러오는 중…");
  const me = await initStudent({ appSlug: SLUG, contentId: flowId });

  let shownNo = null, subscribed = false, busy = false, again = false;
  async function refresh() {
    if (busy) { again = true; return; }
    busy = true;
    try {
      const r = await studentCall("student-session", { action: "flow_state", session_token: me.token, flow_id: flowId });
      if (r.status === 401) return studentLogout({ reason: "expired" });
      if (r.status === 0) return;                                   // 잠깐 끊김: 지금 화면을 그대로 둔다
      if (!r.data.ok) { shownNo = null; return wait(stage, r.data.message || "지금은 참여할 수 없어요. 선생님께 확인해 주세요."); }
      const st = r.data;
      document.title = st.title || "수업";
      if (!subscribed && st.channel_key) { subscribed = true; listen(st.channel_key); }
      if (st.switch_no === shownNo) return;
      shownNo = st.switch_no;
      if (!st.live) return wait(stage, "지금은 수업 시간이 아니에요. 선생님이 수업을 시작하면 화면이 바뀌어요.");
      if (!st.step) return wait(stage, "선생님이 활동을 준비하고 있어요. 잠시만 기다려 주세요.");
      mountFrame(stage, frameUrl(st.step.url, { as: "student", c: st.step.content_id }), st.step.title);
    } finally {
      busy = false;
      if (again) { again = false; refresh(); }
    }
  }
  async function listen(key) {
    try {
      const sb = await getClient();
      sb.channel(channelName(key)).on("broadcast", { event: "switch" }, () => refresh()).subscribe((status) => {
        if (status === "SUBSCRIBED") refresh();                     // 연결되는 사이에 바뀐 것을 놓치지 않게
      });
    } catch { subscribed = false; /* 실시간 연결이 안 되면 주기 확인만으로 동작한다 */ }
  }
  await refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 30_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  addEventListener("online", refresh);
  addEventListener("pageshow", (e) => { if (e.persisted) refresh(); });
}

/* ───────── 교사 공통: 자료 읽기 ───────── */
async function loadCatalog(hub) {
  const [apps, acts] = await Promise.all([
    hub.sb.from("apps").select("slug,name,url,icon,color"),
    hub.sb.from("activity_index").select("app_slug,content_id,title,url,last_used_at").order("last_used_at", { ascending: false }).limit(500),
  ]);
  if (apps.error || acts.error) throw apps.error || acts.error;
  // 틀 안에 넣을 수 있는 것은 같은 사이트 안 경로의 앱뿐(수업 흐름 자신은 제외)
  const bySlug = new Map(apps.data.filter((a) => a.slug !== SLUG && isSafeRelativePath(a.url)).map((a) => [a.slug, a]));
  const actByKey = new Map(acts.data.map((a) => [`${a.app_slug}:${a.content_id}`, a]));
  return { bySlug, acts: acts.data.filter((a) => bySlug.has(a.app_slug)), actByKey };
}
const fallbackApp = (slug) => ({ slug, name: slug, url: "/", icon: null, color: null });
const fail = (text) => root.replaceChildren(h("main", { class: "wrap" }, h("p", { class: "msg", style: "color:#b00020", text }), h("a", { class: "b", href: PAGE, text: "수업 흐름 목록으로" })));

/* ───────── 교사: 목록 ───────── */
async function listView(hub) {
  const { data: flows, error } = await hub.sb.from("lesson_flows").select("id,title,updated_at,is_live,lesson_flow_steps(count)").order("updated_at", { ascending: false });
  if (error) return fail("목록을 불러오지 못했습니다. 새로고침해 주세요.");
  const ul = h("ul", { class: "list" });
  const draw = () => ul.replaceChildren(...(flows.length ? flows.map((f) => {
    const n = f.lesson_flow_steps?.[0]?.count ?? 0;
    return h("li", {},
      h("span", { class: "t" }, h("b", { text: f.title }), h("small", { text: `활동 ${n}개${f.is_live ? " · 진행 중" : ""}` })),
      f.is_live && h("button", { class: "b", type: "button", text: "수업 종료", onclick: async () => {
        const r = await hub.sb.rpc("lesson_flow_set_live", { p_flow_id: f.id, p_live: false });
        if (r.error) return alert("수업을 끝내지 못했습니다. 다시 시도해 주세요.");
        f.is_live = false; draw();
      } }),
      h("a", { class: "b primary", href: `${PAGE}?c=${f.id}`, text: f.is_live ? "수업 화면" : "수업 시작" }),
      h("a", { class: "b", href: `${PAGE}?edit=${f.id}`, text: "고치기" }),
      h("button", { class: "b danger", type: "button", text: "삭제", onclick: async () => {
        if (!confirm(`'${f.title}' 수업 흐름을 삭제할까요? 활동 자체는 지워지지 않습니다.`)) return;
        const d = await hub.sb.from("lesson_flows").delete().eq("id", f.id);
        if (d.error) return alert("삭제하지 못했습니다. 다시 시도해 주세요.");
        await hub.sb.from("share_links").delete().eq("app_slug", SLUG).eq("content_id", f.id);
        await hub.sb.from("activity_index").delete().eq("app_slug", SLUG).eq("content_id", f.id);
        flows.splice(flows.indexOf(f), 1); draw();
      } }));
  }) : [h("li", {}, h("span", { class: "t muted", text: "아직 만든 수업 흐름이 없어요. 수업에 쓸 활동을 순서대로 이어 붙여 보세요." }))]));
  draw();
  root.replaceChildren(h("main", { class: "wrap" },
    h("div", { class: "row" }, h("h1", { text: "수업 흐름" }), h("span", { class: "grow" }), h("a", { class: "b primary", href: `${PAGE}?edit=new`, text: "새 수업 흐름" })),
    h("p", { class: "muted", text: "수업에 쓸 활동을 순서대로 이어 두면, 학생은 QR 한 번으로 들어와 선생님이 전환하는 대로 따라옵니다." }),
    ul));
}

/* ───────── 교사: 만들기·고치기 ───────── */
async function editView(hub, id) {
  let cat, title = "", steps = [];
  try {
    cat = await loadCatalog(hub);
    if (id) {
      const [f, s] = await Promise.all([
        hub.sb.from("lesson_flows").select("id,title").eq("id", id).maybeSingle(),
        hub.sb.from("lesson_flow_steps").select("app_slug,content_id,title").eq("flow_id", id).order("position"),
      ]);
      if (f.error || s.error || !f.data) return fail("수업 흐름을 찾지 못했습니다.");
      title = f.data.title; steps = s.data;
    }
  } catch { return fail("자료를 불러오지 못했습니다. 새로고침해 주세요."); }

  const msg = h("p", { class: "msg", role: "status" });
  const say = (t, ok) => { msg.textContent = t || ""; msg.style.color = ok ? "#0a7d3b" : "#b00020"; };
  const titleEl = h("input", { class: "field", maxlength: 80, value: title, placeholder: "예: 3단원 날씨 1차시", "aria-label": "수업 흐름 제목" });
  const stepsEl = h("ul", { class: "list" }), pickEl = h("ul", { class: "list pick" });
  const appSel = h("select", { class: "field", style: "width:auto", "aria-label": "앱 고르기", onchange: drawPick },
    h("option", { value: "all", text: "모든 앱" }),
    [...new Set(cat.acts.map((a) => a.app_slug))].map((s) => h("option", { value: s, text: cat.bySlug.get(s).name })));

  function drawSteps() {
    stepsEl.replaceChildren(...(steps.length ? steps.map((s, i) => {
      const app = cat.bySlug.get(s.app_slug) || fallbackApp(s.app_slug);
      const move = (d) => () => { const j = i + d; [steps[i], steps[j]] = [steps[j], steps[i]]; drawSteps(); };
      return h("li", {},
        h("span", { class: "no", text: String(i + 1) }), iconEl(app, "mini"),
        h("span", { class: "t" }, h("b", { text: s.title }), h("small", { text: app.name })),
        h("button", { class: "b", type: "button", text: "↑", "aria-label": "위로", disabled: i === 0, onclick: move(-1) }),
        h("button", { class: "b", type: "button", text: "↓", "aria-label": "아래로", disabled: i === steps.length - 1, onclick: move(1) }),
        h("button", { class: "b danger", type: "button", text: "빼기", onclick: () => { steps.splice(i, 1); drawSteps(); drawPick(); } }));
    }) : [h("li", {}, h("span", { class: "t muted", text: "아래 '내가 만든 활동'에서 수업에 쓸 활동을 순서대로 넣어 주세요." }))]));
  }
  function drawPick() {
    const used = new Set(steps.map((s) => `${s.app_slug}:${s.content_id}`));
    const list = cat.acts.filter((a) => (appSel.value === "all" || a.app_slug === appSel.value) && !used.has(`${a.app_slug}:${a.content_id}`));
    pickEl.replaceChildren(...(list.length ? list.map((a) => {
      const app = cat.bySlug.get(a.app_slug);
      return h("li", {}, iconEl(app, "mini"),
        h("span", { class: "t" }, h("b", { text: a.title }), h("small", { text: app.name })),
        h("button", { class: "b", type: "button", text: "넣기", onclick: () => {
          if (steps.length >= MAX_STEPS) return say(`활동은 ${MAX_STEPS}개까지 넣을 수 있어요.`);
          steps.push({ app_slug: a.app_slug, content_id: a.content_id, title: a.title }); say(""); drawSteps(); drawPick();
        } }));
    }) : [h("li", {}, h("span", { class: "t muted", text: cat.acts.length ? "넣을 수 있는 활동이 더 없어요." : "아직 만든 활동이 없어요. 먼저 앱에서 활동(설문·보드 등)을 만들어 주세요." }))]));
  }

  const saveBtn = h("button", { class: "b primary", type: "button", text: "저장", onclick: save });
  async function save() {
    const t = titleEl.value.trim();
    if (!t) { say("제목을 입력해 주세요."); titleEl.focus(); return; }
    if (!steps.length) return say("활동을 하나 이상 넣어 주세요.");
    saveBtn.disabled = true; say("저장하는 중…", true);
    try {
      let flowId = id;
      if (flowId) {
        const u = await hub.sb.from("lesson_flows").update({ title: t }).eq("id", flowId);
        if (u.error) throw u.error;
        const d = await hub.sb.from("lesson_flow_steps").delete().eq("flow_id", flowId);
        if (d.error) throw d.error;
      } else {
        const c = await hub.sb.from("lesson_flows").insert({ teacher_id: hub.user.id, title: t }).select("id").single();
        if (c.error) throw c.error;
        flowId = id = c.data.id;
      }
      const ins = await hub.sb.from("lesson_flow_steps").insert(steps.map((s, i) => (
        { flow_id: flowId, teacher_id: hub.user.id, position: i, app_slug: s.app_slug, content_id: s.content_id, title: s.title })));
      if (ins.error) throw ins.error;
      await hub.recordActivity({ appSlug: SLUG, contentId: flowId, title: t, url: `${PAGE}?c=${flowId}` });
      location.href = `${PAGE}?c=${flowId}`;
    } catch (e) {
      console.error("flow save:", e?.message || e);
      say("저장하지 못했습니다. 잠시 후 다시 시도해 주세요."); saveBtn.disabled = false;
    }
  }

  drawSteps(); drawPick();
  root.replaceChildren(h("main", { class: "wrap" },
    h("h1", { text: id ? "수업 흐름 고치기" : "새 수업 흐름" }),
    h("section", { class: "panel" }, h("div", { class: "panel-head" }, h("h2", { text: "제목" })), titleEl),
    h("section", { class: "panel" }, h("div", { class: "panel-head" }, h("h2", { text: "수업 순서" })), stepsEl),
    h("section", { class: "panel" },
      h("div", { class: "panel-head" }, h("h2", { text: "내가 만든 활동" }), h("span", { class: "grow" }), appSel), pickEl),
    msg,
    h("div", { class: "row" }, saveBtn, h("a", { class: "b", href: id ? `${PAGE}?c=${id}` : PAGE, text: "취소" }))));
}

/* ───────── 교사: 수업 진행 ───────── */
async function runView(hub, id) {
  let cat, flow, steps;
  try {
    cat = await loadCatalog(hub);
    const [f, s] = await Promise.all([
      hub.sb.from("lesson_flows").select("id,title,current_step,switch_no,channel_key,is_live").eq("id", id).maybeSingle(),
      hub.sb.from("lesson_flow_steps").select("position,app_slug,content_id,title").eq("flow_id", id).order("position"),
    ]);
    if (f.error || s.error || !f.data) return fail("수업 흐름을 찾지 못했습니다.");
    flow = f.data; steps = s.data;
  } catch { return fail("자료를 불러오지 못했습니다. 새로고침해 주세요."); }
  if (!steps.length) { location.replace(`${PAGE}?edit=${id}`); return; }

  document.body.className = "run";
  document.title = `${flow.title} · 수업 흐름`;
  const invite = () => hub.openInvite({ appSlug: SLUG, contentId: id, title: `${flow.title} · QR 하나로 수업 흐름의 모든 활동에 입장합니다` });
  hub.topbar.addAction("고치기", () => { location.href = `${PAGE}?edit=${id}`; });
  hub.topbar.addAction("홈", () => { location.href = "/"; });
  hub.recordActivity({ appSlug: SLUG, contentId: id, title: flow.title, url: `${PAGE}?c=${id}` });

  const strip = h("nav", { class: "strip", "aria-label": "수업 순서" });
  const stage = h("div", { class: "stage" });
  const state = h("span", { class: "state muted", role: "status" });
  root.replaceWith(strip, stage);

  // 전환 신호를 보낼 실시간 채널(신호는 "바뀌었다"는 알림일 뿐, 실제 상태는 DB에 있다)
  const channel = hub.sb.channel(channelName(flow.channel_key));
  channel.subscribe();
  const notify = (no) => channel.send({ type: "broadcast", event: "switch", payload: { no } }).catch(() => {});

  let current = steps.find((s) => s.position === flow.current_step) || steps[0];
  // 홈에서 아이콘을 눌러 들어온 경우(step=위치): 그 활동으로 바로 전환한다
  const wanted = steps.find((s) => String(s.position) === q.get("step"));
  if (wanted) { current = wanted; history.replaceState(null, "", `${PAGE}?c=${id}`); }
  async function endLesson() {
    if (!confirm("수업을 끝낼까요? 학생 화면에 '수업 시간이 아니에요'가 표시되고, 다시 시작하면 같은 QR로 들어옵니다.")) return;
    const r = await hub.sb.rpc("lesson_flow_set_live", { p_flow_id: id, p_live: false });
    if (r.error) { state.textContent = "수업을 끝내지 못했어요. 다시 눌러 주세요."; return; }
    notify(r.data);
    location.href = "/";
  }
  // 교사 앱은 별도 창에서 연다(쌤허브 창은 수업 조정만). 이 화면에는 지금 활동과 "앱 창 열기" 버튼을 보여 준다
  const launchUrl = (step) => appLaunchUrl(cat.bySlug.get(step.app_slug), cat.actByKey.get(`${step.app_slug}:${step.content_id}`));
  function show(step) {
    current = step;
    const app = cat.bySlug.get(step.app_slug) || fallbackApp(step.app_slug);
    const openBtn = h("button", { class: "b primary big", type: "button", text: "앱 창 열기", onclick: () => {
      if (!openAppWindow(launchUrl(step))) alert("브라우저가 새 창을 막았습니다. 주소창 오른쪽의 팝업 차단 표시를 눌러 허용해 주세요.");
    } });
    stage.replaceChildren(h("div", { class: "panel-now" },
      iconEl(app, "big"),
      h("div", { class: "muted", text: `지금 활동 ${steps.indexOf(step) + 1} / ${steps.length}` }),
      h("h2", { text: step.title }),
      h("p", { class: "muted", text: "앱은 별도 창에서 열립니다. 다른 모니터에 두고 앱 자체 메뉴로 진행하세요. 위 아이콘을 누르면 학생 화면이 바뀌고 앱 창도 그 활동으로 바뀝니다." }),
      h("div", { class: "row" }, openBtn, h("button", { class: "b", type: "button", text: "QR로 학생 초대", onclick: invite }))));
    drawStrip();
  }
  function drawStrip(busy = false) {
    strip.replaceChildren(...steps.flatMap((s, i) => {
      const app = cat.bySlug.get(s.app_slug) || fallbackApp(s.app_slug);
      const btn = h("button", { class: "step", type: "button", disabled: busy, "aria-current": s === current ? "true" : null,
        title: `${i + 1}. ${s.title} (${app.name})${s === current ? " · 다시 누르면 학생 화면이 처음부터 시작돼요" : ""}`, onclick: () => go(s) },
        iconEl(app, "mini"), h("span", { class: "n", text: s.title }));
      return i ? [h("span", { class: "arrow", "aria-hidden": "true", text: "›" }), btn] : [btn];
    }), state,
    // 학생은 이 QR 하나로 들어와 수업 흐름의 모든 활동을 이어 쓴다(앱마다 QR을 만들 필요 없음)
    h("button", { class: "b primary invite", type: "button", text: "QR로 학생 초대", onclick: invite }),
    h("button", { class: "b invite end", type: "button", text: "수업 종료", onclick: endLesson }));
  }
  async function go(step, { open = true } = {}) {
    // 창 열기는 사용자가 누른 직후에만 허용되므로 서버 응답을 기다리기 전에 먼저 연다
    if (open) openAppWindow(launchUrl(step));
    drawStrip(true); state.textContent = "전환하는 중…";
    const r = await hub.sb.rpc("lesson_flow_switch", { p_flow_id: id, p_position: step.position });
    if (r.error) { state.textContent = "전환하지 못했어요. 다시 눌러 주세요."; return drawStrip(); }
    notify(r.data);
    state.textContent = `학생 화면: ${steps.indexOf(step) + 1}번째 활동`;
    show(step);
  }
  // 수업 화면을 열면 진행 중으로 켜고 학생을 지금 활동으로 맞춘다(끝났던 수업을 다시 시작하는 경우 포함)
  // (홈에서 아이콘을 눌러 온 경우 앱 창은 홈이 이미 열었다. 페이지를 막 연 시점에는 새 창을 열 수 없다)
  if (!flow.is_live || wanted) await go(current, { open: false });
  else { state.textContent = `학생 화면: ${steps.indexOf(current) + 1}번째 활동`; show(current); }
}

/* ───────── 시작 ───────── */
const cid = q.get("c"), edit = q.get("edit");
if (q.get("as") === "student") {
  if (isUuid(cid)) await studentView(cid);
  else location.replace("/join.html");
} else {
  const hub = await initHub({ appName: "수업 흐름", topbar: "#bar" });
  if (isUuid(cid)) await runView(hub, cid);
  else if (edit === "new") await editView(hub, null);
  else if (isUuid(edit)) await editView(hub, edit);
  else await listView(hub);
}
