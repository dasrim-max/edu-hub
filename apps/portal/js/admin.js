// 관리자(관리자만 들어온다): 앱 등록(목록 + 고르기한 앱 고치기, 첫 화면 사진 올리기, 한 번에 저장) + 교사 목록(정상 ↔ 정지).
// 앱 이름·설명은 관리자가 입력한 글이라 textContent/입력 값으로만 넣는다.
import { initHub } from "/shared/index.js";
import { CATEGORIES, categoryName } from "/shared/config.js";
import { APP_STYLES, isAppStyle } from "/shared/app-styles.js";
import { h } from "/shared/ui.js";
import { APP_SETTINGS, cleanSettings } from "/shared/app-settings.js";
import { MSG_PER_DEVICE_MIN, PLAN_LIMITS, quotaLevel, quotaLimits } from "/shared/quota.js";
import { fillThumb, fillTopbar, iconColor, iconEl, iconText, safeUrl, shotUrl } from "/js/lib.js";

const $ = (s, r = document) => r.querySelector(s);
const hub = await initHub({ admin: true });
fillTopbar(hub);

const STYLES = APP_STYLES;   // 스타일 목록은 /shared/app-styles.js 한 곳
const COLORS = ["노랑", "민트", "분홍", "하늘", "보라", "주황", "연두", "장미", "모래", "물색"];

/* ───── 앱 등록: 왼쪽 앱 목록 + 오른쪽 고르기한 앱 고치기 ─────
   고친 내용은 앱마다 기억해 두었다가(목록에 "바뀜") 저장을 누르면 한꺼번에 저장한다.
   첫 화면 사진: PC에서 고르기 · 끌어 놓기 · 캡처 후 Ctrl+V → 세로 3:4(600×800) 칸 가운데에 사진 전체가 보이게(자르지 않고) 맞춰 두었다가 저장할 때 app-shots 보관함에 올린다. */
const BUCKET = "app-shots";
const SHOT_W = 600, SHOT_H = 800, SHOT_MAX = 1024 * 1024;
const listEl = $("[data-apps]"), editor = $("[data-editor]"), drop = $("[data-shot-drop]"), saveBtn = $("[data-save-apps]");
const F = Object.fromEntries([...editor.querySelectorAll("[data-f]")].map((el) => [el.dataset.f, el]));
F.color.replaceChildren(new Option("자동", ""), ...COLORS.map((n, k) => new Option(n, String(k + 1))));
F.category.replaceChildren(...CATEGORIES.map(([k, l]) => new Option(l, k)));
F.style_code.replaceChildren(new Option("기본(쌤허브)", ""), ...STYLES.map(([k, n]) => new Option(`STYLE-${k} ${n}`, k)));

let rows = [];      // { app(원래 값, 새 앱은 null), isNew, v(지금 값), original, blob(새 사진), local(새 사진 미리보기 주소), item }
let cur = null;     // 지금 고치는 row

function rowFor(app) {
  const a = app || { slug: "", name: "", url: "", icon: "", shot: null, color: null, category: "learning", style_code: null,
    sort_order: Math.max(0, ...rows.map((r) => r.v.sort_order)) + 10, description: "", is_active: true, show_activities: false,
    min_verify: rows.some((r) => r.v.min_verify !== undefined) ? "none" : undefined,
    class_entry: rows.some((r) => r.v.class_entry !== undefined) ? false : undefined,
    nick_entry: rows.some((r) => r.v.nick_entry !== undefined) ? false : undefined,
    join_bg: rows.some((r) => r.v.join_bg !== undefined) ? null : undefined };
  const v = { slug: a.slug, name: a.name, url: a.url, icon: a.icon || null, shot: a.shot || null, color: a.color ?? null, category: a.category || "learning",
    style_code: a.style_code || null, sort_order: a.sort_order ?? 0, description: a.description || null, is_active: !!a.is_active, show_activities: a.show_activities !== false };
  // 학생 확인 최소 수준(DB 변경 뒤에 생기는 칸): 칸이 있는 DB 에서만 저장한다
  if (a.min_verify !== undefined) v.min_verify = a.min_verify === "picture" ? "picture" : "none";
  // 학급으로 입장 허용(DB 변경 20261216205936_class_entry 뒤에 생기는 칸): 칸이 있는 DB 에서만 저장한다
  if (a.class_entry !== undefined) v.class_entry = a.class_entry === true;
  // 별명으로 입장 허용(DB 변경 20261218150318_nick_entry 뒤에 생기는 칸)
  if (a.nick_entry !== undefined) v.nick_entry = a.nick_entry === true;
  // 학생 입장 배경 그림(DB 변경 20261219142025_apps_join_bg 뒤에 생기는 칸)
  if (a.join_bg !== undefined) v.join_bg = a.join_bg || null;
  const r = { app, isNew: !app, v, original: JSON.stringify(v), blob: null, local: null, item: null };
  r.dirty = () => r.isNew || !!r.blob || JSON.stringify(r.v) !== r.original;
  return r;
}

/* 목록 한 줄 */
function paintItem(r) {
  const v = r.v, badges = [];
  if (r.isNew) badges.push(h("span", { class: "ss-badge", text: "새 앱" }));
  else if (r.dirty()) badges.push(h("span", { class: "ss-badge", text: "바뀜" }));
  if (!r.local && !shotUrl(v)) badges.push(h("span", { class: "ss-badge", text: "사진 없음" }));
  badges.push(h("span", { class: "ss-badge " + (v.is_active ? "ss-badge--on" : "ss-badge--off"), text: v.is_active ? "보임" : "숨김" }));
  const btn = r.item || (r.item = h("button", { class: "ss-applist__item", type: "button", onclick: () => select(r, { scroll: true }) }));
  btn.setAttribute("aria-current", String(r === cur));
  btn.replaceChildren(iconEl(v, { size: "sm" }),
    h("span", { class: "ss-applist__text" }, h("b", { text: v.name || "(이름 없음)" }), h("small", { text: `${v.url || "주소 없음"} · ${categoryName(v.category)}` })),
    h("span", { class: "ss-applist__badges" }, badges));
}
function renderList() {
  rows.forEach(paintItem);
  listEl.replaceChildren(...(rows.length ? rows.map((r) => r.item) : [h("div", { class: "ss-empty" }, h("b", { text: "등록된 앱이 없어요" }), h("span", { text: "+ 새 앱으로 추가해 주세요." }))]));
  $("[data-app-count]").textContent = rows.length ? `${rows.length}개` : "";
}

/* 오른쪽 고치기 */
function paintShot() {
  const prev = $("[data-shot-prev]");
  if (cur.local) { prev.classList.remove("ss-thumb--empty"); prev.replaceChildren(h("img", { src: cur.local, alt: "" })); }
  else fillThumb(prev, cur.v);
  F.shot.placeholder = cur.blob ? "새 사진 · 저장하면 올라가요" : "/my-app/shot.png";
}
function paintHead() {
  const icon = $("[data-ed-icon]");
  icon.setAttribute("data-c", iconColor(cur.v)); icon.textContent = iconText(cur.v);
  $("[data-ed-title]").textContent = cur.v.name || (cur.isNew ? "새 앱" : cur.v.slug);
  $("[data-ed-dirty]").hidden = !cur.dirty();
}
function select(r, { scroll = false } = {}) {
  if (r !== cur) { $("[data-ed-error]").hidden = true; $("[data-emoji-pick]").hidden = true; $('[data-f="icon"]').setAttribute("aria-expanded", "false"); }
  cur = r; editor.hidden = false;
  const v = r.v, colorNo = /^([1-9]|10)$/.test(String(v.color ?? "")) ? String(v.color) : "";
  for (const k of ["name", "slug", "url", "icon", "shot", "description"]) F[k].value = v[k] ?? "";
  // 목록에서 지운 스타일 번호를 쓰는 앱: 그 번호를 그대로 보여 준다(앱에서는 기본 스타일로 보임). 다른 번호를 고르면 사라진다
  F.style_code.querySelector("[data-gone]")?.remove();
  if (v.style_code && !isAppStyle(v.style_code)) F.style_code.append(h("option", { value: v.style_code, "data-gone": "", text: `${v.style_code} (지운 스타일 · 지금은 기본으로 보여요)` }));
  F.color.value = colorNo; F.category.value = v.category; F.style_code.value = v.style_code || ""; F.sort_order.value = v.sort_order;
  F.is_active.checked = v.is_active; F.show_activities.checked = v.show_activities;
  F.min_verify.value = v.min_verify || "none"; F.min_verify.disabled = v.min_verify === undefined;
  F.class_entry.checked = v.class_entry === true; F.class_entry.disabled = v.class_entry === undefined;
  F.nick_entry.checked = v.nick_entry === true; F.nick_entry.disabled = v.nick_entry === undefined;
  F.join_bg.value = v.join_bg ?? ""; F.join_bg.disabled = v.join_bg === undefined;
  F.slug.readOnly = !r.isNew;
  paintShot(); paintHead(); rows.forEach(paintItem);
  if (scroll && matchMedia("(max-width: 1000px)").matches) editor.scrollIntoView({ behavior: "smooth", block: "start" });
}
function readForm() {
  const v = cur.v, a = cur.app;
  Object.assign(v, {
    name: F.name.value.trim(), url: F.url.value.trim(), icon: F.icon.value.trim() || null,
    // 예전에 숫자가 아닌 색 값으로 넣은 앱은 고치지 않으면 그대로 둔다
    color: F.color.value || (cur.isNew || /^([1-9]|10)$/.test(String(a?.color ?? "")) ? null : a.color),
    category: F.category.value, style_code: F.style_code.value || null, sort_order: Number(F.sort_order.value) || 0,
    description: F.description.value.trim() || null, is_active: F.is_active.checked, show_activities: F.show_activities.checked,
  });
  if (v.min_verify !== undefined) v.min_verify = F.min_verify.value === "picture" ? "picture" : "none";
  if (v.class_entry !== undefined) v.class_entry = F.class_entry.checked;
  if (v.nick_entry !== undefined) v.nick_entry = F.nick_entry.checked;
  if (v.join_bg !== undefined) v.join_bg = F.join_bg.value.trim() || null;
  if (cur.isNew) v.slug = F.slug.value.trim().toLowerCase();
  // 주소 칸을 직접 고치면 넣어 둔 새 사진 대신 그 주소를 쓴다
  const typed = F.shot.value.trim() || null;
  if (typed !== v.shot) { v.shot = typed; if (typed) dropBlob(); }
}
editor.addEventListener("input", (e) => { if (!cur || e.target.type === "file") return; readForm(); paintShot(); paintHead(); paintItem(cur); });
editor.addEventListener("change", (e) => { if (!cur || e.target.type === "file") return; readForm(); paintShot(); paintHead(); paintItem(cur); });

$("[data-ed-revert]").addEventListener("click", () => {
  if (!cur) return;
  if (cur.isNew) { rows = rows.filter((r) => r !== cur); cur = null; editor.hidden = true; renderList(); if (rows[0]) select(rows[0]); return; }
  dropBlob(); Object.assign(cur.v, JSON.parse(cur.original)); select(cur);
  SSUI.toast("이 앱의 고친 내용을 되돌렸어요");
});
/* 아이콘 이모지 고르기: 아이콘 칸을 누르면 이모지 판이 열리고, 고르면 칸에 들어간다(직접 입력도 그대로 됨) */
const EMOJI_GROUPS = [
  ["학습", ["📌", "📝", "🗒️", "📚", "📖", "📒", "✏️", "🖊️", "🖍️", "📐", "📏", "🧮", "🔤", "🔢", "➕", "❓", "✅", "💡", "🧠", "🎓"]],
  ["과학·자연", ["🔬", "🧪", "🧲", "🔭", "🌦️", "🌤️", "⛅", "🌧️", "❄️", "🌈", "🌍", "🗺️", "🌋", "🌱", "🌳", "🌸", "🐾", "🐶", "🐱", "🦋"]],
  ["미디어·예술", ["🎙️", "📺", "🎬", "📷", "🎥", "📻", "🎨", "🖼️", "🎵", "🎹", "🥁", "🎸", "🎤", "🎭", "📰", "✂️"]],
  ["놀이·게임", ["🧩", "🎲", "🎯", "🏆", "🥇", "⭐", "🌟", "🎮", "🃏", "🎳", "⚽", "🏀", "🚀", "🎉", "🎈", "🍀"]],
  ["학급·소통", ["🏫", "👥", "🙋", "💬", "🗳️", "📊", "📈", "📋", "📅", "⏰", "🔔", "📢", "❤️", "👍", "🤝", "🗂️"]],
];
const pick = $("[data-emoji-pick]"), grid = $("[data-emoji-grid]");
const markPick = () => grid.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.e || "") === F.icon.value.trim())));
const setPick = (open) => { pick.hidden = !open; F.icon.setAttribute("aria-expanded", String(open)); if (open) markPick(); };
grid.replaceChildren(
  ...EMOJI_GROUPS.map(([title, list]) => h("div", { class: "ss-stack" },
    h("p", { class: "ss-hint", text: title }),
    h("div", { class: "ss-emoji" }, list.map((e) => h("button", { type: "button", "data-e": e, "aria-label": `아이콘 ${e}`, text: e }))))),
  h("div", { class: "ss-emoji" }, h("button", { type: "button", class: "ss-emoji__none", "data-e": "", "aria-label": "아이콘 비우기", text: "비우기" })));
F.icon.addEventListener("click", () => setPick(true));
F.icon.addEventListener("focus", () => setPick(true));
F.icon.addEventListener("keydown", (e) => { if (e.key === "Escape") setPick(false); if (e.key === "ArrowDown" && !pick.hidden) { e.preventDefault(); grid.querySelector("button")?.focus(); } });
grid.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-e]");
  if (!b || !cur) return;
  F.icon.value = b.dataset.e;
  F.icon.dispatchEvent(new Event("input", { bubbles: true }));   // 고친 내용으로 기억(바뀜 표시)
  setPick(false);
});
pick.addEventListener("keydown", (e) => { if (e.key === "Escape") { setPick(false); F.icon.focus(); setPick(false); } });
// 판 바깥을 누르면 닫기
document.addEventListener("pointerdown", (e) => { if (!pick.hidden && !pick.contains(e.target) && e.target !== F.icon) setPick(false); });

$("[data-add-row]").addEventListener("click", () => {
  const r = rowFor(null); rows.push(r); renderList(); select(r, { scroll: true }); F.name.focus();
});

/* 첫 화면 사진 넣기 */
function dropBlob() { if (cur?.local) URL.revokeObjectURL(cur.local); if (cur) { cur.blob = null; cur.local = null; } }
const canvasBlob = (c, type, q) => new Promise((ok) => c.toBlob(ok, type, q));
/** 사진 전체의 평균 색(맞추고 남는 자리를 채울 색) */
function avgColor(bmp) {
  const t = document.createElement("canvas"); t.width = t.height = 1;
  const g = t.getContext("2d"); g.drawImage(bmp, 0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${gr}, ${b})`;
}
async function toShotBlob(file) {
  const bmp = await createImageBitmap(file);
  const c = document.createElement("canvas"); c.width = SHOT_W; c.height = SHOT_H;
  // 칸에 맞춤: 사진 전체가 보이게 줄이거나 늘려 가운데에 둔다(자르지 않음). 남는 자리는 사진의 평균 색으로 채운다
  const s = Math.min(SHOT_W / bmp.width, SHOT_H / bmp.height), w = bmp.width * s, hh = bmp.height * s;
  const g = c.getContext("2d");
  let bg = "#fff"; try { bg = avgColor(bmp); } catch { /* 색을 못 읽으면 흰색 */ }
  g.fillStyle = bg; g.fillRect(0, 0, SHOT_W, SHOT_H);
  g.drawImage(bmp, (SHOT_W - w) / 2, (SHOT_H - hh) / 2, w, hh);
  bmp.close?.();
  for (const q of [0.85, 0.7, 0.55]) {
    let b = await canvasBlob(c, "image/webp", q);
    if (!b || b.type !== "image/webp") b = await canvasBlob(c, "image/jpeg", q);   // webp 를 못 만드는 브라우저
    if (b && b.size <= SHOT_MAX) return b;
  }
  throw new Error("too_big");
}
async function takeShot(file) {
  if (!cur) { SSUI.toast("먼저 왼쪽에서 앱을 골라 주세요"); return; }
  if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { SSUI.toast("그림 파일(PNG·JPG·WEBP)만 넣을 수 있어요"); return; }
  const r = cur;
  try {
    const blob = await toShotBlob(file);
    if (r.local) URL.revokeObjectURL(r.local);
    r.blob = blob; r.local = URL.createObjectURL(blob);
    if (r === cur) { F.shot.value = ""; paintShot(); paintHead(); }
    paintItem(r);
    SSUI.toast("사진을 넣었어요. 저장하면 앱 카드에 보여요");
  } catch (e) {
    console.error("shot:", e?.message || e);
    SSUI.toast("사진을 읽지 못했어요. 다른 사진으로 해 보세요.");
  }
}
$("[data-shot-file]").addEventListener("change", (e) => { takeShot(e.target.files[0]); e.target.value = ""; });
$("[data-shot-clear]").addEventListener("click", () => { if (!cur) return; dropBlob(); F.shot.value = ""; readForm(); paintShot(); paintHead(); paintItem(cur); });
drop.addEventListener("click", (e) => { if (!e.target.closest("button, label, input")) drop.focus(); });
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("is-over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("is-over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("is-over"); takeShot(e.dataTransfer.files[0]); });
// 캡처한 그림은 화면 어디서 붙여넣어도 지금 고르기한 앱의 사진으로 넣는다(글자 붙여넣기는 그대로)
document.addEventListener("paste", (e) => {
  const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
  if (!file || editor.hidden) return;
  e.preventDefault(); takeShot(file);
});

/* 저장 */
// 저장 전에 확인: 문제가 있으면 { msg, field }. 아이콘은 비워도 된다(앱 카드는 첫 화면 사진, 없으면 이름 첫 글자)
const check = (v) => !/^[a-z0-9][a-z0-9-]{0,39}$/.test(v.slug) ? { field: "slug", msg: `slug "${v.slug}": 영문 소문자·숫자·하이픈만 쓸 수 있어요.` }
  : !v.name ? { field: "name", msg: "이름을 채워 주세요." }
  : safeUrl(v.url) !== v.url ? { field: "url", msg: `${v.name}: 주소는 /경로 또는 https:// 로 시작해야 해요.` }
  : v.shot && safeUrl(v.shot) !== v.shot ? { field: "shot", msg: `${v.name}: 첫 화면 사진 주소는 /경로 또는 https:// 로 시작해야 해요.` }
  : v.join_bg && safeUrl(v.join_bg) !== v.join_bg ? { field: "join_bg", msg: `${v.name}: 입장 배경 그림 주소는 /경로 또는 https:// 로 시작해야 해요.` } : null;
// 저장하지 못한 이유는 고치는 칸 위에 남긴다(토스트는 금방 사라져 놓치기 쉬움)
const edError = $("[data-ed-error]");
function showSaveError(msg, field) {
  edError.textContent = msg; edError.hidden = false;
  SSUI.toast(msg);
  (field && F[field] ? F[field] : edError).focus?.();
}
const bucketPath = (url) => {
  const base = hub.sb.storage.from(BUCKET).getPublicUrl("").data.publicUrl;
  return typeof url === "string" && url.startsWith(base) ? decodeURIComponent(url.slice(base.length)) : null;
};
saveBtn.addEventListener("click", async () => {
  if (cur) readForm();
  const changed = rows.filter((r) => r.dirty());
  if (!changed.length) { SSUI.toast("바뀐 내용이 없어요"); return; }
  for (const r of changed) { const bad = check(r.v); if (bad) { select(r); showSaveError(bad.msg, bad.field); return; } }
  edError.hidden = true;
  saveBtn.disabled = true; saveBtn.textContent = "저장하는 중…";
  const keep = cur?.v.slug;
  try {
    for (const r of changed) {
      const v = { ...r.v }, oldPath = bucketPath(r.app?.shot);
      if (r.blob) {
        const path = `${v.slug}/${Date.now()}.${r.blob.type === "image/webp" ? "webp" : "jpg"}`;
        const up = await hub.sb.storage.from(BUCKET).upload(path, r.blob, { contentType: r.blob.type, cacheControl: "31536000" });
        if (up.error) throw Object.assign(new Error(`${v.name}: 사진을 올리지 못했어요.`), { cause: up.error });
        v.shot = hub.sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }
      // 고친 줄을 돌려받아 실제로 저장됐는지 확인한다(권한 등으로 0줄이면 서버는 오류 없이 넘어가므로)
      const res = r.isNew ? await hub.sb.from("apps").insert(v).select("slug") : await hub.sb.from("apps").update((({ slug, ...rest }) => rest)(v)).eq("slug", r.app.slug).select("slug");
      if (res.error) throw Object.assign(new Error(res.error.code === "23505" ? `slug "${v.slug}" 앱이 이미 있어요.` : `${v.name} 저장하지 못했어요: ${res.error.message}`), { cause: res.error, row: r });
      if (!res.data?.length) throw Object.assign(new Error(`${v.name} 저장되지 않았어요. 관리자 계정으로 다시 로그인한 뒤 저장해 주세요.`), { row: r });
      // 바꾸거나 뺀 예전 사진(보관함에 있던 것)은 지운다. 못 지워도 화면에는 영향 없음
      if (oldPath && v.shot !== r.app.shot) hub.sb.storage.from(BUCKET).remove([oldPath]).then(({ error }) => error && console.warn("old shot:", error.message));
    }
    SSUI.toast("저장했어요. 교사 홈 앱 목록에 바로 반영돼요");
    await loadApps(keep);
  } catch (e) {
    console.error("apps save:", e?.cause?.message || e?.message || e);
    if (e?.row && e.row !== cur) select(e.row);
    showSaveError(e?.message || "저장하지 못했어요. 다시 시도해 주세요.");
  } finally {
    saveBtn.disabled = false; saveBtn.textContent = "저장";
  }
});
addEventListener("beforeunload", (e) => { if (rows.some((r) => r.dirty())) e.preventDefault(); });

async function loadApps(keepSlug) {
  const { data, error } = await hub.sb.from("apps").select("*").order("sort_order").order("name");
  if (error) { listEl.replaceChildren(h("div", { class: "ss-panel__body" }, h("div", { class: "ss-alert ss-alert--error", text: "앱 목록을 불러오지 못했어요. 새로고침해 주세요." }))); return; }
  rows.forEach((r) => r.local && URL.revokeObjectURL(r.local));
  rows = data.map(rowFor); cur = null;
  renderList();
  const pick = rows.find((r) => r.v.slug === keepSlug) || rows[0];
  if (pick) select(pick); else editor.hidden = true;
}

/* ───── 교사 목록: 정상 ↔ 정지(자기 자신·관리자·미인증은 바꿀 수 없음) ───── */
const VERIFIED_BY = { korea_code: "공무원 메일", goedu_code: "학교 메일", gokr_code: "공무원 메일", google_code: "구글 메일", email_code: "일반 메일" };
let teachers = [], exempt = new Set();   // exempt: 사용량 한도 제외 교사(관리자는 늘)
async function setStatus(t, next) {
  const { error } = await hub.sb.rpc("admin_set_teacher_status", { target: t.id, new_status: next });
  if (error) { SSUI.toast("바꾸지 못했어요. 다시 시도해 주세요."); return false; }
  t.teacher_status = next; renderTeachers(); return true;
}
function renderTeachers() {
  $("[data-teachers]").replaceChildren(...teachers.map((t) => {
    const me = t.id === hub.user.id, can = !me && t.role !== "admin" && t.teacher_status !== "unverified";
    const on = t.teacher_status === "verified";
    const badge = t.teacher_status === "unverified" ? h("span", { class: "ss-badge", text: "미인증" })
      : h("span", { class: `ss-badge ${on ? "ss-badge--on" : "ss-badge--off"}`, text: on ? "정상" : "정지" });
    const btn = can && h("button", { class: "ss-btn ss-btn--sm" + (on ? "" : " ss-btn--yellow"), type: "button", text: on ? "정지" : "정상으로", onclick: async () => {
      const next = on ? "suspended" : "verified", who = t.display_name || t.email || "이 교사";
      if (await setStatus(t, next)) SSUI.toast(`${who} 선생님을 ${on ? "정지했어요" : "정상으로 바꿨어요"}`, { action: "되돌리기", onAction: () => setStatus(t, on ? "verified" : "suspended") });
    } });
    const ex = t.role === "admin" ? h("span", { class: "ss-badge ss-badge--on", text: "늘 제외(관리자)" })
      : t.teacher_status === "unverified" ? h("span", { class: "ss-hint", text: "-" })
      : h("label", { class: "ss-check" }, h("input", { type: "checkbox", checked: exempt.has(t.id), "aria-label": `${t.display_name || t.email || "이 교사"} 사용량 한도 제외`,
          onchange: async (e) => {
            const on = e.target.checked, who = t.display_name || t.email || "이 교사";
            const { error } = await hub.sb.rpc("admin_set_quota_exempt", { p_teacher: t.id, p_on: on });
            if (error) { e.target.checked = !on; SSUI.toast("바꾸지 못했어요. 사용량 한도 기능이 켜졌는지 확인해 주세요."); return; }
            on ? exempt.add(t.id) : exempt.delete(t.id);
            SSUI.toast(on ? `${who} 선생님은 사용량 한도와 상관없이 계속 쓸 수 있어요` : `${who} 선생님도 앱 사용량 한도를 따라요`);
          } }), h("span", { text: "한도 제외" }));
    return h("tr", {},
      h("td", { text: (t.display_name || "(이름 없음)") + (t.role === "admin" ? " · 관리자" : "") + (me ? " (나)" : "") }),
      h("td", { text: t.email || "-" }),
      h("td", { text: VERIFIED_BY[t.verified_by] || t.verified_by || "-" }),
      h("td", {}, badge, " ", btn || ""),
      h("td", {}, ex),
      h("td", { text: String(t.student_count) }),
      h("td", { text: new Date(t.created_at).toLocaleDateString("ko-KR") }));
  }));
  $("[data-teacher-count]").textContent = `총 ${teachers.length}명 · 정상 ${teachers.filter((t) => t.teacher_status === "verified").length}명`;
}
async function loadTeachers() {
  const [{ data, error }, ex] = await Promise.all([hub.sb.rpc("admin_list_teachers"), hub.sb.rpc("admin_quota_exempt_ids")]);
  exempt = new Set(ex.error ? [] : (ex.data || []).map((r) => (typeof r === "string" ? r : Object.values(r)[0])));
  if (error) { $("[data-teachers]").replaceChildren(h("tr", {}, h("td", { colspan: 7 }, h("div", { class: "ss-alert ss-alert--error", text: "교사 목록을 불러오지 못했어요. 새로고침해 주세요." })))); return; }
  teachers = data; renderTeachers();
}

/* 교사 인증 메일 종류: 관리자가 고른 값을 DB(portal_settings)에 저장하고, 인증코드 발송 함수가 그 값을 읽는다 */
const kindBoxes = [...document.querySelectorAll("[data-kind]")], kindsErr = $("[data-kinds-error]"), kindsBadge = $("[data-kinds-badge]");
const kindsSay = (t) => { kindsErr.textContent = t; kindsErr.hidden = !t; };
const kindsValue = () => kindBoxes.filter((b) => b.checked).map((b) => b.dataset.kind).join(",");
function paintKinds(value) {
  // 저장값이 없으면 기본(공무원·학교 메일만)이 적용되므로 공무원·학교 칸만 체크해 보여 준다
  const on = new Set(value ? String(value).split(",").map((v) => v.trim()) : ["official"]);
  kindBoxes.forEach((b) => { b.checked = b.dataset.kind === "official" || on.has(b.dataset.kind); });
  kindsBadge.hidden = false;
  kindsBadge.textContent = value ? "저장됨" : "아직 저장 안 함 · 기본값(공무원·학교 메일만)";
}
async function loadKinds() {
  const { data, error } = await hub.sb.rpc("teacher_mail_kinds");
  if (error) { kindsSay("메일 종류 설정을 불러오지 못했어요. 설정 기능이 아직 켜지지 않았을 수 있어요(DB 변경 적용 필요)."); return; }
  kindsSay(""); paintKinds(data);
}
$("[data-save-kinds]").addEventListener("click", async (e) => {
  const btn = e.currentTarget; btn.disabled = true; kindsSay("");
  const { data, error } = await hub.sb.rpc("admin_set_teacher_mail_kinds", { p_kinds: kindsValue() });
  btn.disabled = false;
  if (error) { kindsSay("저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요."); return; }
  paintKinds(data); SSUI.toast("메일 종류를 저장했어요. 새로 인증하는 교사부터 적용돼요");
});

/* 학생 확인 방식 기본값(portal_settings.student_verify_default, 없으면 비밀 그림) */
const verifyErr = $("[data-verify-error]"), verifyBadge = $("[data-verify-badge]");
const verifySay = (t) => { verifyErr.textContent = t; verifyErr.hidden = !t; };
function paintVerify(v) {
  document.querySelectorAll('[name="verify-default"]').forEach((r) => { r.checked = r.value === v; });
  verifyBadge.hidden = false; verifyBadge.textContent = v === "none" ? "확인 없음" : "비밀 그림";
}
async function loadVerify() {
  const { data, error } = await hub.sb.rpc("student_verify_default");
  if (error) { verifySay("설정을 불러오지 못했어요. 설정 기능이 아직 켜지지 않았을 수 있어요(DB 변경 적용 필요)."); return; }
  verifySay(""); paintVerify(data);
}
$("[data-save-verify]").addEventListener("click", async (e) => {
  const btn = e.currentTarget, v = document.querySelector('[name="verify-default"]:checked')?.value;
  if (!v) return;
  btn.disabled = true; verifySay("");
  const { data, error } = await hub.sb.rpc("admin_set_student_verify_default", { p_level: v });
  btn.disabled = false;
  if (error) { verifySay("저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요."); return; }
  paintVerify(data); SSUI.toast("학생 확인 방식 기본값을 저장했어요. 다음 입장부터 적용돼요");
});

/* 할 일 콩이 Windows 받기 링크(kongi_releases): 버전마다 쌓임. 콩이 메모 PC 안내 화면이 가장 높은 버전을 받기 단추로 보여 준다 */
const kongiErr = $("[data-kongi-error]"), kongiBadge = $("[data-kongi-badge]"), kongiList = $("[data-kongi-list]");
const kongiSay = (t) => { kongiErr.textContent = t; kongiErr.hidden = !t; };
const KONGI_ERR = { bad_version: "버전은 0.5.2 처럼 숫자와 점으로 적어 주세요.", bad_url: "링크는 https://github.com/… 또는 https://raw.githubusercontent.com/… 주소만 넣을 수 있어요." };
const kongiMsg = (error) => KONGI_ERR[Object.keys(KONGI_ERR).find((k) => String(error?.message || "").includes(k))] || "저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
async function loadKongi() {
  const { data, error } = await hub.sb.rpc("kongi_releases");
  if (error) {
    kongiList.replaceChildren(h("tr", {}, h("td", { colspan: 5 }, h("div", { class: "ss-alert ss-alert--error", text: "받기 링크를 불러오지 못했어요. 설정 기능이 아직 켜지지 않았을 수 있어요(DB 변경 적용 필요)." }))));
    return;
  }
  kongiBadge.hidden = false;
  kongiBadge.textContent = data.length ? `최신 ${data[0].version}` : "아직 없음";
  if (!data.length) { kongiList.replaceChildren(h("tr", {}, h("td", { colspan: 5, class: "ss-hint", text: "아직 넣은 버전이 없어요. 위에 버전과 링크를 넣고 저장하세요." }))); return; }
  kongiList.replaceChildren(...data.map((r, i) => {
    const del = h("button", { class: "ss-btn ss-btn--sm ss-btn--danger", type: "button", text: "지우기" });
    del.onclick = async () => {
      const { ask } = await import("/shared/dialog.js");
      if (!(await ask({ title: `${r.version} 링크를 지울까요?`, text: "콩이 메모 화면의 받기·지난 버전 목록에서 빠져요. GitHub 의 파일은 그대로예요.", ok: "지우기", danger: true }))) return;
      del.disabled = true;
      const { error: e } = await hub.sb.rpc("admin_delete_kongi_release", { p_id: r.id });
      if (e) { del.disabled = false; kongiSay("지우지 못했어요. 잠시 뒤에 다시 시도해 주세요."); return; }
      SSUI.toast(`${r.version} 링크를 지웠어요`); loadKongi();
    };
    const edit = h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "고치기" });
    edit.onclick = () => { $("[data-kongi-ver]").value = r.version; $("[data-kongi-url]").value = r.url; $("[data-kongi-note]").value = r.note || ""; $("[data-kongi-url]").focus(); };
    return h("tr", {},
      h("td", {}, h("b", { text: r.version }), i === 0 ? h("span", { class: "ss-badge ss-badge--on", text: "최신" }) : null),
      h("td", {}, h("a", { href: safeUrl(r.url), target: "_blank", rel: "noopener", text: r.url.length > 60 ? r.url.slice(0, 57) + "…" : r.url })),
      h("td", { text: r.note || "" }),
      h("td", { text: new Date(r.created_at).toLocaleDateString("ko-KR") }),
      h("td", {}, edit, " ", del));
  }));
}
$("[data-save-kongi]").addEventListener("click", async (e) => {
  const btn = e.currentTarget, ver = $("[data-kongi-ver]").value.trim(), url = $("[data-kongi-url]").value.trim(), note = $("[data-kongi-note]").value.trim();
  if (!ver || !url) { kongiSay("버전과 링크를 모두 넣어 주세요."); return; }
  btn.disabled = true; kongiSay("");
  const { error } = await hub.sb.rpc("admin_save_kongi_release", { p_version: ver, p_url: url, p_note: note });
  btn.disabled = false;
  if (error) { kongiSay(kongiMsg(error)); return; }
  ["[data-kongi-ver]", "[data-kongi-url]", "[data-kongi-note]"].forEach((s) => { $(s).value = ""; });
  SSUI.toast(`${ver.replace(/^[vV]/, "")} 링크를 저장했어요`); loadKongi();
});

/* 앱 사용량 한도(apps.quota_*·paused, admin_app_usage, supabase_plan). 계산은 /shared/quota.js(시험 있음) */
const qList = $("[data-quota-list]"), qTot = $("[data-quota-tot]"), qOver = $("[data-quota-over]"), qErr = $("[data-quota-error]");
const qSay = (t) => { qErr.textContent = t; qErr.hidden = !t; };
const qNum = (x) => Math.round(Number(x) || 0).toLocaleString("ko-KR");
let qApps = [], qUse = new Map(), qPlan = "free";
function qMeter(used, limit) {
  return h("meter", { class: "ss-meter", min: 0, max: 100, low: 80, high: 99.9, optimum: 0, value: limit ? Math.min(100, (used / limit) * 100) : 0,
    "aria-label": limit ? `${Math.round((used / limit) * 100)}%` : "한도 없음" });
}
function paintQuota() {
  const P = PLAN_LIMITS[qPlan], now = new Date();
  $("[data-quota-month]").textContent = `· ${now.getFullYear()}년 ${now.getMonth() + 1}월`;
  document.querySelectorAll('[name="quota-plan"]').forEach((r) => { r.checked = r.value === qPlan; });
  let usedCalls = 0, usedTrial = 0, limCalls = 0, limMsgs = 0;
  for (const a of qApps) {
    const u = qUse.get(a.slug) || {}, L = quotaLimits(a);
    usedCalls += Number(u.calls || 0) + Number(u.exempt_calls || 0); usedTrial += Number(u.trial_dev_min || 0); limCalls += L.calls; limMsgs += L.trial * MSG_PER_DEVICE_MIN;
  }
  const box = (title, used, lim, cap, unit) => h("div", { class: "ss-quota-tot__box" },
    h("small", { text: title }), h("b", { text: `${qNum(used)} / ${qNum(cap)}${unit}` }), qMeter(used, cap),
    h("small", { text: `앱 한도를 모두 더하면 ${qNum(lim)}${unit} (${P.name} 요금제 한도의 ${Math.round((lim / cap) * 100)}%)` }));
  qTot.replaceChildren(box("서버 함수 · 이번 달 전체", usedCalls, limCalls, P.calls, "번"), box("실시간 메시지 · 체험판 몫", usedTrial * MSG_PER_DEVICE_MIN, limMsgs, P.msgs, "개"));
  qOver.hidden = limCalls <= P.calls && limMsgs <= P.msgs;
  qOver.textContent = `앱 한도를 모두 더한 값이 ${P.name} 요금제 한도를 넘어요. 모든 앱이 한도까지 쓰면 다른 앱도 멈출 수 있어요. 한도를 줄이거나 Pro 요금제로 바꾸세요.`;
  if (!qApps.length) { qList.replaceChildren(h("tr", {}, h("td", { colspan: 7, text: "등록된 앱이 없어요." }))); return; }
  qList.replaceChildren(...qApps.map((a) => {
    const u = qUse.get(a.slug) || {}, L = quotaLimits(a), calls = Number(u.calls || 0), trial = Number(u.trial_dev_min || 0), exCalls = Number(u.exempt_calls || 0);
    const lvl = a.paused ? "멈춤" : !L.calls && !a.quota_min ? "한도 없음" : quotaLevel(calls, L.calls) === "over" ? "다 씀 · 막힘" : `${L.calls ? Math.round((calls / L.calls) * 100) : 0}%`;
    const num = (name, val, min, max, label) => h("input", { class: "ss-input ss-input--num", type: "number", inputmode: "numeric", name, min, max, value: val ?? "", placeholder: name === "students" || name === "minutes" ? "–" : "", "aria-label": `${a.name} ${label}` });
    const students = num("students", a.quota_students, 1, 100000, "학생 수"), minutes = num("minutes", a.quota_minutes, 1, 10000, "한 달 분");
    const share = num("share", a.trial_share, 0, 100, "체험판 몫 %"), rate = num("rate", a.quota_rate, 1, 120, "1학생·분 호출 수");
    const paused = h("input", { type: "checkbox", checked: a.paused, "aria-label": `${a.name} 멈추기` });
    const save = h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "저장", onclick: async () => {
      const n = students.value === "" ? null : Number(students.value), m = minutes.value === "" ? null : Number(minutes.value);
      if ((n == null) !== (m == null)) { qSay(`${a.name}: 학생 수와 분을 둘 다 넣거나 둘 다 비워 주세요(비우면 한도 없음).`); return; }
      save.disabled = true; qSay("");
      const row = { quota_students: n, quota_minutes: m, trial_share: Number(share.value) || 0, quota_rate: Number(rate.value) || 20, paused: paused.checked };
      const { error } = await hub.sb.from("apps").update(row).eq("slug", a.slug);
      save.disabled = false;
      if (error) { qSay("저장하지 못했어요. 숫자 범위(학생 1~100000, 분 1~10000, 체험판 0~100%, 1학생·분 1~120)를 확인해 주세요."); return; }
      Object.assign(a, row, { quota_min: n && m ? n * m : null }); paintQuota(); SSUI.toast(`${a.name} 사용량 한도를 저장했어요`);
    } });
    return h("tr", {},
      h("td", {}, h("b", { text: a.name }), h("br"), h("small", { class: "ss-hint", text: a.slug })),
      h("td", { class: "ss-quota-use" }, h("span", { text: L.calls ? `${qNum(calls)} / ${qNum(L.calls)}번` : `${qNum(calls)}번` }), qMeter(calls, L.calls),
        L.trial ? h("small", { class: "ss-hint", text: `체험판 ${qNum(trial)} / ${qNum(L.trial)} 기기·분` }) : null,
        exCalls ? h("small", { class: "ss-hint", text: `한도 제외 교사 ${qNum(exCalls)}번(따로 셈)` }) : null, h("span", { class: "ss-badge", text: lvl })),
      h("td", {}, h("span", { class: "ss-quota-lim" }, students, h("span", { text: "명 ×" }), minutes, h("span", { text: "분" }))),
      h("td", {}, h("span", { class: "ss-quota-lim" }, share, h("span", { text: "%" }))),
      h("td", {}, h("span", { class: "ss-quota-lim" }, rate, h("span", { text: "번" }))),
      h("td", {}, h("label", { class: "ss-check" }, paused, h("span", { text: "멈춤" }))),
      h("td", {}, save));
  }));
}
async function loadQuota() {
  const [apps, use, plan] = await Promise.all([
    hub.sb.from("apps").select("slug, name, quota_students, quota_minutes, quota_min, quota_rate, trial_share, paused").order("name"),
    hub.sb.rpc("admin_app_usage"), hub.sb.rpc("supabase_plan")]);
  if (apps.error || use.error) {
    qList.replaceChildren(h("tr", {}, h("td", { colspan: 7 }, h("div", { class: "ss-alert ss-alert--error", text: "사용량을 불러오지 못했어요. 사용량 한도 기능이 아직 켜지지 않았을 수 있어요(DB 변경 적용 필요)." }))));
    return;
  }
  qApps = apps.data || []; qUse = new Map((use.data || []).map((r) => [r.app_slug, r])); qPlan = plan.data === "pro" ? "pro" : "free";
  paintQuota();
}
document.querySelectorAll('[name="quota-plan"]').forEach((r) => r.addEventListener("change", async () => {
  const { error } = await hub.sb.rpc("admin_set_plan", { p_plan: r.value });
  if (error) { qSay("요금제를 저장하지 못했어요."); return; }
  qPlan = r.value; paintQuota(); SSUI.toast(`${PLAN_LIMITS[qPlan].name} 요금제 기준으로 볼게요`);
}));

/* 앱 설정값(apps.settings, 칸 정의 /shared/app-settings.js) */
const asBox = $("[data-appset]"), asErr = $("[data-appset-error]");
async function loadAppSettings() {
  const slugs = Object.keys(APP_SETTINGS);
  const { data, error } = await hub.sb.from("apps").select("slug, name, settings").in("slug", slugs);
  if (error) { asBox.replaceChildren(h("div", { class: "ss-alert ss-alert--error", text: "앱 설정을 불러오지 못했어요. 앱 설정 기능이 아직 켜지지 않았을 수 있어요(DB 변경 적용 필요)." })); return; }
  const rows = slugs.map((s) => data.find((r) => r.slug === s)).filter(Boolean);
  if (!rows.length) { asBox.replaceChildren(h("div", { class: "ss-empty" }, h("b", { text: "바꿀 수 있는 앱 설정이 없어요" }))); return; }
  asBox.replaceChildren(...rows.map((a) => {
    const def = APP_SETTINGS[a.slug], cur = a.settings || {};
    const inputs = def.fields.map((f) => h("input", { class: "ss-input ss-input--num", type: "number", inputmode: "decimal", min: f.min, max: f.max, step: f.step || "any",
      value: cur[f.key] ?? "", placeholder: String(f.def), "data-key": f.key, "aria-label": `${a.name} ${f.label}` }));
    const save = h("button", { class: "ss-btn ss-btn--sm ss-btn--main", type: "button", text: "저장", onclick: async () => {
      asErr.hidden = true;
      const r = cleanSettings(a.slug, Object.fromEntries(inputs.map((i) => [i.dataset.key, i.value])));
      if (!r.ok) { asErr.textContent = `${a.name} — ${r.errors.map((e) => e.msg).join(" / ")}`; asErr.hidden = false; return; }
      save.disabled = true;
      const { error: er } = await hub.sb.from("apps").update({ settings: r.value }).eq("slug", a.slug);
      save.disabled = false;
      if (er) { asErr.textContent = "저장하지 못했어요. 다시 해 주세요."; asErr.hidden = false; return; }
      a.settings = r.value; SSUI.toast(`${a.name} 설정을 저장했어요(1분 안에 반영)`);
    } });
    return h("div", { class: "ss-appset" },
      h("div", { class: "ss-appset__head" }, h("b", { text: a.name }), h("small", { class: "ss-hint", text: a.slug })),
      def.note ? h("p", { class: "ss-hint", text: def.note }) : null,
      h("div", { class: "ss-appset__grid" }, def.fields.map((f, i) => h("label", { class: "ss-appset__row" },
        h("span", { text: f.label }), inputs[i], h("small", { class: "ss-hint", text: `기본 ${f.def} · ${f.min}~${f.max}` })))),
      h("div", { class: "ss-sets-bar" },
        h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "모두 기본값으로", onclick: () => inputs.forEach((i) => { i.value = ""; }) }),
        h("span", { class: "ss-sets-sp" }), save));
  }));
}

/* 문제 꾸러미 저작권 알림(admin_quiz_reports, admin_quiz_set_unshare, admin_quiz_report_clear) */
const qrList = $("[data-qreports]");
const QR_VIS = { private: "나만", school: "우리 학교", public: "쌤허브 전체" };
async function loadQReports() {
  const { data, error } = await hub.sb.rpc("admin_quiz_reports");
  const row1 = (kid) => h("tr", {}, h("td", { colspan: 6 }, kid));
  if (error) { qrList.replaceChildren(row1(h("div", { class: "ss-alert ss-alert--error", text: "알림을 불러오지 못했어요. 문제 꾸러미 기능이 아직 켜지지 않았을 수 있어요(DB 변경 적용 필요)." }))); return; }
  if (!data?.length) { qrList.replaceChildren(row1(h("div", { class: "ss-empty" }, h("b", { text: "알림이 없어요" })))); return; }
  const act = (label, fn, cls = "") => h("button", { class: `ss-btn ss-btn--sm${cls}`, type: "button", text: label, onclick: async (e) => {
    e.currentTarget.disabled = true;
    const { error: er } = await fn();
    if (er) { SSUI.toast("처리하지 못했어요. 다시 해 주세요."); e.currentTarget.disabled = false; return; }
    loadQReports();
  } });
  qrList.replaceChildren(...data.map((r) => h("tr", {},
    h("td", { text: r.title }), h("td", { text: r.author }), h("td", { text: QR_VIS[r.visibility] || r.visibility }),
    h("td", { text: `${r.reports}건 · ${new Date(r.last_at).toLocaleDateString("ko-KR")}` }),
    h("td", { text: (r.reasons || []).slice(0, 3).join(" / ") || "–" }),
    h("td", { class: "ss-cell-acts" },
      r.visibility !== "private" ? act("공개 내리기", () => hub.sb.rpc("admin_quiz_set_unshare", { p_id: r.set_id }), " ss-btn--danger") : null,
      act("알림 지우기", () => hub.sb.rpc("admin_quiz_report_clear", { p_id: r.set_id }))))));
}

await Promise.all([loadApps(), loadTeachers(), loadKinds(), loadVerify(), loadKongi(), loadQuota(), loadQReports(), loadAppSettings()]);
