// 수업 흐름 만들기·고치기: 제목(80자) + 수업 순서(최대 20개) + 내가 만든 활동에서 "넣기". 저장하면 홈으로 돌아간다.
// 주소 /flow-edit.html?id=<수업 흐름 id> 이면 고치기. 교사가 입력한 글(제목)은 textContent 로만 넣는다.
import { initHub } from "/shared/index.js";
import { h } from "/shared/ui.js";
import { isUuid } from "/shared/util.js";
import { iconEl, timeAgo, fillTopbar } from "/js/lib.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MAX = 20, SLUG = "flow";
const hub = await initHub({});
fillTopbar(hub);

const id = new URLSearchParams(location.search).get("id");
const editing = isUuid(id);
if (editing) $$("[data-page-title]").forEach((el) => { el.textContent = "수업 흐름 고치기"; });
document.title = `쌤허브 · ${editing ? "수업 흐름 고치기" : "수업 흐름 만들기"}`;

const titleIn = $("#f-title"), order = $("[data-order]"), poolEl = $("[data-pool]");
const state = { title: "", items: [], filter: "all", pool: [] };   // items: 활동 키(앱:콘텐츠) 목록

/* ───── 데이터: 앱, 내가 만든 활동, (고치기면) 수업 흐름 ───── */
const [appsR, actsR, flowR, stepsR] = await Promise.all([
  hub.sb.from("apps").select("slug,name,icon,color,url"),
  hub.sb.from("activity_index").select("app_slug,content_id,title,url,last_used_at").order("last_used_at", { ascending: false }).limit(500),
  editing ? hub.sb.from("lesson_flows").select("id,title").eq("id", id).maybeSingle() : Promise.resolve({ data: null }),
  editing ? hub.sb.from("lesson_flow_steps").select("app_slug,content_id,title,position").eq("flow_id", id).order("position") : Promise.resolve({ data: [] }),
]);
$("[data-pool-loading]").hidden = true;
if (appsR.error || actsR.error || flowR.error || stepsR.error || (editing && !flowR.data)) {
  $("[data-load-error]").hidden = false;
  if (editing && !flowR.error && !flowR.data) $("[data-load-error] .ss-alert").textContent = "수업 흐름을 찾지 못했어요. 홈에서 다시 골라 주세요.";
  $("[data-save]").disabled = true;
  throw new Error("load failed");
}
const bySlug = new Map(appsR.data.filter((a) => a.slug !== SLUG).map((a) => [a.slug, a]));
const keyOf = (a) => `${a.app_slug}:${a.content_id}`;
state.pool = actsR.data.filter((a) => bySlug.has(a.app_slug)).map((a) => ({ ...a, key: keyOf(a) }));
// 고치는 수업 흐름에 든 활동이 활동 기록에 없으면(오래되어 빠진 경우) 단계 정보로 채운다
if (editing) {
  state.title = flowR.data.title;
  for (const st of stepsR.data) {
    const k = keyOf(st);
    if (!state.pool.some((a) => a.key === k)) state.pool.push({ ...st, key: k, last_used_at: null });
    state.items.push(k);
  }
}
const find = (k) => state.pool.find((a) => a.key === k);
const appOf = (a) => bySlug.get(a.app_slug) || { slug: a.app_slug, name: a.app_slug };

/* 앱별 보기 알약: 활동이 있는 앱만 */
const filterBox = $("[data-app-filter]");
const pill = (key, label) => h("button", { class: "ss-pill", type: "button", "data-app": key, "aria-pressed": String(state.filter === key), text: label });
const appsWithActs = [...new Set(state.pool.map((a) => a.app_slug))].map((s) => bySlug.get(s)).filter(Boolean);
filterBox.replaceChildren(pill("all", "전체"), ...appsWithActs.map((a) => pill(a.slug, a.name)));
filterBox.addEventListener("click", (e) => {
  const p = e.target.closest(".ss-pill"); if (!p) return;
  state.filter = p.dataset.app;
  $$(".ss-pill", filterBox).forEach((x) => x.setAttribute("aria-pressed", String(x === p)));
  render();
});

function render() {
  titleIn.value = state.title;
  $("[data-title-count]").textContent = `${state.title.length} / 80자`;
  $("[data-order-count]").textContent = `${state.items.length} / ${MAX}`;
  order.replaceChildren(...state.items.map((k, i) => {
    const a = find(k), app = appOf(a);
    return h("li", { class: "ss-row" },
      h("span", { class: "ss-num", text: String(i + 1) }), iconEl(app, { size: "sm" }),
      h("div", { class: "ss-row__text" }, h("b", { text: a.title }), h("small", { text: app.name })),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-up": i, "aria-label": `${a.title} 위로`, disabled: i === 0, text: "↑" }),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-down": i, "aria-label": `${a.title} 아래로`, disabled: i === state.items.length - 1, text: "↓" }),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-remove": i, text: "빼기" }));
  }));
  $("[data-order-empty]").hidden = state.items.length > 0;

  const full = state.items.length >= MAX;
  const left = state.pool.filter((a) => !state.items.includes(a.key) && (state.filter === "all" || a.app_slug === state.filter));
  poolEl.replaceChildren(...left.map((a) => {
    const app = appOf(a);
    return h("li", { class: "ss-row" }, iconEl(app, { size: "sm" }),
      h("div", { class: "ss-row__text" }, h("b", { text: a.title }), h("small", { text: a.last_used_at ? `${app.name} · ${timeAgo(a.last_used_at)}` : app.name })),
      h("button", { class: "ss-btn ss-btn--sm ss-btn--yellow", type: "button", "data-add": a.key, disabled: full, text: "넣기" }));
  }));
  $("[data-pool-none]").hidden = state.pool.length > 0;
  $("[data-pool-empty]").hidden = state.pool.length === 0 || left.length > 0;
}

titleIn.addEventListener("input", () => {
  state.title = titleIn.value; $("[data-title-error]").hidden = true;
  $("[data-title-count]").textContent = `${state.title.length} / 80자`;
});
document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t) return;
  let i;
  if (t.hasAttribute("data-add")) {
    if (state.items.length >= MAX) { SSUI.toast("한 수업 흐름에는 활동을 20개까지 넣을 수 있어요"); return; }
    state.items.push(t.dataset.add); render();
  } else if (t.hasAttribute("data-remove")) {
    i = Number(t.dataset.remove); const removed = state.items.splice(i, 1)[0]; render();
    SSUI.toast("순서에서 뺐어요", { action: "되돌리기", onAction: () => { state.items.splice(i, 0, removed); render(); } });
  } else if (t.hasAttribute("data-up")) {
    i = Number(t.dataset.up); state.items.splice(i - 1, 0, state.items.splice(i, 1)[0]); render();
    ($(`[data-up="${i - 1}"]`) || $(`[data-down="${i - 1}"]`))?.focus();
  } else if (t.hasAttribute("data-down")) {
    i = Number(t.dataset.down); state.items.splice(i + 1, 0, state.items.splice(i, 1)[0]); render();
    ($(`[data-down="${i + 1}"]`) || $(`[data-up="${i + 1}"]`))?.focus();
  }
});

/* ───── 저장: 수업 흐름 → 단계(지우고 다시 넣기) → 최근 활동 기록 → 홈 ───── */
const saveBtn = $("[data-save]");
saveBtn.addEventListener("click", async () => {
  const title = state.title.trim();
  if (!title) { $("[data-title-error]").hidden = false; titleIn.focus(); return; }
  if (!state.items.length) { SSUI.toast("활동을 하나 이상 넣어 주세요"); return; }
  saveBtn.disabled = true; saveBtn.textContent = "저장하는 중…";
  try {
    let flowId = editing ? id : null;
    if (flowId) {
      const u = await hub.sb.from("lesson_flows").update({ title }).eq("id", flowId);
      if (u.error) throw u.error;
      const d = await hub.sb.from("lesson_flow_steps").delete().eq("flow_id", flowId);
      if (d.error) throw d.error;
    } else {
      const c = await hub.sb.from("lesson_flows").insert({ teacher_id: hub.user.id, title }).select("id").single();
      if (c.error) throw c.error;
      flowId = c.data.id;
    }
    const ins = await hub.sb.from("lesson_flow_steps").insert(state.items.map((k, i) => {
      const a = find(k);
      return { flow_id: flowId, teacher_id: hub.user.id, position: i, app_slug: a.app_slug, content_id: a.content_id, title: a.title.slice(0, 120) };
    }));
    if (ins.error) throw ins.error;
    await hub.recordActivity({ appSlug: SLUG, contentId: flowId, title: title.slice(0, 100), url: `/flow-edit.html?id=${flowId}` });
    SSUI.toast("저장했어요. 홈으로 돌아가요");
    setTimeout(() => { location.href = "/home.html"; }, 700);
  } catch (e) {
    console.error("flow save:", e?.message || e);
    const limit = /lesson_flow_limit/.test(e?.message || "");
    SSUI.toast(limit ? "수업 흐름은 200개까지 만들 수 있어요." : "저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    saveBtn.disabled = false; saveBtn.textContent = "저장";
  }
});

render();
