// 수업 흐름 만들기·고치기: 수업에 쓸 앱을 순서대로 모은다. 제목(80자) + 수업 순서(최대 20개) + 오른쪽 앱 카드(누르면 순서에 넣기).
//  - 수업 흐름의 한 단계 = 앱 하나. 학생은 그 앱 첫 화면으로 들어간다(공통 번호 APP_ENTRY_ID 로 저장).
//  - 같은 앱을 여러 번 넣어도 된다(예: 수업 처음과 끝에 같은 보드).
//  - 예전에 특정 활동으로 저장된 단계는 고칠 때도 그대로 둔다.
// 주소 /flow-edit.html?id=<수업 흐름 id> 이면 고치기. 교사가 입력한 글(제목)은 textContent 로만 넣는다.
import { initHub } from "/shared/index.js";
import { APP_ENTRY_ID } from "/shared/config.js";
import { h } from "/shared/ui.js";
import { isUuid } from "/shared/util.js";
import { appCardEl, thumbEl, fillTopbar } from "/js/lib.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MAX = 20, SLUG = "flow";
const hub = await initHub({});
fillTopbar(hub);

const id = new URLSearchParams(location.search).get("id");
const editing = isUuid(id);
if (editing) $$("[data-page-title]").forEach((el) => { el.textContent = "앱 바구니 고치기"; });
document.title = `쌤허브 · ${editing ? "앱 바구니 고치기" : "앱 바구니 만들기"}`;

const titleIn = $("#f-title"), order = $("[data-order]"), poolEl = $("[data-pool]");
const state = { title: "", items: [] };   // items: { app_slug, content_id, title }

/* ───── 데이터: 앱, (고치기면) 수업 흐름 ───── */
const [appsR, flowR, stepsR] = await Promise.all([
  hub.sb.from("apps").select("slug,name,icon,color,shot,url,is_active,sort_order").order("sort_order").order("name"),
  editing ? hub.sb.from("lesson_flows").select("id,title").eq("id", id).maybeSingle() : Promise.resolve({ data: null }),
  editing ? hub.sb.from("lesson_flow_steps").select("app_slug,content_id,title,position").eq("flow_id", id).order("position") : Promise.resolve({ data: [] }),
]);
$("[data-pool-loading]").hidden = true;
if (appsR.error || flowR.error || stepsR.error || (editing && !flowR.data)) {
  $("[data-load-error]").hidden = false;
  if (editing && !flowR.error && !flowR.data) $("[data-load-error] .ss-alert").textContent = "앱 바구니를 찾지 못했어요. 홈에서 다시 골라 주세요.";
  $("[data-save]").disabled = true;
  throw new Error("load failed");
}
const bySlug = new Map(appsR.data.filter((a) => a.slug !== SLUG).map((a) => [a.slug, a]));
const apps = [...bySlug.values()].filter((a) => a.is_active);   // 넣을 수 있는 앱: 관리자가 "보임"으로 둔 앱
if (editing) {
  state.title = flowR.data.title;
  state.items = stepsR.data.map((st) => ({ app_slug: st.app_slug, content_id: APP_ENTRY_ID, title: st.title }));   // 한 단계 = 앱 하나
}
const appOf = (it) => bySlug.get(it.app_slug) || { slug: it.app_slug, name: it.app_slug };

function render() {
  titleIn.value = state.title;
  $("[data-title-count]").textContent = `${state.title.length} / 80자`;
  $("[data-order-count]").textContent = `${state.items.length} / ${MAX}`;
  order.replaceChildren(...state.items.map((it, i) => {
    const app = appOf(it);
    return h("li", { class: "ss-row" },
      h("span", { class: "ss-num", text: String(i + 1) }), thumbEl(app),
      h("div", { class: "ss-row__text" }, h("b", { text: app.name })),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-up": i, "aria-label": `${i + 1}번 ${app.name} 위로`, disabled: i === 0, text: "↑" }),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-down": i, "aria-label": `${i + 1}번 ${app.name} 아래로`, disabled: i === state.items.length - 1, text: "↓" }),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-remove": i, text: "빼기" }));
  }));
  $("[data-order-empty]").hidden = state.items.length > 0;

  const full = state.items.length >= MAX;
  poolEl.replaceChildren(...apps.map((app) => {
    const n = state.items.filter((it) => it.app_slug === app.slug).length;
    return appCardEl(app, { tag: "button", "data-add": app.slug, disabled: full, sub: n ? `순서에 ${n}번` : null,
      "aria-label": `${app.name} 순서에 넣기${n ? ` (지금 ${n}번 들어 있음)` : ""}` });
  }));
  $("[data-pool-none]").hidden = apps.length > 0;
}

titleIn.addEventListener("input", () => {
  state.title = titleIn.value; $("[data-title-error]").hidden = true;
  $("[data-title-count]").textContent = `${state.title.length} / 80자`;
});
document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t) return;
  let i;
  if (t.hasAttribute("data-add")) {
    if (state.items.length >= MAX) { SSUI.toast("한 앱 바구니에는 앱을 20개까지 넣을 수 있어요"); return; }
    const app = bySlug.get(t.dataset.add);
    state.items.push({ app_slug: app.slug, content_id: APP_ENTRY_ID, title: app.name }); render();
    $(`[data-add="${app.slug}"]`)?.focus();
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
  if (!state.items.length) { SSUI.toast("앱을 하나 이상 넣어 주세요"); return; }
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
    const ins = await hub.sb.from("lesson_flow_steps").insert(state.items.map((it, i) => (
      { flow_id: flowId, teacher_id: hub.user.id, position: i, app_slug: it.app_slug, content_id: APP_ENTRY_ID, title: String(it.title).slice(0, 120) })));
    if (ins.error) throw ins.error;
    await hub.recordActivity({ appSlug: SLUG, contentId: flowId, title: title.slice(0, 100), url: `/flow-edit.html?id=${flowId}` });
    SSUI.toast("저장했어요. 홈으로 돌아가요");
    setTimeout(() => { location.href = "/home.html"; }, 700);
  } catch (e) {
    console.error("flow save:", e?.message || e);
    const limit = /lesson_flow_limit/.test(e?.message || "");
    SSUI.toast(limit ? "앱 바구니는 200개까지 만들 수 있어요." : "저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    saveBtn.disabled = false; saveBtn.textContent = "저장";
  }
});

render();
