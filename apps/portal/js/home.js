// 교사 홈: 앱 PICK([★ 자주 쓰는 앱 | 앱 바구니]), 내 수업 흐름(시작·전환·종료·되돌리기, QR, 고치기, 삭제, 앱 빼기), 최근 사용한 앱, 앱 목록, 내가 만든 활동.
//  - 한 번에 하나의 수업 흐름만 진행한다(DB 가 보장). 앱 카드를 누르면 수업 시작, "수업 종료"는 "전체 앱을 종료합니다" 확인 → 종료 + 열린 앱 창 닫기.
//  - 앱은 별도 창(같은 이름의 창 하나)에서 열고, 학생 화면 전환은 서버(lesson_flow_switch) + 실시간 신호로 알린다.
//  - 교사가 입력한 글(수업 흐름·활동 제목)은 textContent 로만 넣는다.
import { initHub, openInvite } from "/shared/index.js";
import { openModal, ask } from "/shared/dialog.js";
import { local } from "/shared/local.js";
import { CATEGORIES, APP_ENTRY_ID } from "/shared/config.js";
import { h } from "/shared/ui.js";
import { isSafeRelativePath } from "/shared/util.js";
import { appLaunchUrl, openAppWindow, appCardEl, thumbEl, shotUrl, iconColor, iconText, CAT_KEY, recordLaunch, timeAgo, fillTopbar } from "/js/lib.js";

const $ = (s, r = document) => r.querySelector(s);
const hub = await initHub({});            // 상단 바는 화면에 있는 디자인 상단 바를 쓴다

/* ───────── 상단 바 · 인사 ───────── */
$("[data-hello]").textContent = `${fillTopbar(hub)} 선생님`;

/* ───────── 화면 색상 창(고르면 바로 적용 → 계정에 저장은 공통 모듈이 맡는다) ───────── */
const palRadios = [...document.querySelectorAll('input[name="pal"]')];
const syncPal = () => palRadios.forEach((r) => { r.checked = r.value === SSTheme.get(); });
palRadios.forEach((r) => r.addEventListener("change", () => { if (r.checked) SSTheme.set(r.value); }));
document.addEventListener("ss:modal-open", (e) => { if (e.detail?.id === "palette") syncPal(); });
document.addEventListener("ss:palette", syncPal);
syncPal();

/* ───────── 데이터 ───────── */
const [appsR, actsR, flowsR, usesR, favR, popR] = await Promise.all([
  hub.sb.from("apps").select("slug,name,url,icon,color,shot,description,category,sort_order,is_active,show_activities,created_at").order("sort_order").order("name"),
  hub.sb.from("activity_index").select("app_slug,content_id,title,url,last_used_at").order("last_used_at", { ascending: false }).limit(300),
  hub.sb.from("lesson_flows").select("id,title,updated_at,is_live,current_step,channel_key,lesson_flow_steps(position,app_slug,content_id,title)")
    .order("updated_at", { ascending: false }).limit(50),
  hub.sb.rpc("my_app_uses_this_week"),
  // 즐겨 찾기(교사 계정 profiles.fav_apps 에 저장). 읽지 못하면 이 기기에 저장한다
  hub.sb.from("profiles").select("fav_apps").eq("id", hub.user.id).maybeSingle(),
  // 인기 앱: 쌤허브 교사 전체의 앱별 교사 수(지금 사용 중 · 최근 7일). 읽지 못하면 인기 앱 칸만 숨긴다
  hub.sb.rpc("popular_apps"),
]);
if (appsR.error || actsR.error || flowsR.error) {
  loadFailed();
} else {
  start(appsR.data, actsR.data, flowsR.data, usesR.error ? [] : usesR.data, favR, popR.error ? [] : popR.data);
}

function loadFailed() {
  const retry = () => h("div", { class: "ss-home__retry" },
    h("div", { class: "ss-alert ss-alert--error", role: "alert", text: "목록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요." }),
    h("button", { class: "ss-btn ss-btn--main ss-btn--sm", type: "button", text: "다시 시도", onclick: () => location.reload() }));
  $("#flows").replaceChildren(retry()); $("#flows").removeAttribute("aria-busy"); $("#flows").classList.remove("ss-flowframe");
  $("[data-applist]").replaceChildren(retry());
  $("#acts").replaceChildren(h("li", { class: "ss-row" }, h("span", { class: "ss-home__note", text: "불러오지 못했어요." })));
}

function start(apps, acts, flows, uses, favR, pop) {
  const bySlug = new Map(apps.map((a) => [a.slug, a]));
  const actByKey = new Map(acts.map((a) => [`${a.app_slug}:${a.content_id}`, a]));
  // 앱 목록·최근 앱에는 "보임" 앱만(수업 흐름 자신은 홈 위쪽 칸이 입구라 빼고, 주소가 이상한 앱도 뺀다)
  const visible = apps.filter((a) => a.is_active && a.slug !== "flow" && (isSafeRelativePath(a.url) || /^https:\/\//.test(a.url)));
  const useMap = new Map((uses || []).map((u) => [u.app_slug, Number(u.uses) || 0]));
  flows.forEach((f) => f.lesson_flow_steps.sort((a, b) => a.position - b.position));

  /* ───── 실시간 신호: 수업 흐름마다 채널 하나. 학생 화면은 신호를 받으면 서버에서 상태를 다시 읽는다 ───── */
  const chans = new Map();
  function channelFor(f) {
    if (!chans.has(f.id)) {
      const ch = hub.sb.channel(`flow-${f.channel_key}`);
      const ready = new Promise((ok) => { ch.subscribe((s) => { if (s === "SUBSCRIBED") ok(); }); setTimeout(ok, 3000); });
      chans.set(f.id, { ch, ready });
    }
    return chans.get(f.id);
  }
  async function notify(f) {
    const { ch, ready } = channelFor(f);
    await ready;
    ch.send({ type: "broadcast", event: "switch", payload: {} }).catch(() => {});
  }
  const liveFlow = () => flows.find((f) => f.is_live) || null;
  if (liveFlow()) channelFor(liveFlow());

  /* ───── ① 내 수업 흐름 ───── */
  const box = $("#flows");
  box.removeAttribute("aria-busy");
  const appOf = (st) => bySlug.get(st.app_slug) || { slug: st.app_slug, name: st.app_slug };

  function flowRow(f) {
    const steps = f.lesson_flow_steps;
    const cards = steps.map((st, i) => {
      const app = appOf(st);
      const card = appCardEl(app, { tag: "button", mod: "flow", step: i + 1, "data-app": app.name, "data-pos": st.position,
        "aria-label": `${i + 1}. ${app.name}` });
      if (f.is_live && st.position === f.current_step) card.classList.add("is-now");
      // 수업 중이 아니면 카드 오른쪽 위 ×로 이 앱을 수업 흐름에서 뺀다(5초 되돌리기)
      if (f.is_live) return card;
      return h("span", { class: "ss-appcard-wrap" }, card,
        h("button", { class: "ss-appcard__del", type: "button", "data-del-step": st.position, "aria-label": `${i + 1}. ${app.name} 빼기`, text: "×" }));
    });
    if (steps.length < 20) cards.push(h("a", { class: "ss-appcard ss-appcard--flow ss-appcard--add", href: `/flow-edit.html?id=${f.id}` },
      h("span", { class: "ss-appcard__shot", "aria-hidden": "true", text: "+" }), h("span", { class: "ss-appcard__name", text: "앱 넣기" })));
    return h("article", { class: "ss-flow" + (f.is_live ? " ss-flow--live" : ""), "data-flow": f.id, "data-title": f.title, id: `flow-${f.id}`,
      role: "tabpanel", "aria-labelledby": `flowtab-${f.id}`, hidden: f.id !== selId },
      h("div", { class: "ss-flow__name" },
        h("b", {}, f.title, " ", f.is_live && h("span", { class: "ss-badge ss-badge--live", text: "진행 중" })),
        h("small", { text: `앱 ${steps.length}개 · ${timeAgo(f.updated_at)}` })),
      h("div", { class: "ss-flow__cards", "data-ss-slide": "", role: "group", "aria-label": "앱 순서 · 누르면 그 앱으로 수업 시작" }, cards),
      h("div", { class: "ss-flow__actions" },
        h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-qr": "", text: "QR" }),
        f.is_live
          ? h("button", { class: "ss-btn ss-btn--sm ss-btn--danger", type: "button", "data-end": "", text: "수업 종료" })
          : [h("a", { class: "ss-btn ss-btn--sm", href: `/flow-edit.html?id=${f.id}`, text: "고치기" }), " ",
             h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-del": "", text: "삭제" })]));
  }
  /* 탭: 처음에는 진행 중인 수업 흐름(없으면 첫 번째). 앱 목록에서 수업 흐름을 고르면 SSHome.selectFlow 로 그 탭을 연다 */
  const tabs = $("[data-flowtabs]");
  let selId = null;
  function renderTabs() {
    tabs.hidden = !flows.length;
    tabs.replaceChildren(...flows.map((f) => {
      const on = f.id === selId;
      return h("button", { type: "button", role: "tab", id: `flowtab-${f.id}`, "aria-controls": `flow-${f.id}`, "aria-selected": String(on), tabindex: on ? 0 : -1,
        class: f.is_live ? "is-live" : null, "data-flowtab": f.id },
        h("span", { class: "ss-flowtabs__live", "aria-hidden": "true" }), h("span", { class: "ss-flowtabs__name", text: f.title }),
        h("small", { text: String(f.lesson_flow_steps.length) }));
    }));
  }
  function selectFlow(id, focus = false) {
    if (!flows.some((f) => f.id === id)) return;
    selId = id;
    box.querySelectorAll(".ss-flow").forEach((el) => { el.hidden = el.dataset.flow !== id; });
    // 숨겨져 있던 카드 줄은 넓이가 0이라 넘침 표시를 다시 계산한다(data-ss-slide)
    box.querySelector(`.ss-flow[data-flow="${id}"] [data-ss-slide]`)?.dispatchEvent(new Event("scroll"));
    tabs.querySelectorAll("[data-flowtab]").forEach((b) => {
      const on = b.dataset.flowtab === id;
      b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1;
      if (on) { if (focus) b.focus(); b.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    });
  }
  tabs.addEventListener("click", (e) => { const b = e.target.closest("[data-flowtab]"); if (b) selectFlow(b.dataset.flowtab); });
  tabs.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const list = [...tabs.querySelectorAll("[data-flowtab]")], i = list.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    selectFlow(list[(i + (e.key === "ArrowRight" ? 1 : list.length - 1)) % list.length].dataset.flowtab, true);
  });
  // 앱 목록 등에서 수업 흐름을 고르면 "앱 바구니" 칸을 열고 그 탭으로
  window.SSHome = { selectFlow: (id, focus) => { showPick("flows"); selectFlow(id, focus); } };
  /* 수업 흐름이 없으면 탭·틀 대신 반투명 자리만(안내 문구·아래쪽 만들기 버튼 없음. 만들기는 제목 줄 하나) */
  const flowEmpty = $("[data-flow-empty]");
  function renderFlows() {
    if (!flows.some((f) => f.id === selId)) selId = (liveFlow() || flows[0])?.id ?? null;
    const none = !flows.length;
    flowEmpty.hidden = !none; box.hidden = none;
    box.replaceChildren(...flows.map(flowRow));
    box.querySelectorAll("[data-ss-slide]").forEach((row) => SSUI.slideInit?.(row));   // 카드 줄: 마우스를 따라 가로로 미끄러짐
    renderTabs();
    renderState();
    renderPick();
  }

  /* ───── 앱 PICK 제목 옆 상태: 쉬는 중 · 진행 중인 수업이 없어요 / 진행 중 · 수업 흐름 이름(누르면 그 탭) ───── */
  const flowState = $("[data-flow-state]");
  function renderState() {
    const f = liveFlow();
    flowState.replaceChildren(
      h("span", { class: f ? "ss-badge ss-badge--live" : "ss-badge", text: f ? "진행 중" : "쉬는 중" }),
      h("b", { text: f ? f.title : "진행 중인 수업이 없어요" }));
    if (f) { flowState.setAttribute("role", "button"); flowState.tabIndex = 0; flowState.setAttribute("aria-label", `진행 중 · ${f.title} · 누르면 이 앱 바구니 탭을 열어요`); }
    else { flowState.removeAttribute("role"); flowState.removeAttribute("tabindex"); flowState.removeAttribute("aria-label"); }
  }
  const openLive = () => { const f = liveFlow(); if (!f) return; showPick("flows"); selectFlow(f.id, true); $("#h-flows").scrollIntoView({ block: "start", behavior: "smooth" }); };
  flowState.addEventListener("click", openLive);
  flowState.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLive(); } });

  /* ───── 수업 시작·전환 ───── */
  const popupBlocked = () => SSUI.toast("브라우저가 앱 창을 막았어요. 주소창의 팝업 차단 표시를 눌러 이 사이트를 허용해 주세요.", { timeout: 9000 });
  async function go(f, st) {
    const app = bySlug.get(st.app_slug);
    if (!app) { SSUI.toast("이 활동의 앱을 지금 쓸 수 없어요. 관리자에게 문의해 주세요."); return; }
    // 창 열기는 누른 직후에만 허용되므로 서버 응답을 기다리기 전에 먼저 연다
    // 주소에 flow=<수업 흐름 id> 를 붙이면 앱 창 아래에 수업 흐름 위젯이 뜬다(/shared/dock.js)
    const url = new URL(appLaunchUrl(app, actByKey.get(`${st.app_slug}:${st.content_id}`)), location.origin);
    if (url.origin === location.origin) url.searchParams.set("flow", f.id);
    if (!openAppWindow(url.origin === location.origin ? url.pathname + url.search + url.hash : url.href)) popupBlocked();
    recordLaunch(hub, st.app_slug);
    const before = liveFlow();
    const r = await hub.sb.rpc("lesson_flow_switch", { p_flow_id: f.id, p_position: st.position });
    if (r.error) { SSUI.toast("학생 화면을 바꾸지 못했어요. 다시 눌러 주세요."); return; }
    if (before && before !== f) { before.is_live = false; notify(before); }   // 앞 수업의 학생 화면은 "수업 시간이 아니에요"
    f.is_live = true; f.current_step = st.position; selId = f.id;
    pickTab = null;                                              // 수업이 시작되면 앱 바구니가 앞에 와서 열린다
    notify(f);
    renderFlows();
  }
  let pending = null;
  const sw = $("#switch");
  box.addEventListener("click", (e) => {
    const del = e.target.closest("[data-del-step]");
    if (del) { const f = flows.find((x) => x.id === del.closest(".ss-flow").dataset.flow); if (f) removeStep(f, Number(del.dataset.delStep)); return; }
    const icon = e.target.closest(".ss-flow__cards .ss-appcard[data-pos]");
    if (!icon) return;
    const f = flows.find((x) => x.id === icon.closest(".ss-flow").dataset.flow);
    const st = f.lesson_flow_steps.find((s) => String(s.position) === icon.dataset.pos);
    const live = liveFlow();
    if (live && live !== f) {                                   // 다른 수업이 진행 중 → 확인
      pending = { f, st };
      $("[data-from]", sw).textContent = `'${live.title}'`;
      $("[data-to]", sw).textContent = `'${f.title}'`;
      SSUI.openModal(sw);
      return;
    }
    go(f, st);
  });
  $("#switch-go").addEventListener("click", () => {
    SSUI.closeModal(sw);
    if (pending) { const { f, st } = pending; pending = null; go(f, st); }
  });

  /* ───── 수업 흐름에서 앱 빼기: 확인 없이 바로, 5초 되돌리기(수업 중에는 빼지 않는다) ───── */
  async function removeStep(f, pos) {
    if (f.is_live) { SSUI.toast("수업 중에는 앱을 뺄 수 없어요. 수업을 종료한 뒤에 빼 주세요."); return; }
    const st = f.lesson_flow_steps.find((s) => s.position === pos);
    if (!st) return;
    const name = appOf(st).name;
    const d = await hub.sb.from("lesson_flow_steps").delete().eq("flow_id", f.id).eq("position", pos);
    if (d.error) { SSUI.toast("앱을 빼지 못했어요. 다시 시도해 주세요."); return; }
    f.lesson_flow_steps = f.lesson_flow_steps.filter((s) => s !== st);
    renderFlows();
    SSUI.toast(`'${name}' 앱을 앱 바구니에서 뺐어요`, { action: "되돌리기 (5초)", timeout: 5000, onAction: async () => {
      const r = await hub.sb.from("lesson_flow_steps").insert({ flow_id: f.id, teacher_id: hub.user.id, position: st.position,
        app_slug: st.app_slug, content_id: st.content_id, title: st.title });
      if (r.error) { SSUI.toast("되돌리지 못했어요. 고치기에서 다시 넣어 주세요."); return; }
      f.lesson_flow_steps.push(st); f.lesson_flow_steps.sort((a, b) => a.position - b.position);
      renderFlows();
    } });
  }

  /* ───── 앱 창(수업 흐름 위젯)에서 수업을 종료·전환하면 교사 홈도 따라 바뀐다(따로 종료하지 않아도 됨) ─────
     같은 브라우저 창끼리는 알림 통로("ss-flow", /shared/dock.js)로 바로, 그 밖에는 홈 탭을 다시 볼 때 서버에서 읽는다 */
  function applyFlowState(id, isLive, step) {
    const f = flows.find((x) => x.id === id);
    if (!f || (f.is_live === isLive && (step == null || f.current_step === step))) return;
    if (isLive) flows.forEach((x) => { if (x !== f) x.is_live = false; });
    f.is_live = isLive; if (step != null) f.current_step = step;
    if (!isLive) pickTab = null;
    renderFlows();
  }
  try {
    const bc = new BroadcastChannel("ss-flow");
    bc.onmessage = ({ data: m }) => {
      if (m?.type === "ended") applyFlowState(m.flowId, false);
      else if (m?.type === "switched") applyFlowState(m.flowId, true, m.position);
    };
  } catch { /* 지원하지 않는 브라우저: 아래 다시 읽기로 */ }
  async function refreshLive() {
    const r = await hub.sb.from("lesson_flows").select("id,is_live,current_step").in("id", flows.map((f) => f.id));
    if (r.error) return;
    let changed = false;
    for (const row of r.data) {
      const f = flows.find((x) => x.id === row.id);
      if (f && (f.is_live !== row.is_live || f.current_step !== row.current_step)) { f.is_live = row.is_live; f.current_step = row.current_step; changed = true; }
    }
    if (changed) { if (!liveFlow()) pickTab = null; renderFlows(); }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && flows.length) refreshLive(); });

  /* ───── 수업 종료: "전체 앱을 종료합니다" 확인 → 종료 + 그 수업의 앱 창 닫기(위젯의 수업 종료와 같다) ───── */
  let ending = false;
  async function end(f) {
    if (ending) return;
    const ok = await ask({ title: "전체 앱을 종료합니다", ok: "수업 종료", cancel: "계속 수업", danger: true,
      text: `'${f.title}' 수업을 종료하고 열려 있는 앱 창을 닫아요.\n학생 화면은 '지금은 수업 시간이 아니에요'로 바뀌어요.` });
    if (!ok) return;
    ending = true;
    const r = await hub.sb.rpc("lesson_flow_set_live", { p_flow_id: f.id, p_live: false });
    ending = false;
    if (r.error) { SSUI.toast("수업을 끝내지 못했어요. 다시 시도해 주세요."); return; }
    f.is_live = false; pickTab = null; notify(f); renderFlows();
    try { const bc = new BroadcastChannel("ss-flow"); bc.postMessage({ type: "ended", flowId: f.id }); bc.close(); } catch { /* 앱 창은 다시 볼 때 서버에서 읽는다 */ }
    SSUI.toast("수업을 종료했어요");
  }

  /* ───── QR · 수업 종료 · 삭제 (수업 흐름 틀 안의 버튼) ───── */
  const flowOfBtn = (b) => {
    const row = b.closest(".ss-flow");
    return row ? flows.find((x) => x.id === row.dataset.flow) : liveFlow();
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-qr], [data-end], [data-del]");
    if (!b || !box.contains(b)) return;
    const f = flowOfBtn(b);
    if (!f) return;
    if (b.hasAttribute("data-qr")) openInvite(hub, { appSlug: "flow", contentId: f.id, title: f.title });
    else if (b.hasAttribute("data-end")) end(f);
    else askDelete(f);
  });
  const del = $("#del-flow");
  let toDelete = null;
  function askDelete(f) {
    toDelete = f;
    $("[data-del-name]", del).textContent = `'${f.title}'`;
    $("[data-del-error]", del).hidden = true;
    SSUI.openModal(del);
  }
  $("#del-go").addEventListener("click", async () => {
    const f = toDelete; if (!f) return;
    const btn = $("#del-go"); btn.disabled = true;
    const d = await hub.sb.from("lesson_flows").delete().eq("id", f.id);
    btn.disabled = false;
    if (d.error) { const er = $("[data-del-error]", del); er.textContent = "삭제하지 못했어요. 다시 시도해 주세요."; er.hidden = false; return; }
    // 이 수업 흐름의 학생 입장 링크(QR)와 최근 활동 기록도 함께 지운다
    await hub.sb.from("share_links").delete().eq("app_slug", "flow").eq("content_id", f.id);
    await hub.sb.from("activity_index").delete().eq("app_slug", "flow").eq("content_id", f.id);
    flows.splice(flows.indexOf(f), 1); toDelete = null;
    SSUI.closeModal(del); renderFlows();
    SSUI.toast("앱 바구니를 삭제했어요");
  });

  /* ───── ② 최근 사용한 앱(활동 기록에서 앱별 최신 1건 → 최대 8개) ───── */
  const visibleSlugs = new Set(visible.map((a) => a.slug));
  const recent = [...new Set(acts.map((a) => a.app_slug))].filter((s) => visibleSlugs.has(s)).slice(0, 8);
  if (recent.length) {
    $(".ss-home__recent").hidden = false;
    $("#recent").replaceChildren(...recent.map((s) => {
      const app = bySlug.get(s);
      return appCardEl(app, { href: appLaunchUrl(app), target: "_blank", rel: "noopener",
        onclick: () => recordLaunch(hub, s) });
    }));
  }

  /* ───── ③ 앱 목록 (교사가 고른 방식으로 applist.js 가 그린다) ───── */
  const toPopMap = (rows) => Object.fromEntries((rows || []).map((r) => [r.app_slug, { now: Number(r.now_teachers) || 0, pop: Number(r.week_teachers) || 0 }]));
  const popMap = toPopMap(pop);
  SSAppList.onLaunch = (a) => recordLaunch(hub, a.slug);
  SSAppList.set(visible.map((a) => ({
    slug: a.slug, n: a.name, e: iconText(a), c: iconColor(a), k: CAT_KEY[a.category] || "app",
    d: a.description || "", uses: useMap.get(a.slug) || 0, url: appLaunchUrl(a), shot: shotUrl(a) || undefined,
    added: a.created_at || undefined,   // 등록 날짜: 30일 안이면 "새로 등록된 앱" + NEW
    now: popMap[a.slug]?.now || 0, pop: popMap[a.slug]?.pop || 0,   // 인기 앱(쌤허브 교사 전체)
  })));
  // 인기 앱의 "지금 사용 중"은 5분마다 다시 읽는다(이 탭이 보일 때만, 실패하면 그대로 둔다)
  setInterval(async () => {
    if (document.hidden) return;
    const { data, error } = await hub.sb.rpc("popular_apps");
    if (!error) SSAppList.setPopular(toPopMap(data));
  }, 5 * 60 * 1000);

  /* ───── ④ 내가 만든 활동: 분류 → 앱 두 단계, 기본은 가장 최근 활동이 있는 앱 ───── */
  // "앱 전체" 입장 기록(공통 번호)과 "활동 따로 보이기"가 꺼진 앱(예: 날씨 게임)의 기록은 활동 목록에서 뺀다
  const isMyAct = (a) => a.app_slug !== "flow" && a.content_id !== APP_ENTRY_ID && bySlug.has(a.app_slug) && bySlug.get(a.app_slug).show_activities !== false;
  const actApps = [...new Set(acts.filter(isMyAct).map((a) => a.app_slug))].map((s) => bySlug.get(s)).filter((a) => a && a.slug !== "flow");
  const catSel = $("#act-cat"), appSel = $("#act-app"), ul = $("#acts");
  const myActs = acts.filter(isMyAct);
  if (!myActs.length) {
    ul.replaceChildren(h("li", { class: "ss-empty" }, h("b", { text: "아직 만든 활동이 없어요" }),
      h("span", { text: "게시판·노트·메모처럼 여러 차시에 이어 쓰는 앱에서 만든 것이 여기에 모여요." })));
  } else {
    $("[data-act-filters]").hidden = false;
    const actCats = CATEGORIES.filter(([k]) => actApps.some((a) => a.category === k));
    catSel.replaceChildren(new Option("전체 분류", "all"), ...actCats.map(([k, l]) => new Option(l, k)));
    catSel.value = actApps[0]?.category || "all";
    const fillApps = (selected = "all") => {
      const list = actApps.filter((a) => catSel.value === "all" || a.category === catSel.value);
      appSel.replaceChildren(new Option("전체 앱", "all"), ...list.map((a) => new Option(a.name, a.slug)));
      appSel.value = list.some((a) => a.slug === selected) ? selected : "all";
    };
    const drawActs = () => {
      const list = myActs.filter((a) => {
        const app = bySlug.get(a.app_slug);
        return (catSel.value === "all" || app.category === catSel.value) && (appSel.value === "all" || a.app_slug === appSel.value);
      });
      ul.replaceChildren(...(list.length ? list.map((a) => {
        const app = bySlug.get(a.app_slug);
        return h("li", {}, h("a", { class: "ss-row", href: appLaunchUrl(app, a), target: "_blank", rel: "noopener", onclick: () => recordLaunch(hub, a.app_slug) },
          thumbEl(app),
          h("div", { class: "ss-row__text" }, h("b", { text: a.title }), h("small", { text: `${app.name} · ${timeAgo(a.last_used_at)}` }))));
      }) : [h("li", { class: "ss-empty" }, h("b", { text: "이 조건의 활동이 없어요" }), h("span", { text: "분류나 앱을 바꿔 보세요." }))]));
    };
    catSel.onchange = () => { fillApps(); drawActs(); };
    appSel.onchange = drawActs;
    fillApps(actApps[0]?.slug); drawActs();
  }

  /* ───── 앱 PICK 전환 단추: [★ 자주 쓰는 앱 | 앱 바구니] ─────
     교사가 직접 고르지 않았으면(pickTab = null) 수업 중에는 앱 바구니, 아니면 즐겨 찾기. 수업 중에는 앱 바구니 단추가 앞으로 온다 */
  const pickTabs = $("[data-picktabs]");
  let pickTab = null;
  const curPick = () => pickTab || (liveFlow() ? "flows" : "fav");
  function renderPick() {
    const cur = curPick(), live = !!liveFlow();
    const favBtn = $('[data-pick="fav"]', pickTabs), flowBtn = $('[data-pick="flows"]', pickTabs);
    pickTabs.prepend(live ? flowBtn : favBtn);
    flowBtn.classList.toggle("is-live", live);
    $("[data-fav-count]").textContent = String(favs.length);
    $("[data-flow-count]").textContent = String(flows.length);
    for (const b of [favBtn, flowBtn]) { const on = b.dataset.pick === cur; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }
    document.querySelectorAll("[data-pick-panel]").forEach((p) => { p.hidden = p.dataset.pickPanel !== cur; });
    // 숨겨져 있던 카드 줄은 넓이가 0이라 넘침 표시를 다시 계산한다(data-ss-slide)
    const row = cur === "fav" ? favBox : box.querySelector(".ss-flow:not([hidden]) [data-ss-slide]");
    row?.dispatchEvent(new Event("scroll"));
  }
  function showPick(which, focus = false) { pickTab = which; renderPick(); if (focus) $(`[data-pick="${which}"]`, pickTabs).focus(); }
  pickTabs.addEventListener("click", (e) => { const b = e.target.closest("[data-pick]"); if (b) showPick(b.dataset.pick); });
  pickTabs.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault(); showPick(curPick() === "fav" ? "flows" : "fav", true);
  });

  /* ───── 즐겨 찾기: 교사가 고른 앱 10개까지(교사 계정에 저장, 읽지 못하면 이 기기에) · 누르면 새 탭에서 단독 실행 ───── */
  const FAV_MAX = 10, favLocal = local("portal"), favRemote = !favR?.error;
  let favs = ((favRemote ? favR?.data?.fav_apps : favLocal.get("fav_apps", [])) || []).filter((s) => visibleSlugs.has(s)).slice(0, FAV_MAX);
  const favBox = $("[data-fav-cards]");
  async function saveFavs(list) {
    if (!favRemote) { favLocal.set("fav_apps", list); return; }
    const { error } = await hub.sb.from("profiles").update({ fav_apps: list }).eq("id", hub.user.id);
    if (error) throw error;
  }
  function renderFavs() {
    $("[data-fav-meta]").replaceChildren(h("b", { text: `${favs.length} / ${FAV_MAX}` }), " · 누르면 새 탭에서 바로 열려요");
    $(".ss-favframe__head [data-fav-edit]").hidden = !favs.length;   // 비었으면 아래 "앱 고르기" 단추 하나만
    if (!favs.length) {
      favBox.replaceChildren(h("div", { class: "ss-favframe__empty" },
        h("span", { text: "자주 쓰는 앱을 10개까지 담아 두면 여기서 바로 열 수 있어요." }),
        h("button", { class: "ss-btn ss-btn--sm ss-btn--main", type: "button", "data-fav-edit": "", text: "앱 고르기" })));
    } else {
      const cards = favs.map((s) => { const app = bySlug.get(s);
        return appCardEl(app, { mod: "flow", href: appLaunchUrl(app), target: "_blank", rel: "noopener", onclick: () => recordLaunch(hub, s) }); });
      if (favs.length < FAV_MAX) cards.push(h("button", { class: "ss-appcard ss-appcard--flow ss-appcard--add", type: "button", "data-fav-edit": "" },
        h("span", { class: "ss-appcard__shot", "aria-hidden": "true", text: "+" }), h("span", { class: "ss-appcard__name", text: "앱 추가" })));
      favBox.replaceChildren(...cards);
    }
    favBox.dispatchEvent(new Event("scroll"));
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-fav-edit]")) editFavs(); });
  function editFavs() {
    let picked = [...favs];
    const count = h("b"), pickedList = h("ol", { class: "ss-favedit__picked" });
    const err = h("div", { class: "ss-alert ss-alert--error", role: "alert", hidden: true });
    const boxes = visible.map((a) => {
      const cb = h("input", { type: "checkbox", value: a.slug });
      cb.addEventListener("change", () => {
        if (cb.checked) { if (picked.length < FAV_MAX) picked.push(a.slug); else cb.checked = false; }
        else picked = picked.filter((x) => x !== a.slug);
        draw();
      });
      return [a, cb, h("label", { class: "ss-check" }, cb, h("span", { text: a.name }))];
    });
    const move = (i, d) => { const j = i + d; [picked[i], picked[j]] = [picked[j], picked[i]]; draw(); };
    function draw() {
      count.textContent = `${picked.length} / ${FAV_MAX}`;
      pickedList.replaceChildren(...(picked.length ? picked.map((s, i) => {
        const app = bySlug.get(s);
        return h("li", {}, thumbEl(app), h("b", { text: app.name }),
          h("button", { class: "ss-btn ss-btn--sm", type: "button", "aria-label": `${app.name} 앞으로`, text: "↑", disabled: i === 0, onclick: () => move(i, -1) }),
          h("button", { class: "ss-btn ss-btn--sm", type: "button", "aria-label": `${app.name} 뒤로`, text: "↓", disabled: i === picked.length - 1, onclick: () => move(i, 1) }),
          h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "빼기", onclick: () => { picked.splice(i, 1); draw(); } }));
      }) : [h("li", { class: "ss-favedit__hint", text: "아래에서 앱을 골라 담아요." })]));
      for (const [a, cb] of boxes) { cb.checked = picked.includes(a.slug); cb.disabled = !cb.checked && picked.length >= FAV_MAX; }
    }
    const save = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "저장" });
    const m = openModal({ title: "자주 쓰는 앱 편집",
      body: [h("div", { class: "ss-favedit" },
        h("p", { class: "ss-favedit__hint" }, "담은 앱 ", count, " · 이 순서대로 보여요"), pickedList,
        h("p", { class: "ss-favedit__hint", text: "앱 고르기(10개까지)" }), h("div", { class: "ss-favedit__all" }, boxes.map(([, , l]) => l)), err)],
      foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close() }), save] });
    save.addEventListener("click", async () => {
      save.disabled = true; err.hidden = true;
      try {
        await saveFavs(picked);
        favs = picked; renderFavs(); showPick("fav"); m.close();
        SSUI.toast("자주 쓰는 앱을 저장했어요");
      } catch {
        err.textContent = "저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요."; err.hidden = false; save.disabled = false;
      }
    });
    draw();
  }

  renderFavs();
  renderFlows();
}
