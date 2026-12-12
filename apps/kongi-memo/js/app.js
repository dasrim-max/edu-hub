// 콩이 메모 — 폰에서 한 줄 적으면 PC 할 일 콩이에 들어간다(폰 메모함) + 동기화를 켰으면 내 할 일 보기·완료 체크.
// 설계: tools/kongi/폰메모함-동기화-설계.md · 서버 규칙: docs/콩이-동기화-서버.md
//
//  화면 두 가지(주소 ?view=phone|pc 로 바꿀 수 있음)
//   - PC(넓은 화면): 폰 연결 QR(주소 …/kongi-memo/#k=<열쇠>) + 연결된 기기. 쌤허브 로그인(initHub).
//   - 폰: 처음 한 번 QR 로 열쇠를 받고 쌤허브 로그인 → 기기 출입증. 그 뒤로는 로그인 없이(아이콘으로 열기).
//  서버에는 잠근 글만 간다(열쇠는 기기에만, js/kcrypto.js). 열쇠·출입증·받은 글은 이 기기에만 저장(/shared/local.js).
import { local } from "/shared/local.js";
import { h } from "/shared/ui.js";
import { ask, openModal, emptyBox, errorBox, loadingBox } from "/shared/dialog.js";
import { call, SyncError } from "./api.js";
import { seal, open as unseal, aadItem, AAD_INBOX, isKeyText } from "./kcrypto.js";
import { quickTodo } from "./quick.mjs";

export const APP_SLUG = "kongi-memo";
export const APP_VERSION = "1.1";   // v1.0 2026-12-12 처음(폰 메모함 + 내 할 일 보기·완료 체크) · v1.1 PC 화면 맨 위 "휴대폰·태블릿에서 적는 앱" 안내

const store = local(APP_SLUG);
const $ = (s) => document.querySelector(s);
const show = (name) => document.querySelectorAll("[data-view]").forEach((v) => { v.hidden = v.dataset.view !== name; });
const toast = (t) => window.SSUI?.toast?.(t);
const WDN = "일월화수목금토";
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayGap = (v) => { const [y, m, d] = v.split("-").map(Number); const t = new Date(); return Math.round((new Date(y, m - 1, d) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); };
const CAT_NAME = { me: "개인", school: "학교", class: "학급" };

// ---- 열쇠: QR 주소의 # 뒤(서버로 가지 않음) → 이 기기에 보관하고 주소에서는 지운다 ----
{
  const m = location.hash.match(/(?:^#|&)k=([A-Za-z0-9_-]{43})(?:&|$)/);
  if (m) {
    store.set("key", m[1]);
    history.replaceState(null, "", location.pathname + location.search);
  }
}
const keyText = () => { const k = store.get("key"); return isKeyText(k) ? k : null; };

const params = new URLSearchParams(location.search);
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const MODE = params.get("view") === "pc" ? "pc" : params.get("view") === "phone" ? "phone"
  : (standalone || matchMedia("(max-width: 720px)").matches || matchMedia("(pointer: coarse) and (max-width: 1100px)").matches) ? "phone" : "pc";
document.documentElement.dataset.kmMode = MODE;

/* ===================================================================== 공통: 시작 */
function fatal(msg) { $("[data-km-fatal]").textContent = msg; show("fatal"); }
$("[data-km-reload]").addEventListener("click", () => location.reload());

if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* 저장이 안 되어도 화면은 그대로 */ });
}


/* ===================================================================== PC: 폰 연결 QR */
async function bootPc() {
  const { initHub } = await import("/shared/index.js");
  const hub = await initHub({ appSlug: APP_SLUG, appVersion: APP_VERSION, appHome: "./" });
  const jwt = async () => (await hub.sb.auth.getSession()).data.session?.access_token || "";
  show("pc");

  const box = $("[data-km-qr]"), forget = $("[data-km-forget]");
  const k = keyText();
  if (k) {
    box.replaceChildren(loadingBox("QR 을 만드는 중이에요"));
    try {
      const { qrSvg } = await import("/shared/invite.js");
      const svg = await qrSvg(`${location.origin}/kongi-memo/#k=${k}`, "콩이 메모 폰 연결 QR");
      svg.classList.add("km-qr");
      box.replaceChildren(svg);
    } catch {
      box.replaceChildren(errorBox("QR 을 만들지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.", () => location.reload()));
    }
    forget.hidden = false;
    forget.onclick = async () => {
      if (!(await ask({ title: "이 브라우저의 열쇠를 지울까요?", text: "이 PC 브라우저에서만 지워져요. 다시 QR 을 보려면 PC 콩이에서 [폰 연결]을 누르세요.", ok: "지우기", danger: true }))) return;
      store.remove("key"); location.reload();
    };
  } else {
    $("[data-km-qr-note]").hidden = true;
    $("[data-km-qr-sub]").hidden = true;
    box.replaceChildren(emptyBox("PC 콩이에서 [폰 연결]을 눌러 주세요",
      "폰 연결 QR 에는 잠금 열쇠가 들어가요. 열쇠는 PC 콩이에만 있어서, 콩이 설정 → 폰 · 동기화 → [폰 연결]을 누르면 이 화면이 열쇠와 함께 열려요."));
  }

  const devBox = $("[data-km-devices]");
  async function loadDevices() {
    devBox.replaceChildren(loadingBox("연결된 기기를 불러오는 중이에요"));
    let list;
    try { list = (await call(await jwt(), { action: "devices" })).devices; }
    catch (e) { devBox.replaceChildren(errorBox(e.message, loadDevices)); return; }
    if (!list.length) { devBox.replaceChildren(emptyBox("연결된 기기가 없어요", "PC 콩이에서 [쌤허브 연결]을 누르거나, 폰으로 위 QR 을 찍으면 여기에 보여요.")); return; }
    const ul = h("ul", { class: "km-devs" });
    for (const d of list) {
      const btn = h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "끊기" });
      btn.onclick = async () => {
        if (!(await ask({ title: `'${d.name}' 연결을 끊을까요?`, text: "그 기기는 바로 동기화·폰 메모를 쓸 수 없어요. 기기에 있는 할 일은 그대로 남아요. 다시 쓰려면 다시 연결하세요.", ok: "연결 끊기", danger: true }))) return;
        btn.disabled = true;
        try { await call(await jwt(), { action: "revoke", device_id: d.id }); toast("연결을 끊었어요"); loadDevices(); }
        catch (e) { btn.disabled = false; toast(e.message); }
      };
      ul.append(h("li", { class: "km-dev" },
        h("span", { class: "ss-badge km-dev__kind", text: d.kind === "phone" ? "폰" : "PC" }),
        h("span", { class: "km-dev__name", text: d.name }),
        h("span", { class: "km-dev__seen", text: `마지막 사용 ${new Date(d.last_seen).toLocaleDateString("ko-KR")}` }),
        btn));
    }
    devBox.replaceChildren(ul);
  }
  loadDevices();
}

/* ===================================================================== 폰: 연결 */
function phoneName() {
  const ua = navigator.userAgent;
  return /iPhone/.test(ua) ? "아이폰" : /iPad/.test(ua) || isIOS ? "아이패드" : /Android/.test(ua) ? (/Mobile/.test(ua) ? "안드로이드 폰" : "안드로이드 태블릿") : "폰";
}

function showConnect(kind, err = "") {
  show("connect");
  $("[data-km-menu]").hidden = true;
  const title = $("[data-km-connect-title]"), text = $("[data-km-connect-text]"), steps = $("[data-km-connect-steps]"), login = $("[data-km-login]"), e = $("[data-km-connect-error]");
  e.textContent = err; e.hidden = !err;
  steps.hidden = login.hidden = true;
  if (kind === "noKey") {
    title.textContent = "PC 의 QR 을 찍어 주세요";
    text.textContent = "콩이 메모는 잠가서 보내요. 잠금 열쇠는 PC 콩이에 있어서, 처음 한 번 PC 화면의 QR 을 찍어야 해요.";
    steps.hidden = false;
  } else {
    title.textContent = "이 폰을 연결할까요?";
    text.textContent = "처음 한 번만 쌤허브(카카오)로 로그인하면, 다음부터는 로그인 없이 바로 적을 수 있어요. 교사 인증을 마친 계정만 쓸 수 있어요.";
    login.hidden = false;
  }
}

async function bootPhone() {
  setupInstall();
  if (store.get("token")) return startPhone();
  if (!keyText()) return showConnect("noKey");
  // 열쇠가 있으면 로그인 상태를 본다: 로그인돼 있으면 바로 이 폰 출입증 받기
  const { getAuthState, requireTeacher } = await import("/shared/index.js");
  const st = await getAuthState();
  if (st.status === "signed_out") {
    showConnect("login");
    $("[data-km-login]").onclick = () => { $("[data-km-login]").disabled = true; requireTeacher(); };   // 로그인 화면으로 갔다가 이 주소로 돌아온다
    return;
  }
  const ok = await requireTeacher();   // 동의·교사 인증이 남았으면 그 화면으로(끝나면 이 주소로 돌아옴)
  show("loading");
  try {
    const r = await call(ok.session.access_token, { action: "device_register", kind: "phone", name: phoneName() });
    store.set("token", r.token);
    store.set("device", r.device_id);
  } catch (e) {
    showConnect("login", e.message);
    $("[data-km-login]").onclick = () => location.reload();
    return;
  }
  return startPhone();
}

/* ===================================================================== 폰: 넣기 · 내 할 일 */
const S = {
  items: new Map((store.get("items", []) || []).map((x) => [x.id, x])),   // 서버 할 일(잠근 글 그대로)
  cursor: store.get("cursor", null),
  outbox: store.get("outbox", []),     // 보내지 못한 것: { t: "memo", cid, cipher, title, due, time, at } | { t: "item", id, cipher, edited_at, deleted }
  sent: store.get("sent", []),         // 보낸 메모: { id, title, due, time, at, done }
  cat: store.get("cat", "me"),
  opened: new Map(),                   // 잠근 글 → 연 값(이 화면에서만)
  bad: 0,
  busy: false,
  doneOpen: false,
};
const saveS = () => {
  store.set("items", [...S.items.values()]);
  store.set("cursor", S.cursor);
  store.set("outbox", S.outbox);
  store.set("sent", S.sent.slice(0, 50));
};
const token = () => store.get("token");

async function startPhone() {
  show("phone");
  if (!keyText()) { showConnect("noKey", "이 폰에 잠금 열쇠가 없어요. PC 의 QR 을 다시 찍어 주세요."); return; }
  const menu = $("[data-km-menu]");
  menu.hidden = false;
  menu.onclick = openMenu;
  setupForm();
  await render();
  sync();
  addEventListener("online", () => sync());
  let last = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - last > 30_000) { last = Date.now(); sync(); }
  });
}

function onAuthError(e) {
  if (e instanceof SyncError && e.status === 401) {
    store.remove("token"); store.remove("device");
    showConnect(keyText() ? "login" : "noKey", "이 폰의 쌤허브 연결이 끊겼어요. 다시 연결해 주세요.");
    $("[data-km-login]").onclick = () => location.reload();
    return true;
  }
  if (e instanceof SyncError && e.status === 403) { fatal(e.message); return true; }
  return false;
}

/** 모아 둔 것 보내기. 인터넷이 안 되면 그대로 두고 멈춘다 */
async function flush() {
  while (S.outbox.length) {
    const memo = S.outbox.find((x) => x.t === "memo");
    const batch = memo ? [memo] : S.outbox.filter((x) => x.t === "item");
    try {
      if (memo) {
        const r = await call(token(), { action: "inbox_put", cipher: memo.cipher });
        S.sent.unshift({ id: r.id, title: memo.title, due: memo.due, time: memo.time, at: memo.at, done: false });
      } else {
        await call(token(), { action: "push", items: batch.map(({ id, cipher, edited_at, deleted }) => ({ id, cipher, edited_at, deleted })) });
      }
      S.outbox = S.outbox.filter((x) => !batch.includes(x));
      saveS();
    } catch (e) {
      if (onAuthError(e)) return false;
      if (e instanceof SyncError && (e.offline || e.status >= 500 || e.status === 409)) { showPending(e.status === 409 ? e.message : ""); return false; }
      // 서버가 받지 않는 글(형식 오류): 계속 막히지 않게 그 묶음만 버린다
      S.outbox = S.outbox.filter((x) => !batch.includes(x));
      saveS();
      toast(e.message);
    }
  }
  showPending("");
  return true;
}

function showPending(msg) {
  const n = S.outbox.filter((x) => x.t === "memo").length;
  const box = $("[data-km-pending]");
  box.textContent = msg || (n ? `인터넷이 연결되면 보낼게요 · 기다리는 메모 ${n}개` : "");
  box.hidden = !box.textContent;
}

async function sync() {
  if (S.busy || !token()) return;
  S.busy = true;
  try {
    if (!(await flush()) && !navigator.onLine) return;
    let after = null, more = true, guard = 0;
    while (more && guard++ < 20) {
      const r = await call(token(), after ? { action: "pull", after } : { action: "pull", since: S.cursor });
      for (const it of r.items) {
        const cur = S.items.get(it.id);
        if (!cur || cur.edited_at <= it.edited_at) S.items.set(it.id, it);
      }
      more = !!r.more; after = r.cursor;
      if (r.cursor) S.cursor = r.cursor;
    }
    const waiting = S.sent.filter((s) => !s.done).map((s) => s.id).slice(0, 200);
    if (waiting.length) {
      const r = await call(token(), { action: "inbox_status", ids: waiting });
      const still = new Set(r.waiting);
      for (const s of S.sent) if (!s.done && waiting.includes(s.id) && !still.has(s.id)) s.done = true;
    }
    saveS();
  } catch (e) {
    if (onAuthError(e)) return;
    if (!(e instanceof SyncError && e.offline)) toast(e.message);
    showPending(S.outbox.length ? "" : e.offline ? "인터넷에 연결되지 않았어요. 저장해 둔 목록을 보여 드려요." : "");
  } finally {
    S.busy = false;
  }
  await render();
}

/* ----- 한 줄 넣기 ----- */
function fmtWhen(due, time) {
  if (!due) return "";
  const g = dayGap(due), [y, m, d] = due.split("-").map(Number), x = new Date(y, m - 1, d);
  const day = g === 0 ? "오늘" : g === 1 ? "내일" : g === 2 ? "모레" : `${m}/${d}(${WDN[x.getDay()]})`;
  return day + (time ? " " + time : "");
}

function setupForm() {
  const form = $("[data-km-form]"), input = $("[data-km-text]"), preview = $("[data-km-preview]");
  const cats = [...document.querySelectorAll("[data-km-cats] [data-cat]")];
  const paintCat = () => cats.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === S.cat)));
  cats.forEach((b) => { b.onclick = () => { S.cat = b.dataset.cat; store.set("cat", S.cat); paintCat(); }; });
  paintCat();
  const restore = store.draft("line");
  const saved = restore.load();
  if (saved?.value) input.value = saved.value;
  const paint = () => {
    const v = input.value.trim();
    if (!v) { preview.textContent = "날짜·시각을 함께 적으면 알아서 찾아요."; return; }
    const q = quickTodo(v);
    const when = fmtWhen(q.due, q.time);
    preview.textContent = (when ? `일정 ${when}` : "일정 없이") + ` · 이름 "${q.title}"` + (q.place ? ` · 장소 ${q.place}` : "") + (q.pri ? " · 중요" : "");
  };
  input.addEventListener("input", () => { restore.save(input.value); paint(); });
  paint();

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    const k = keyText();
    if (!k) { showConnect("noKey"); return; }
    const q = quickTodo(text);
    const memo = { v: 1, title: q.title, due: q.due, time: q.time, place: q.place, pri: q.pri, cat: S.cat, text, created: Date.now(), from: "phone" };
    const btn = $("[data-km-add]");
    btn.disabled = true;
    try {
      const cipher = await seal(k, memo, AAD_INBOX);
      S.outbox.push({ t: "memo", cid: crypto.randomUUID?.() || String(Date.now()), cipher, title: q.title, due: q.due, time: q.time, at: Date.now() });
      saveS();
      input.value = ""; restore.clear(); paint();
      const ok = await flush();
      toast(ok ? "넣었어요. PC 콩이가 켜지면 들어가요" : "저장해 두었어요. 인터넷이 연결되면 보낼게요");
    } finally {
      btn.disabled = false;
      input.focus();
      render();
    }
  };

  // 말로 넣기(브라우저 받아쓰기). 안 되는 브라우저는 단추를 숨긴다(폰 자판의 마이크를 쓰면 된다)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $("[data-km-mic]");
  if (SR) {
    mic.hidden = false;
    let rec = null;
    mic.onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = "ko-KR"; rec.interimResults = false; rec.maxAlternatives = 1;
      mic.setAttribute("aria-pressed", "true");
      rec.onresult = (e) => { const t = e.results[0]?.[0]?.transcript || ""; input.value = (input.value ? input.value + " " : "") + t.trim(); restore.save(input.value); paint(); };
      rec.onerror = (e) => { if (e.error === "not-allowed") toast("마이크를 쓸 수 없어요. 브라우저 설정에서 마이크를 허용해 주세요."); };
      rec.onend = () => { rec = null; mic.setAttribute("aria-pressed", "false"); input.focus(); };
      try { rec.start(); } catch { rec = null; mic.setAttribute("aria-pressed", "false"); }
    };
  }
}

/* ----- 목록 ----- */
async function openItem(it) {
  if (it.deleted || !it.cipher) return null;
  if (S.opened.has(it.cipher)) return S.opened.get(it.cipher);
  let v = null;
  try { v = await unseal(keyText(), it.cipher, aadItem(it.id)); } catch { v = null; }
  S.opened.set(it.cipher, v);
  return v;
}

async function toggleDone(id, t) {
  const k = keyText(); if (!k) return;
  const now = Date.now();
  const nt = { ...t, done: !t.done, doneAt: now };
  const cipher = await seal(k, nt, aadItem(id));
  S.items.set(id, { id, cipher, edited_at: now, deleted: false });
  S.outbox = S.outbox.filter((x) => !(x.t === "item" && x.id === id));
  S.outbox.push({ t: "item", id, cipher, edited_at: now, deleted: false });
  saveS();
  await render();
  if (!nt.done) toast("다시 할 일로 옮겼어요");
  else window.SSUI?.toast?.("완료했어요", { action: "되돌리기 (5초)", timeout: 5000, onAction: () => toggleDone(id, nt) });
  if (!S.busy) { S.busy = true; try { await flush(); } finally { S.busy = false; } }
}

function row(id, t) {
  const ck = h("button", { class: "km-ck", type: "button", "aria-label": t.done ? `'${t.title}' 다시 할 일로` : `'${t.title}' 완료`, "aria-pressed": String(!!t.done) });
  ck.onclick = () => toggleDone(id, t);
  const meta = [];
  const when = fmtWhen(t.due, t.time);
  if (when) meta.push(h("span", { class: "km-item__when" + (t.due && dayGap(t.due) < 0 && !t.done ? " is-over" : ""), text: when }));
  if (t.place) meta.push(h("span", { text: t.place }));
  if (CAT_NAME[t.cat]) meta.push(h("span", { class: "km-item__cat", text: CAT_NAME[t.cat] }));
  if (t.collect) meta.push(h("span", { class: "km-item__collect", text: "📋 학교 PC 에서 체크" }));
  const steps = Array.isArray(t.steps) && t.steps.length ? `단계 ${t.steps.filter((s) => s.done).length}/${t.steps.length}` : "";
  if (steps) meta.push(h("span", { text: steps }));
  return h("li", { class: "km-item" + (t.done ? " is-done" : "") + (t.pri ? " is-pri" : "") },
    ck,
    h("div", { class: "km-item__body" },
      h("span", { class: "km-item__title", text: t.title || "(이름 없음)" }),
      meta.length ? h("span", { class: "km-item__meta" }, meta) : null));
}

async function render() {
  const list = $("[data-km-list]");
  if (!list) return;
  const open = [];
  S.bad = 0;
  for (const it of S.items.values()) {
    if (it.deleted) continue;
    const t = await openItem(it);
    if (!t) { S.bad++; continue; }
    open.push([it.id, t]);
  }
  const out = [];
  if (S.bad) out.push(h("div", { class: "ss-alert ss-alert--warn", role: "status", text: `열쇠가 맞지 않는 할 일 ${S.bad}개를 열지 못했어요. PC 의 QR 을 다시 찍어 주세요.` }));

  const pending = S.outbox.filter((x) => x.t === "memo");
  const synced = open.length > 0;
  // 보낸 메모(동기화를 껐으면 전부, 켰으면 아직 PC 로 가는 중인 것만)
  const sentShow = [
    ...pending.map((m) => ({ title: m.title, due: m.due, time: m.time, state: "wait" })),
    ...S.sent.filter((s) => !synced || !s.done).slice(0, 30).map((s) => ({ ...s, state: s.done ? "in" : "sent" })),
  ];
  if (sentShow.length) {
    const ul = h("ul", { class: "km-sent" });
    for (const s of sentShow) {
      const when = fmtWhen(s.due, s.time);
      ul.append(h("li", { class: "km-sent__item" },
        h("span", { class: "km-sent__title", text: s.title + (when ? ` · ${when}` : "") }),
        h("span", { class: "ss-badge" + (s.state === "in" ? " ss-badge--on" : ""), text: s.state === "in" ? "PC 에 들어감 ✓" : s.state === "sent" ? "PC 로 가는 중" : "보내기 대기" })));
    }
    out.push(h("section", { class: "km-group" }, h("h2", { class: "km-group__head", text: synced ? "PC 로 가는 중" : "보낸 메모" }), ul));
  }

  if (synced) {
    const todo = open.filter(([, t]) => !t.done && !t.info);
    const byDue = (a, b) => ((a[1].due || "9") + (a[1].time || "99")).localeCompare((b[1].due || "9") + (b[1].time || "99"));
    const groups = [
      ["지난 일정", todo.filter(([, t]) => t.due && dayGap(t.due) < 0).sort(byDue)],
      ["오늘", todo.filter(([, t]) => t.due && dayGap(t.due) === 0).sort(byDue)],
      ["곧", todo.filter(([, t]) => t.due && dayGap(t.due) >= 1 && dayGap(t.due) <= 7).sort(byDue)],
      ["나중", todo.filter(([, t]) => t.due && dayGap(t.due) > 7).sort(byDue)],
      ["미정", todo.filter(([, t]) => !t.due)],
    ];
    for (const [name, items] of groups) {
      if (!items.length) continue;
      out.push(h("section", { class: "km-group" },
        h("h2", { class: "km-group__head" }, name + " ", h("span", { class: "km-group__n", text: String(items.length) })),
        h("ul", { class: "km-items" }, items.map(([id, t]) => row(id, t)))));
    }
    if (!todo.length) out.push(emptyBox("남은 할 일이 없어요", "모두 끝냈어요. 새 할 일은 위 칸에 한 줄 적어 넣으세요."));
    const done = open.filter(([, t]) => t.done).sort((a, b) => (b[1].doneAt || 0) - (a[1].doneAt || 0));
    if (done.length) {
      const tg = h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", "aria-expanded": String(S.doneOpen), text: S.doneOpen ? "접기" : "보기" });
      tg.onclick = () => { S.doneOpen = !S.doneOpen; render(); };
      out.push(h("section", { class: "km-group" },
        h("h2", { class: "km-group__head" }, "완료 ", h("span", { class: "km-group__n", text: String(done.length) }), tg),
        S.doneOpen ? h("ul", { class: "km-items" }, done.slice(0, 30).map(([id, t]) => row(id, t))) : null));
    }
  } else if (!sentShow.length) {
    out.push(emptyBox("아직 적은 메모가 없어요", "위 칸에 한 줄 적고 [넣기]를 누르면 PC 할 일 콩이에 들어가요. PC 콩이에서 동기화를 켜면 여기에서 내 할 일도 볼 수 있어요."));
  }
  list.replaceChildren(...out);
  showPending("");
}

/* ----- ⋯ 메뉴: 이 폰 연결 정보 ----- */
function openMenu() {
  const again = h("button", { class: "ss-btn", type: "button", text: "지금 다시 받기" });
  const off = h("button", { class: "ss-btn ss-btn--danger", type: "button", text: "이 폰 연결 끊기" });
  const howto = isIOS && !standalone ? h("button", { class: "ss-btn ss-btn--ghost", type: "button", text: "홈 화면에 추가하는 방법" }) : null;
  const m = openModal({
    title: "이 폰 연결",
    body: [
      h("p", { class: "ss-modal__text", text: `${phoneName()} · 쌤허브에 연결됨. 적은 메모와 할 일은 잠가서 보내요(쌤허브 운영자도 읽을 수 없어요).` }),
      h("div", { class: "km-menu" }, again, howto, off),
    ],
  });
  again.onclick = () => { m.close(); S.cursor = null; sync(); };
  if (howto) howto.onclick = () => { m.close(); iosTip(); };
  off.onclick = async () => {
    m.close();
    if (!(await ask({ title: "이 폰 연결을 끊을까요?", text: "이 폰에 저장된 열쇠·목록을 지워요. PC 의 할 일은 그대로 남아요. 다시 쓰려면 PC 의 QR 을 다시 찍으세요.", ok: "연결 끊기", danger: true }))) return;
    const dev = store.get("device");
    try { if (dev) await call(token(), { action: "revoke", device_id: dev }); } catch { /* 인터넷이 안 되어도 이 폰에서는 지운다(PC 에서 끊을 수 있음) */ }
    for (const k of ["token", "device", "key", "items", "cursor", "outbox", "sent"]) store.remove(k);
    location.replace(location.pathname);
  };
}

/* ===================================================================== 웹앱 설치 */
function setupInstall() {
  const btn = $("[data-km-install]");
  const ready = () => { if (window.__kmInstall && !standalone) btn.hidden = false; };
  document.addEventListener("km:installable", ready);
  ready();
  btn.onclick = async () => {
    const e = window.__kmInstall; if (!e) return;
    e.prompt();
    try { await e.userChoice; } catch { /* 무시 */ }
    window.__kmInstall = null; btn.hidden = true;
  };
  addEventListener("appinstalled", () => { btn.hidden = true; toast("설치했어요. 다음부터 아이콘으로 여세요"); });
  if (isIOS && !standalone) {
    const ios = $("[data-km-ios]");
    ios.hidden = false;
    ios.onclick = iosTip;
    if (!store.get("ios-tip")) { store.set("ios-tip", 1); setTimeout(iosTip, 600); }
  }
}

/** 아이폰: 애플이 단추 설치를 막아 두어 공유 → 홈 화면에 추가를 그림으로 안내(한 번 자동, 그 뒤에는 단추로) */
function iosTip() {
  const step = (n, art, text) => h("li", { class: "km-tip__step" }, h("span", { class: "km-tip__n", text: String(n) }), art, h("span", { class: "km-tip__text", text }));
  const share = h("span", { class: "km-tip__art", "aria-hidden": "true" }, h("span", { class: "km-tip__share" }));
  const add = h("span", { class: "km-tip__art km-tip__art--row", "aria-hidden": "true" }, h("span", { class: "km-tip__plus", text: "+" }), h("span", { text: "홈 화면에 추가" }));
  const ok = h("span", { class: "km-tip__art km-tip__art--row", "aria-hidden": "true" }, h("span", { class: "km-tip__ok", text: "추가" }));
  openModal({
    title: "홈 화면에 추가하면 앱처럼 열려요",
    body: [h("ol", { class: "km-tip" },
      step(1, share, "사파리 아래(아이패드는 위)의 공유 단추를 누르세요."),
      step(2, add, "목록을 올려 '홈 화면에 추가'를 누르세요."),
      step(3, ok, "오른쪽 위 '추가'를 누르면 홈 화면에 콩이 메모 아이콘이 생겨요."))],
  });
}

/* ===================================================================== 시작(맨 끝: 위의 상태·함수가 모두 준비된 뒤) */
(MODE === "pc" ? bootPc() : bootPhone()).catch((e) => {
  console.error(e);
  fatal("콩이 메모를 열지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.");
});
