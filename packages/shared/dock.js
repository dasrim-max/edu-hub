// 수업 흐름 위젯(.ss-dock--float): 수업 흐름으로 연 교사 앱 창 아래 가운데에 떠서, 홈으로 돌아가지 않고 바로 다음 앱으로 바꾼다.
//  - 주소에 flow=<수업 흐름 id> 가 있는 교사 앱 창에만(initHub 가 부른다). 단독 실행·학생 화면·틀 안(embed)에는 없다.
//  - 모양·접기/펴기·키보드는 디자인 묶음의 /shared/ui/js/ui.js(data-ss-dock)가 맡고, 여기서는 서버 데이터로 그리고 동작을 잇는다.
//    ss:dock-go  → 서버에서 그 앱으로 전환(lesson_flow_switch) + 학생 화면에 알림 + 이 창을 그 앱으로
//    수업 종료 단추 → "전체 앱을 종료합니다" 확인 → 수업 종료(lesson_flow_set_live false) + 학생 화면에 알림 + 교사 홈에 알림 + 이 앱 창 닫기
//      (창을 닫으므로 되돌리기 대신 확인 창으로 잘못 누르는 것을 막는다. 공통 UI 의 확인 없는 종료·되돌리기(ss:dock-end/undo)는 쓰지 않는다)
//  - 교사 홈에서 수업을 종료하면("ended" 알림) 이 앱 창도 닫는다.
//  - 교사 홈에는 같은 사이트 창끼리 쓰는 알림(BroadcastChannel "ss-flow")으로 바뀐 것을 알린다: { type: "ended" | "switched", flowId, position }
//  - 수업 흐름 이름·앱 이름은 교사·관리자가 입력한 글이라 textContent 로만 넣는다.
import { isEmbedded } from "./embed.js";
import { ensureDesignCss } from "./design.js";
import { openInvite } from "./invite.js";
import { isUuid } from "./util.js";
import { ask } from "./dialog.js";
import { PATHS } from "./config.js";

/** 같은 사이트의 교사 홈·앱 창끼리 수업 흐름 변화를 알리는 통로 이름(교사 홈 /js/home.js 가 듣는다) */
export const FLOW_CHANNEL = "ss-flow";
function tellOtherWindows(msg) {
  try { const bc = new BroadcastChannel(FLOW_CHANNEL); bc.postMessage(msg); bc.close(); } catch { /* 지원하지 않는 브라우저: 교사 홈은 다시 볼 때 서버에서 읽는다 */ }
}

const UI_JS = "/shared/ui/js/ui.js";
const SVG = {
  pin: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2h4l-.6 4.2 2.6 2.3H4l2.6-2.3zM8 8.5V14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  qr: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM10 10h1.5v1.5H10zM12.5 12.5H14V14h-1.5zM9 13h2v1H9zM13 9h1v2h-1z" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  stop: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor"/></svg>',
  down: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5 4.5-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
// 위젯 틀(고정 글자와 아이콘만). 접히면 아래 가운데 막대만, 펼치면 제목 없이 앱 카드 한 줄 + 오른쪽 버튼
const TEMPLATE = `
  <div class="ss-dock__edge" data-ss-dock-edge aria-hidden="true"></div>
  <button class="ss-dock__handle" type="button" data-ss-dock-toggle aria-expanded="false" aria-controls="ss-dock-panel" aria-label="앱 바구니 위젯 펼치기"><span class="ss-dock__grip" aria-hidden="true"></span></button>
  <div class="ss-dock__panel" id="ss-dock-panel">
    <div class="ss-dock__cards" role="toolbar" aria-label="앱 바구니의 앱 · 왼쪽 오른쪽 화살표로 고르고 Enter 로 바꿔요" data-ss-dock-cards></div>
    <div class="ss-dock__acts">
      <span class="ss-dock__status" data-ss-dock-status></span>
      <button class="ss-dock__btn ss-dock__btn--icon" type="button" data-ss-dock-pin aria-pressed="false" aria-label="늘 펼쳐 두기(고정)" title="고정">${SVG.pin}</button>
      <button class="ss-dock__btn ss-dock__btn--icon ss-dock__btn--qr" type="button" data-dock-qr aria-label="학생 초대 QR" title="QR">${SVG.qr}</button>
      <button class="ss-dock__btn ss-dock__btn--icon ss-dock__btn--end" type="button" data-ss-dock-end aria-label="수업 종료" title="수업 종료">${SVG.stop}</button>
      <button class="ss-dock__btn ss-dock__btn--icon" type="button" data-ss-dock-toggle aria-expanded="false" aria-controls="ss-dock-panel" aria-label="위젯 접기 (Esc)" title="접기 (Esc)">${SVG.down}</button>
    </div>
  </div>`;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const safePath = (u) => typeof u === "string" && /^\/(?![\/\\])[^\s]*$/.test(u);
const shotOf = (app) => (typeof app?.shot === "string" && (safePath(app.shot) || /^https:\/\/[^\s]+$/.test(app.shot))) ? app.shot : "";
const iconOf = (app) => { const i = app?.icon || ""; return i && !/^(\/|https:\/\/)/.test(i) ? i : (app?.name || "?").slice(0, 1); };

/** 이 창의 수업 흐름 id(주소 flow=). 없으면 null */
export function flowIdFromUrl() {
  const v = new URLSearchParams(location.search).get("flow");
  return isUuid(v) ? v : null;
}
/** 앱 창 주소: 앱 첫 화면 + launch=hub + flow=<수업 흐름 id> */
export function flowAppUrl(app, flowId) {
  const u = new URL(safePath(app?.url) ? app.url : "/", location.origin);
  u.searchParams.set("launch", "hub");
  if (flowId) u.searchParams.set("flow", flowId);
  return u.pathname + u.search + u.hash;
}

function loadUiJs() {
  if (window.SSUI?.dockInit) return Promise.resolve(false);
  return new Promise((ok) => {
    const s = document.createElement("script");
    s.src = UI_JS; s.onload = () => ok(true); s.onerror = () => ok(false);
    document.head.append(s);
  });
}

/** 수업 흐름 위젯을 붙인다. 조건이 맞지 않거나 수업 흐름을 못 읽으면 아무것도 하지 않는다 */
export async function mountFlowDock(hub) {
  const flowId = flowIdFromUrl();
  const q = new URLSearchParams(location.search);
  if (!flowId || isEmbedded() || q.get("as") === "student" || document.querySelector("[data-ss-dock]")) return null;

  const [flowR, appsR] = await Promise.all([
    hub.sb.from("lesson_flows").select("id,title,is_live,current_step,channel_key,lesson_flow_steps(position,app_slug,content_id,title)").eq("id", flowId).maybeSingle(),
    hub.sb.from("apps").select("slug,name,icon,shot,url"),
  ]);
  const flow = flowR.data;
  if (!flow || !flow.lesson_flow_steps?.length) return null;
  const steps = flow.lesson_flow_steps.sort((a, b) => a.position - b.position);
  const bySlug = new Map((appsR.data || []).map((a) => [a.slug, a]));
  const appOf = (st) => bySlug.get(st.app_slug) || { slug: st.app_slug, name: st.app_slug };

  await ensureDesignCss();
  const dock = el("aside", "ss-dock ss-dock--float");
  dock.setAttribute("data-ss-dock", ""); dock.setAttribute("data-state", "closed"); dock.setAttribute("aria-label", "앱 바구니 위젯");
  dock.innerHTML = TEMPLATE;   // 고정된 틀만(교사 입력 글 없음)
  dock.setAttribute("aria-label", `앱 바구니 위젯 · ${flow.title}`);
  const box = dock.querySelector("[data-ss-dock-cards]");
  steps.forEach((st, i) => {
    const app = appOf(st), shot = shotOf(app);
    const b = el("button", "ss-dock__card");
    b.type = "button"; b.setAttribute("data-ss-dock-card", ""); b.setAttribute("data-app", app.name); b.setAttribute("data-shot", shot);
    b.setAttribute("aria-label", `${i + 1}. ${app.name}`);
    const s = el("span", shot ? "ss-dock__shot" : "ss-dock__shot ss-dock__shot--empty");
    if (shot) { const img = el("img"); img.src = shot; img.alt = ""; s.append(img); }
    else { const ic = el("i", "", iconOf(app)); ic.setAttribute("aria-hidden", "true"); s.append(ic, el("small", "", "화면 준비 중")); }
    s.append(el("span", "ss-dock__step", String(i + 1)));
    b.append(s);                       // 앱 이름은 위젯에 쓰지 않는다(읽어 주는 이름은 aria-label)
    box.append(b);
  });
  const cards = () => [...box.querySelectorAll("[data-ss-dock-card]")];
  function setState(live, current) {
    dock.setAttribute("data-live", String(!!live));
    cards().forEach((c, i) => {
      const on = !!live && steps[i].position === current;
      c.classList.toggle("is-now", on);
      if (on) c.setAttribute("aria-current", "true"); else c.removeAttribute("aria-current");
    });
  }
  setState(flow.is_live, flow.current_step);
  document.body.append(dock);
  if (!(await loadUiJs())) window.SSUI?.dockInit?.(dock);     // ui.js 를 새로 불렀으면 스스로 위젯을 켠다
  if (!dock.ssDock) return null;
  const toast = (t) => window.SSUI?.toast?.(t, { timeout: 6000 });

  /* 학생 화면에 "바뀌었어요" 신호(실시간). 학생 화면은 신호를 받으면 서버에서 상태를 다시 읽는다 */
  let chan = null;
  async function notify() {
    if (!flow.channel_key) return;
    if (!chan) {
      const ch = hub.sb.channel(`flow-${flow.channel_key}`);
      chan = new Promise((ok) => { ch.subscribe((s) => { if (s === "SUBSCRIBED") ok(ch); }); setTimeout(() => ok(ch), 3000); });
    }
    try { await (await chan).send({ type: "broadcast", event: "switch", payload: {} }); } catch { /* 학생 화면은 30초마다 다시 읽는다 */ }
  }

  dock.addEventListener("ss:dock-go", async (e) => {
    e.preventDefault();
    const st = steps[e.detail.index], app = bySlug.get(st?.app_slug);
    const fail = (msg) => { e.detail.card.classList.remove("is-busy"); dock.removeAttribute("data-busy"); dock.ssDock.paint(); toast(msg); };
    if (!st || !app) { fail("이 앱을 지금 쓸 수 없어요. 관리자에게 문의해 주세요."); return; }
    const r = await hub.sb.rpc("lesson_flow_switch", { p_flow_id: flow.id, p_position: st.position });
    if (r.error) { fail("앱을 바꾸지 못했어요. 다시 눌러 주세요."); return; }
    flow.is_live = true; flow.current_step = st.position;
    await notify();
    hub.sb.rpc("record_app_launch", { p_slug: st.app_slug }).then(() => {}, () => {});
    tellOtherWindows({ type: "switched", flowId: flow.id, position: st.position });
    e.detail.done();
    location.assign(flowAppUrl(app, flow.id));     // 이 앱 창을 고른 앱으로(학생 화면도 같은 앱)
  });
  /* 수업 종료: 공통 UI 의 "확인 없이 종료 + 되돌리기"보다 먼저 가로채서(capture), 확인 창을 띄우고 앱 창을 닫는다 */
  let ending = false;
  dock.addEventListener("click", async (e) => {
    if (!e.target.closest("[data-ss-dock-end]")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (ending) return;
    const ok = await ask({ title: "전체 앱을 종료합니다", ok: "수업 종료", cancel: "계속 수업", danger: true,
      text: `'${flow.title}' 수업을 종료하고 이 앱 창을 닫아요.\n학생 화면은 '지금은 수업 시간이 아니에요'로 바뀌어요.` });
    if (!ok) return;
    ending = true; dock.setAttribute("data-busy", "");
    const r = await hub.sb.rpc("lesson_flow_set_live", { p_flow_id: flow.id, p_live: false });
    if (r.error) { ending = false; dock.removeAttribute("data-busy"); toast("수업을 끝내지 못했어요. 다시 시도해 주세요."); return; }
    flow.is_live = false; setState(false, flow.current_step); dock.ssDock.paint();
    await notify();                                              // 학생 화면: 지금은 수업 시간이 아니에요
    tellOtherWindows({ type: "ended", flowId: flow.id });       // 교사 홈: 쉬는 중으로(따로 종료하지 않아도 됨)
    window.close();
    // 브라우저가 창 닫기를 막은 경우(직접 연 탭 등): 교사 홈으로 옮긴다
    setTimeout(() => { if (!window.closed) location.replace(PATHS.home); }, 400);
  }, true);
  dock.querySelector("[data-dock-qr]").addEventListener("click", () => openInvite(hub, { appSlug: "flow", contentId: flow.id, title: flow.title }));

  /* 교사 홈(또는 다른 창)에서 이 수업을 종료하면 이 앱 창도 닫는다(닫을 수 없는 탭이면 위젯만 쉬는 중으로) */
  try {
    const bc = new BroadcastChannel(FLOW_CHANNEL);
    bc.onmessage = ({ data: m }) => {
      if (ending || m?.type !== "ended" || m.flowId !== flow.id) return;
      flow.is_live = false; setState(false, flow.current_step); dock.ssDock.paint();
      window.close();
    };
  } catch { /* 지원하지 않는 브라우저: 아래 다시 읽기로 */ }

  /* 홈 창에서 수업을 바꾸거나 끝냈으면, 이 창으로 돌아올 때 위젯도 맞춘다 */
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden || dock.hasAttribute("data-busy")) return;
    const { data } = await hub.sb.from("lesson_flows").select("is_live,current_step").eq("id", flow.id).maybeSingle();
    if (!data) return;
    flow.is_live = data.is_live; flow.current_step = data.current_step;
    setState(data.is_live, data.current_step); dock.ssDock.paint();
  });
  return dock;
}

