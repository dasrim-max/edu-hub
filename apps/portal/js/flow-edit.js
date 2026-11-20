// 수업 흐름 만들기·고치기: 제목(80자) + 수업 순서(최대 20개) + 오른쪽 "앱" 목록에서 넣기. 저장하면 홈으로 돌아간다.
//  - 오른쪽 목록은 앱 하나에 한 줄. 앱 이름(넣기)을 고르면 "앱 전체"가 들어가고, 학생은 그 앱 첫 화면에서 활동을 스스로 고른다.
//    (관리자 앱 등록 표의 "앱 전체"가 켜진 앱만. 앱 전체 단계는 공통 번호 APP_ENTRY_ID 로 저장)
//  - 특정 활동으로 바로 보내고 싶으면 "활동 n개 ▾"를 펼쳐 그 활동을 넣는다(평소에는 접혀 있음).
// 주소 /flow-edit.html?id=<수업 흐름 id> 이면 고치기. 교사가 입력한 글(제목)은 textContent 로만 넣는다.
import { initHub } from "/shared/index.js";
import { APP_ENTRY_ID } from "/shared/config.js";
import { h } from "/shared/ui.js";
import { isUuid } from "/shared/util.js";
import { thumbEl, timeAgo, fillTopbar } from "/js/lib.js";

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
const state = { title: "", items: [], open: new Set() };   // items: 단계 키(앱:콘텐츠) 목록, open: 펼친 앱

/* ───── 데이터: 앱, 내가 만든 활동, (고치기면) 수업 흐름 ───── */
const [appsR, actsR, flowR, stepsR] = await Promise.all([
  hub.sb.from("apps").select("slug,name,icon,color,shot,url,is_active,app_entry,show_activities,sort_order").order("sort_order").order("name"),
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
const isWhole = (a) => a.content_id === APP_ENTRY_ID;
// 넣을 수 있는 것: 앱 전체(앱 전체가 켜진 "보임" 앱) + 활동(앱 전체 번호로 남은 기록은 빼고)
const steps = new Map();
for (const app of appsR.data) {
  if (app.slug === SLUG || !app.is_active || !app.app_entry) continue;
  const k = `${app.slug}:${APP_ENTRY_ID}`;
  steps.set(k, { key: k, app_slug: app.slug, content_id: APP_ENTRY_ID, title: app.name, whole: true });
}
for (const a of actsR.data) {
  // "활동 따로 보이기"가 꺼진 앱(예: 날씨 게임)은 앱 하나로만
  if (!bySlug.has(a.app_slug) || isWhole(a) || bySlug.get(a.app_slug).show_activities === false) continue;
  steps.set(keyOf(a), { ...a, key: keyOf(a), whole: false });
}
// 고치는 수업 흐름에 든 단계가 목록에 없으면(오래되어 빠졌거나 앱 설정이 바뀐 경우) 단계 정보로 채운다
if (editing) {
  state.title = flowR.data.title;
  for (const st of stepsR.data) {
    const k = keyOf(st);
    if (!steps.has(k)) steps.set(k, { ...st, key: k, whole: isWhole(st), last_used_at: null, stale: true });
    state.items.push(k);
  }
}
const find = (k) => steps.get(k);
const appOf = (a) => bySlug.get(a.app_slug) || { slug: a.app_slug, name: a.app_slug };
// 오른쪽 목록에 나올 앱: 앱 전체를 넣을 수 있거나 활동이 하나라도 있는 앱(앱 등록 순서)
const poolApps = [...bySlug.values()].filter((app) => [...steps.values()].some((s) => s.app_slug === app.slug && !s.stale));

function render() {
  titleIn.value = state.title;
  $("[data-title-count]").textContent = `${state.title.length} / 80자`;
  $("[data-order-count]").textContent = `${state.items.length} / ${MAX}`;
  order.replaceChildren(...state.items.map((k, i) => {
    const a = find(k), app = appOf(a);
    return h("li", { class: "ss-row" },
      h("span", { class: "ss-num", text: String(i + 1) }), thumbEl(app),
      h("div", { class: "ss-row__text" }, h("b", { text: a.title }), h("small", { text: a.whole ? `앱 전체 · 학생이 앱에서 활동을 골라요` : `${app.name} · 활동` })),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-up": i, "aria-label": `${a.title} 위로`, disabled: i === 0, text: "↑" }),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-down": i, "aria-label": `${a.title} 아래로`, disabled: i === state.items.length - 1, text: "↓" }),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-remove": i, text: "빼기" }));
  }));
  $("[data-order-empty]").hidden = state.items.length > 0;

  const full = state.items.length >= MAX;
  poolEl.replaceChildren(...poolApps.map((app) => {
    const whole = steps.get(`${app.slug}:${APP_ENTRY_ID}`);
    const acts = [...steps.values()].filter((s) => s.app_slug === app.slug && !s.whole && !s.stale);
    const leftActs = acts.filter((s) => !state.items.includes(s.key));
    const wholeIn = whole && state.items.includes(whole.key);
    const open = state.open.has(app.slug) || !whole;      // 앱 전체를 못 넣는 앱은 활동을 바로 보여 준다
    const listId = `acts-${app.slug}`;
    return h("li", { class: "ss-pick" },
      h("div", { class: "ss-row" }, thumbEl(app),
        h("div", { class: "ss-row__text" }, h("b", { text: app.name }),
          h("small", { text: whole ? "앱 전체 · 학생이 앱에서 활동을 골라요" : "활동을 골라 넣어요" })),
        acts.length && whole ? h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", "data-toggle": app.slug, "aria-expanded": String(open), "aria-controls": listId,
          text: `활동 ${acts.length}개 ${open ? "▴" : "▾"}` }) : "",
        whole ? h("button", { class: "ss-btn ss-btn--sm ss-btn--yellow", type: "button", "data-add": whole.key, disabled: full || wholeIn,
          "aria-label": `${app.name} 앱 전체 넣기`, text: wholeIn ? "넣음" : "넣기" }) : ""),
      acts.length ? h("ul", { class: "ss-pick__acts", id: listId, hidden: !open },
        ...(leftActs.length ? leftActs.map((a) => h("li", { class: "ss-row" },
          h("div", { class: "ss-row__text" }, h("b", { text: a.title }), h("small", { text: a.last_used_at ? timeAgo(a.last_used_at) : "" })),
          h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-add": a.key, disabled: full, "aria-label": `${a.title} 활동 넣기`, text: "넣기" })))
          : [h("li", { class: "ss-row" }, h("small", { class: "ss-home__note", text: "이 앱의 활동은 모두 순서에 넣었어요." }))])) : "");
  }));
  $("[data-pool-none]").hidden = poolApps.length > 0;
}

titleIn.addEventListener("input", () => {
  state.title = titleIn.value; $("[data-title-error]").hidden = true;
  $("[data-title-count]").textContent = `${state.title.length} / 80자`;
});
document.addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t) return;
  let i;
  if (t.hasAttribute("data-toggle")) {
    const s = t.dataset.toggle;
    state.open.has(s) ? state.open.delete(s) : state.open.add(s);
    render(); $(`[data-toggle="${s}"]`)?.focus();
  } else if (t.hasAttribute("data-add")) {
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
  if (!state.items.length) { SSUI.toast("앱이나 활동을 하나 이상 넣어 주세요"); return; }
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
