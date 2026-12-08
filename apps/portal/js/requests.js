// 앱 요청 게시판(시안 B3): 가입(인증)한 교사가 요청하고 추천한다. 요청 3가지를 한 모양의 카드로 보여 준다.
//   new 새 앱 제안(추천 100개면 개발 반영) · improve 기존 앱 고치기(앱을 고르고, 추천 30개면 반영) · bug 오류 신고(추천 없음, 나와 관리자만)
// 서버 함수: app_requests_list · app_request_create · app_request_vote · app_request_delete · admin_set_app_request_status(관리자)
// 앱 목록은 관리자 앱 등록 표(apps). 앱이 많아도 고르기 쉽게 앱 고르기 창에 이름 찾기 칸을 둔다.
// 요청한 교사는 보여 주지 않는다(내 요청인지만). 교사가 쓴 글은 textContent 로만 넣는다(h() 의 text).
import { initHub, openInvite } from "/shared/index.js";
import { h } from "/shared/ui.js";
import { ask, openModal, errorBox, emptyBox, loadingBox } from "/shared/dialog.js";
import { fillTopbar, mountLiveStrip, timeAgo, thumbEl, appCardEl } from "/js/lib.js";

const GOAL = { new: 100, improve: 30 };
const KIND = { new: ["제안", ""], improve: ["고치기", "ss-badge--teacher"], bug: ["오류", "ss-badge--live"] };
const TITLE = { new: "새 앱 제안", improve: "기존 앱 고치기", bug: "오류 신고" };
const CATS = { lesson: "수업용", study: "학습용", game: "게임용", class: "학급 운영" };
const APP_CAT = { learning: "study", game: "game", classroom: "class", work: "class" };   // 앱 등록 표 분류 → 요청 분류
const DEVICES = { pc: "PC", tablet: "태블릿", phone: "휴대폰", board: "전자칠판" };
const STATUS = { open: "추천 모으는 중", dev: "개발 중", done: "완료", hidden: "숨김" };
const BUG = { open: ["접수됨", "관리자에게 보냈어요", 0], check: ["확인 중", "관리자가 살펴보고 있어요", 1], done: ["고쳤어요", "고쳤어요. 다시 써 보세요", 2], hidden: ["숨김", "관리자가 숨겼어요", 0] };
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const hub = await initHub({});
fillTopbar(hub);
mountLiveStrip(hub, openInvite);
const isAdmin = hub.profile.role === "admin";
const toast = (t) => window.SSUI?.toast?.(t);
const errText = (e, d) => (e && typeof e.message === "string" && /[가-힣]/.test(e.message) ? e.message : d);
const norm = (t) => String(t || "").toLowerCase().replace(/\s+/g, "");

let rows = [];
let apps = new Map();
const st = { kind: "all", cat: "all", find: "" };
const appOf = (slug) => apps.get(slug) || { slug, name: slug };
const goalOf = (r) => GOAL[r.kind] || 0;
const isDone = (r) => r.kind !== "bug" && (r.status === "dev" || r.status === "done" || r.votes >= goalOf(r));
const catOf = (r) => (r.kind === "new" ? r.category : APP_CAT[appOf(r.app_slug).category] || "");

async function load() {
  const state = $("[data-req-state]");
  state.replaceChildren(loadingBox());
  $("[data-req-boards]").hidden = true;
  const [list, appsR] = await Promise.all([
    hub.sb.rpc("app_requests_list"),
    hub.sb.from("apps").select("slug,name,icon,color,shot,category,is_active,sort_order").order("sort_order").order("name"),
  ]);
  if (list.error || appsR.error) { state.replaceChildren(errorBox("요청 목록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.", load)); return; }
  state.replaceChildren();
  apps = new Map((appsR.data || []).filter((a) => a.slug !== "flow").map((a) => [a.slug, a]));
  rows = (list.data || []).map((r) => ({ ...r, votes: Number(r.votes) || 0 }));
  $("[data-req-boards]").hidden = false;
  render();
}

function voteBtn(r) {
  const label = r.mine ? "내 요청" : (r.voted ? "추천함" : "추천");
  const b = h("button", { class: "ss-req__vote ss-req__vote--wide", type: "button", "aria-pressed": r.voted ? "true" : "false", "aria-label": `${r.title} ${label}` },
    h("b", { text: String(r.votes) }), h("span", { text: label }));
  if (r.mine || r.status === "hidden") b.disabled = true;
  b.addEventListener("click", async () => {
    b.disabled = true;
    const on = !r.voted;
    const { data, error } = await hub.sb.rpc("app_request_vote", { p_id: r.id, p_on: on });
    if (error) { b.disabled = false; toast(errText(error, "추천하지 못했어요. 잠시 뒤에 다시 해 주세요.")); return; }
    r.voted = on; r.votes = Number(data) || 0;
    toast(on ? "추천했어요" : "추천을 취소했어요");
    render();
  });
  return b;
}

/* 아래쪽: 막대 + 추천 단추(새 앱·고치기) 또는 처리 상태(오류) */
function bottom(r) {
  const m = h("meter", { class: "ss-meter", min: "0" });
  if (r.kind === "bug") {
    const [name, text, step] = BUG[r.status] || BUG.open;
    m.max = 2; m.value = step; m.setAttribute("aria-label", `처리 ${name}`);
    return [h("div", { class: "ss-req__goalbar" }, m, h("small", { class: "ss-req__left", text })),
      h("div", { class: "ss-req__vote ss-req__vote--wide ss-req__status" }, h("b", { text: name }))];
  }
  const goal = goalOf(r);
  m.max = goal; m.value = Math.min(r.votes, goal); m.setAttribute("aria-label", `추천 ${r.votes} / ${goal}`);
  const left = isDone(r) ? (r.status === "done" ? "완료" : r.status === "dev" ? "개발 중" : "개발 반영") : `${goal - r.votes}개 더 모이면 개발 반영 (목표 ${goal})`;
  return [h("div", { class: "ss-req__goalbar" }, m, h("small", { class: "ss-req__left", text: left })), voteBtn(r)];
}

function adminTools(r) {
  const opts = r.kind === "bug" ? { open: "접수됨", check: "확인 중", done: "고쳤어요", hidden: "숨김" } : STATUS;
  const sel = h("select", { class: "ss-select", "aria-label": `${r.title} 상태` },
    Object.entries(opts).map(([k, v]) => h("option", { value: k, text: v, selected: r.status === k })));
  sel.addEventListener("change", async () => {
    const prev = r.status;
    const { error } = await hub.sb.rpc("admin_set_app_request_status", { p_id: r.id, p_status: sel.value });
    if (error) { sel.value = prev; toast(errText(error, "상태를 바꾸지 못했어요.")); return; }
    r.status = sel.value; toast("상태를 바꿨어요"); render();
  });
  return sel;
}

function delBtn(r) {
  return h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", text: "지우기", onclick: async () => {
    const yes = await ask({ title: r.kind === "bug" ? "오류 신고를 지울까요?" : "요청을 지울까요?", text: r.kind === "bug" ? `"${r.title}" 신고가 지워져요.` : `"${r.title}" 요청과 받은 추천이 모두 지워져요.`, ok: "지우기", danger: true });
    if (!yes) return;
    const { error } = await hub.sb.rpc("app_request_delete", { p_id: r.id });
    if (error) { toast(errText(error, "지우지 못했어요. 잠시 뒤에 다시 해 주세요.")); return; }
    rows = rows.filter((x) => x.id !== r.id); toast("지웠어요"); render();
  } });
}

/* 카드 한 모양: 위(앱 사진·이름 + 종류 배지) → 분류(기기)·날짜 → 제목 → 내용 → 막대 → 추천 또는 처리 상태 */
function card(r) {
  const app = r.kind === "new" ? null : appOf(r.app_slug);
  const fixed = r.kind === "bug" && r.status === "done";
  const who = h("span", { class: "ss-req__app" },
    app ? thumbEl(app, "xs") : h("span", { class: "ss-thumb ss-thumb--xs ss-thumb--empty", "aria-hidden": "true", text: "＋" }),
    h("span", { text: app ? app.name : "새 앱" }));
  const meta = h("div", { class: "ss-req__meta" },
    h("span", { text: r.kind === "bug" ? (DEVICES[r.device] || "") : (CATS[catOf(r)] || "") }),
    r.status === "hidden" ? h("span", { class: "ss-badge ss-badge--off", text: "숨김" }) : "",
    h("span", { text: timeAgo(r.created_at) }));
  const li = h("li", { class: "ss-req__card ss-req__item" + ((isDone(r) || fixed) && r.status !== "hidden" ? " is-done" : "") },
    h("div", { class: "ss-req__head" }, who, h("span", { class: `ss-badge ${KIND[r.kind][1]}`, text: KIND[r.kind][0] })),
    meta, h("p", { class: "ss-req__title", text: r.title }),
    h("ul", { class: "ss-req__feats" }, (r.features || []).map((f) => h("li", { text: f }))),
    ...bottom(r));
  const tools = [];
  if (r.mine && r.status === "open" && !isDone(r) && !isAdmin) tools.push(delBtn(r));   // 개발에 반영된 내 요청은 못 지움
  if (isAdmin) tools.push(adminTools(r), delBtn(r));
  if (tools.length) li.append(h("div", { class: "ss-req__own" }, tools));
  return li;
}

function sorted(list) {
  const s = $("[data-req-sort]").value;
  const t = (r) => new Date(r.created_at).getTime();
  return list.slice().sort((a, b) => (s === "new" || a.kind === "bug" ? t(b) - t(a) : (b.votes - a.votes) || (t(b) - t(a))));
}

function render() {
  const bug = st.kind === "bug";
  $("[data-req-tools]").hidden = bug; $("[data-req-bugnote]").hidden = !bug;
  const q = norm(st.find);
  const match = (r) => !q || norm(r.title).includes(q) || (r.app_slug && norm(appOf(r.app_slug).name).includes(q)) || (r.features || []).some((f) => norm(f).includes(q));
  const shown = rows.filter((r) => r.status !== "hidden" && (bug ? r.kind === "bug" : r.kind !== "bug"));
  const pick = shown.filter((r) => bug || ((st.kind === "all" || r.kind === st.kind) && (st.cat === "all" || catOf(r) === st.cat) && match(r)));
  const done = bug ? [] : sorted(pick.filter(isDone));
  const open = sorted(bug ? pick : pick.filter((r) => !isDone(r)));
  $("[data-req-done]").replaceChildren(...done.map(card));
  $("[data-req-done-sec]").hidden = done.length === 0;
  $("[data-req-open-h]").textContent = bug ? "내 오류 신고" : "추천 모으는 중";
  $("[data-req-list]").replaceChildren(...open.map(card));
  let empty = "";
  if (!open.length) {
    if (bug) empty = emptyBox("보낸 오류 신고가 없어요", "앱이 안 되면 위의 \"+ 오류 신고\"를 눌러 주세요.");
    else if (done.length) empty = emptyBox("추천을 모으는 요청이 없어요", "필요한 앱이나 고칠 점이 있으면 위의 단추로 요청해 주세요.");
    else if (shown.length) empty = emptyBox("조건에 맞는 요청이 없어요", "분류나 찾는 말을 바꾸거나 위의 단추로 요청해 주세요.");
    else empty = emptyBox("아직 요청이 없어요", "필요한 앱이나 고칠 점이 있으면 위의 단추로 첫 요청을 올려 주세요.");
  }
  $("[data-req-empty]").replaceChildren(empty);
  const hidden = isAdmin ? sorted(rows.filter((r) => r.status === "hidden")) : [];
  $("[data-req-hidden]").replaceChildren(...hidden.map(card));
  $("[data-req-hidden-sec]").hidden = hidden.length === 0;
}

$("[data-req-kinds]").addEventListener("click", (e) => {
  const t = e.target.closest("[data-kind]"); if (!t) return;
  st.kind = t.dataset.kind;
  $$("[data-req-kinds] [data-kind]").forEach((x) => x.setAttribute("aria-selected", x === t ? "true" : "false"));
  render();
});
$("[data-req-cats]").addEventListener("click", (e) => {
  const p = e.target.closest("[data-cat]"); if (!p) return;
  st.cat = p.dataset.cat;
  $$("[data-req-cats] [data-cat]").forEach((x) => x.setAttribute("aria-pressed", x === p ? "true" : "false"));
  render();
});
$("[data-req-find]").addEventListener("input", (e) => { st.find = e.target.value; render(); });
$("[data-req-sort]").addEventListener("change", render);

/* ───── 요청 쓰기 창: 누른 단추의 종류로 바로. 고치기·오류는 1 앱 고르기(이름 찾기) → 2 내용 쓰기 ───── */
function openWrite(kind) {
  const step = h("span", { class: "ss-req__step" });
  const body = h("div", { class: "ss-req__form" });
  const foot = h("div", { class: "ss-req__footrow" });
  const m = openModal({ title: TITLE[kind], body: [step, body], foot: [foot] });
  const cancel = () => h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close() });

  function pickApp() {
    step.textContent = "1 / 앱 고르기";
    const list = [...apps.values()].filter((a) => a.is_active);
    const find = h("input", { class: "ss-input", type: "search", id: "rq-app-find", placeholder: "앱 이름으로 찾기", autocomplete: "off" });
    const grid = h("div", { class: "ss-req__appfilter ss-req__apppick" });
    const none = h("p", { class: "ss-req__note", hidden: true, text: list.length ? "찾는 앱이 없어요. 이름을 다시 확인해 주세요." : "고를 수 있는 앱이 아직 없어요." });
    const draw = () => {
      const q = norm(find.value);
      const hit = list.filter((a) => !q || norm(a.name).includes(q));
      grid.replaceChildren(...hit.map((a) => appCardEl(a, { tag: "button", mod: "flow", onclick: () => write(a) })));
      none.hidden = hit.length > 0;
    };
    find.addEventListener("input", draw);
    find.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); grid.querySelector("button")?.click(); } });
    body.replaceChildren(
      h("p", { class: "ss-req__note", text: kind === "bug" ? "오류가 난 앱을 골라 주세요." : "고치거나 기능을 더할 앱을 골라 주세요." }),
      h("label", { class: "ss-label", for: "rq-app-find", text: "앱 찾기" }), find, grid, none);
    draw();
    foot.replaceChildren(cancel());
    find.focus();
  }

  function field(label, input, hint) {
    return h("div", {}, h("label", { class: "ss-label", for: input.id, text: label }), input, hint ? h("p", { class: "ss-hint", text: hint }) : "");
  }

  function write(app) {
    step.textContent = kind === "new" ? "" : "2 / 내용 쓰기";
    const msg = h("p", { class: "ss-alert ss-alert--error", role: "alert", hidden: true });
    const say = (t) => { msg.textContent = t; msg.hidden = !t; };
    const parts = [];
    let title, cat, feats, dev;
    if (app) parts.push(h("div", { class: "ss-req__picked" }, thumbEl(app, "xs"), h("b", { text: app.name }),
      h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", text: "앱 바꾸기", onclick: pickApp })));
    if (kind === "new") {
      title = h("input", { class: "ss-input", id: "rq-title", maxlength: "30", placeholder: "예: 모둠 발표 타이머", autocomplete: "off" });
      cat = h("select", { class: "ss-select", id: "rq-cat" }, h("option", { value: "", text: "고르기" }), Object.entries(CATS).map(([k, v]) => h("option", { value: k, text: v })));
      feats = h("textarea", { class: "ss-textarea", id: "rq-feats", maxlength: "320", placeholder: "한 줄에 하나씩 (5개까지)\n예: 모둠마다 발표 시간 따로 재기\n예: 끝나기 30초 전 알림" });
      parts.push(field("앱 이름", title), field("분류", cat), field("필요한 기능", feats, "비슷한 요청이 이미 있으면 새로 쓰기보다 그 요청을 추천해 주세요."));
    } else if (kind === "improve") {
      title = h("input", { class: "ss-input", id: "rq-title", maxlength: "30", placeholder: "예: 모둠별로 보드 나누기", autocomplete: "off" });
      feats = h("textarea", { class: "ss-textarea", id: "rq-feats", maxlength: "320", placeholder: "한 줄에 하나씩 (5개까지)\n예: 모둠마다 칸 따로" });
      parts.push(field("요청 제목", title), field("원하는 것", feats, "같은 앱에 비슷한 요청이 있으면 그 요청을 추천해 주세요."));
    } else {
      title = h("input", { class: "ss-input", id: "rq-title", maxlength: "40", placeholder: "예: 태블릿에서 시작 단추가 안 눌려요", autocomplete: "off" });
      feats = h("textarea", { class: "ss-textarea", id: "rq-feats", maxlength: "300", placeholder: "무엇을 했을 때 어떻게 되었는지 적어 주세요\n예: 첫 화면에서 시작을 눌러도 반응이 없어요" });
      dev = h("select", { class: "ss-select", id: "rq-dev" }, h("option", { value: "", text: "고르기" }), Object.entries(DEVICES).map(([k, v]) => h("option", { value: k, text: v })));
      parts.push(field("무엇이 안 되나요", title), field("자세히", feats, "학생 이름이나 개인정보는 적지 말아 주세요."), field("쓴 기기", dev));
    }
    parts.push(msg);
    body.replaceChildren(...parts);
    const send = h("button", { class: "ss-btn ss-btn--main", type: "button", text: kind === "bug" ? "오류 보내기" : "요청 올리기" });
    send.addEventListener("click", async () => {
      const t = title.value.trim();
      const lines = feats.value.split("\n").map((s) => s.trim()).filter(Boolean);
      if (!t) { say(kind === "new" ? "앱 이름을 적어 주세요." : kind === "bug" ? "무엇이 안 되는지 적어 주세요." : "요청 제목을 적어 주세요."); title.focus(); return; }
      if (kind === "new" && !cat.value) { say("분류를 골라 주세요."); cat.focus(); return; }
      if (kind === "bug" && !dev.value) { say("쓴 기기를 골라 주세요."); dev.focus(); return; }
      if (kind !== "bug") {
        if (!lines.length) { say("한 줄 이상 적어 주세요."); feats.focus(); return; }
        if (lines.length > 5) { say("5줄까지 적을 수 있어요."); feats.focus(); return; }
        if (lines.some((f) => f.length > 60)) { say("한 줄은 60자까지 적어 주세요."); feats.focus(); return; }
      }
      say(""); send.disabled = true;
      const { error } = await hub.sb.rpc("app_request_create", {
        p_kind: kind, p_title: t, p_category: kind === "new" ? cat.value : null,
        p_features: kind === "bug" ? (lines.length ? [lines.join(" ")] : []) : lines,
        p_app: app ? app.slug : null, p_device: kind === "bug" ? dev.value : null,
      });
      send.disabled = false;
      if (error) { say(errText(error, "올리지 못했어요. 잠시 뒤에 다시 해 주세요.")); return; }
      m.close();
      toast(kind === "bug" ? "오류 신고를 보냈어요. 관리자가 확인할게요" : "요청을 올렸어요. 내 추천 1개가 먼저 들어가요");
      if (kind === "bug" && st.kind !== "bug") $("[data-req-kinds] [data-kind=\"bug\"]").click();
      load();
    });
    foot.replaceChildren(...(kind === "new" ? [cancel(), send] : [h("button", { class: "ss-btn", type: "button", text: "← 앱 다시 고르기", onclick: pickApp }), cancel(), send]));
    title.focus();
  }

  if (kind === "new") write(null); else pickApp();
}
$$("[data-req-start]").forEach((b) => b.addEventListener("click", () => openWrite(b.dataset.reqStart)));

load();
