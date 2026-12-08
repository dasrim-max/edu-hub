// 앱 요청 게시판(시안 B): 가입(인증)한 교사가 필요한 앱을 요청하고 추천한다. 추천이 100개가 넘으면 "개발에 반영돼요" 칸으로.
// 서버 함수: app_requests_list · app_request_create · app_request_vote · app_request_delete · admin_set_app_request_status(관리자)
// 요청한 교사는 보여 주지 않는다(내 요청인지만). 교사가 쓴 글은 textContent 로만 넣는다(h() 의 text).
import { initHub, openInvite } from "/shared/index.js";
import { h } from "/shared/ui.js";
import { ask, openModal, errorBox, emptyBox, loadingBox } from "/shared/dialog.js";
import { fillTopbar, mountLiveStrip, timeAgo } from "/js/lib.js";

const GOAL = 100;
const CATS = { lesson: "수업용", study: "학습용", game: "게임용", class: "학급 운영" };
const STATUS = { open: "추천 모으는 중", dev: "개발 중", done: "완료", hidden: "숨김" };
const $ = (s) => document.querySelector(s);

const hub = await initHub({});
fillTopbar(hub);
mountLiveStrip(hub, openInvite);
const isAdmin = hub.profile.role === "admin";
const toast = (t) => window.SSUI?.toast?.(t);
const errText = (e, d) => (e && typeof e.message === "string" && /[가-힣]/.test(e.message) ? e.message : d);

let rows = [];
let cat = "all";
const isDone = (r) => r.status === "dev" || r.status === "done" || r.votes >= GOAL;

async function load() {
  const state = $("[data-req-state]");
  state.replaceChildren(loadingBox());
  const { data, error } = await hub.sb.rpc("app_requests_list");
  if (error) { state.replaceChildren(errorBox("요청 목록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.", load)); return; }
  state.replaceChildren();
  rows = (data || []).map((r) => ({ ...r, votes: Number(r.votes) || 0 }));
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

function goalbar(r) {
  const m = h("meter", { class: "ss-meter", min: "0", max: String(GOAL), "aria-label": `추천 ${r.votes} / ${GOAL}` });
  m.value = Math.min(r.votes, GOAL);
  const left = isDone(r) ? "개발 반영" : `${GOAL - r.votes}개 더 모이면 개발 반영`;
  return h("div", { class: "ss-req__goalbar" }, m, h("small", { class: "ss-req__left", text: left }));
}

function adminTools(r) {
  const sel = h("select", { class: "ss-select", "aria-label": `${r.title} 상태` },
    Object.entries(STATUS).map(([k, v]) => h("option", { value: k, text: v, selected: r.status === k })));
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
    const yes = await ask({ title: "요청을 지울까요?", text: `"${r.title}" 요청과 받은 추천이 모두 지워져요.`, ok: "지우기", danger: true });
    if (!yes) return;
    const { error } = await hub.sb.rpc("app_request_delete", { p_id: r.id });
    if (error) { toast(errText(error, "지우지 못했어요. 잠시 뒤에 다시 해 주세요.")); return; }
    rows = rows.filter((x) => x.id !== r.id); toast("요청을 지웠어요"); render();
  } });
}

function card(r) {
  const meta = h("div", { class: "ss-req__meta" }, h("span", { class: "ss-badge", text: CATS[r.category] || r.category }));
  if (r.status === "done") meta.append(h("span", { class: "ss-badge ss-badge--on", text: "완료" }));
  else if (r.status === "dev") meta.append(h("span", { class: "ss-badge ss-badge--on", text: "개발 중" }));
  else if (r.status === "hidden") meta.append(h("span", { class: "ss-badge ss-badge--off", text: "숨김" }));
  else if (r.votes >= GOAL) meta.append(h("span", { class: "ss-badge ss-badge--on", text: "개발 반영" }));
  meta.append(h("span", { text: timeAgo(r.created_at) }));
  const li = h("li", { class: "ss-req__card ss-req__item" + (isDone(r) && r.status !== "hidden" ? " is-done" : "") },
    meta, h("p", { class: "ss-req__title", text: r.title }),
    h("ul", { class: "ss-req__feats" }, (r.features || []).map((f) => h("li", { text: f }))),
    goalbar(r), voteBtn(r));
  const tools = [];
  if (r.mine && !isDone(r) && !isAdmin) tools.push(delBtn(r));   // 개발에 반영된(추천 100개·개발 중·완료) 내 요청은 못 지움
  if (isAdmin) tools.push(adminTools(r), delBtn(r));
  if (tools.length) li.append(h("div", { class: "ss-req__own" }, tools));
  return li;
}

function sorted(list) {
  const s = $("[data-req-sort]").value;
  return list.slice().sort((a, b) => (s === "new" ? new Date(b.created_at) - new Date(a.created_at) : (b.votes - a.votes) || (new Date(b.created_at) - new Date(a.created_at))));
}

function render() {
  const shown = rows.filter((r) => r.status !== "hidden");
  const done = sorted(shown.filter(isDone));
  const open = sorted(shown.filter((r) => !isDone(r)));
  const hidden = sorted(rows.filter((r) => r.status === "hidden"));
  $("[data-req-done]").replaceChildren(...done.map(card));
  $("[data-req-done-sec]").hidden = done.length === 0;
  const list = open.filter((r) => cat === "all" || r.category === cat);
  $("[data-req-list]").replaceChildren(...list.map(card));
  $("[data-req-open-sec]").hidden = false;
  $("[data-req-empty]").replaceChildren(list.length ? "" : emptyBox(
    open.length ? "이 분류에는 아직 요청이 없어요" : "아직 요청이 없어요",
    "필요한 앱이 있으면 \"+ 앱 요청하기\"로 첫 요청을 올려 주세요."));
  $("[data-req-hidden]").replaceChildren(...hidden.map(card));
  $("[data-req-hidden-sec]").hidden = !(isAdmin && hidden.length);
}

$("[data-req-cats]").addEventListener("click", (e) => {
  const p = e.target.closest("[data-cat]"); if (!p) return;
  cat = p.dataset.cat;
  document.querySelectorAll("[data-req-cats] [data-cat]").forEach((x) => x.setAttribute("aria-pressed", x === p ? "true" : "false"));
  render();
});
$("[data-req-sort]").addEventListener("change", render);

/* 요청 쓰기: 앱 이름(30자)·분류·필요한 기능(한 줄에 하나, 5개까지, 한 줄 60자) */
$("[data-req-new]").addEventListener("click", () => {
  const title = h("input", { class: "ss-input", id: "rq-title", maxlength: "30", placeholder: "예: 모둠 발표 타이머", autocomplete: "off" });
  const catSel = h("select", { class: "ss-select", id: "rq-cat" }, h("option", { value: "", text: "고르기" }), Object.entries(CATS).map(([k, v]) => h("option", { value: k, text: v })));
  const feats = h("textarea", { class: "ss-textarea", id: "rq-feats", maxlength: "320", placeholder: "한 줄에 하나씩 (5개까지)\n예: 모둠마다 발표 시간 따로 재기\n예: 끝나기 30초 전 알림" });
  const msg = h("p", { class: "ss-alert ss-alert--error", role: "alert", hidden: true });
  const say = (t) => { msg.textContent = t; msg.hidden = !t; };
  const send = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "요청 올리기" });
  const m = openModal({
    title: "앱 요청하기",
    body: [h("div", { class: "ss-req__form" },
      h("div", {}, h("label", { class: "ss-label", for: "rq-title", text: "앱 이름" }), title),
      h("div", {}, h("label", { class: "ss-label", for: "rq-cat", text: "분류" }), catSel),
      h("div", {}, h("label", { class: "ss-label", for: "rq-feats", text: "필요한 기능" }), feats,
        h("p", { class: "ss-hint", text: "비슷한 요청이 이미 있으면 새로 쓰기보다 그 요청을 추천해 주세요." })),
      msg)],
    foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close() }), send],
  });
  title.focus();
  send.addEventListener("click", async () => {
    const t = title.value.trim();
    const fs = feats.value.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!t) { say("앱 이름을 적어 주세요."); title.focus(); return; }
    if (!catSel.value) { say("분류를 골라 주세요."); catSel.focus(); return; }
    if (!fs.length) { say("필요한 기능을 한 줄 이상 적어 주세요."); feats.focus(); return; }
    if (fs.length > 5) { say("필요한 기능은 5개까지 적을 수 있어요."); feats.focus(); return; }
    if (fs.some((f) => f.length > 60)) { say("기능 한 줄은 60자까지 적어 주세요."); feats.focus(); return; }
    say(""); send.disabled = true;
    const { error } = await hub.sb.rpc("app_request_create", { p_title: t, p_category: catSel.value, p_features: fs });
    send.disabled = false;
    if (error) { say(errText(error, "요청을 올리지 못했어요. 잠시 뒤에 다시 해 주세요.")); return; }
    m.close(); toast("요청을 올렸어요. 내 추천 1개가 먼저 들어가요"); load();
  });
});

load();
