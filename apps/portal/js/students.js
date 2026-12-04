// 학생 명단(가명 방식, docs/학생-가명-설계.md): 서버에는 학년·반·번호와 학생이 고른 별명만, 실명은 이 컴퓨터의 실명 표(/shared/roster.js)에만.
//  - "번호, 이름" 붙여 넣기·파일 → 번호만 서버로(없는 번호만 새로), 이름은 이 컴퓨터에만. 번호만 만들기(1~N번).
//  - 실명 표 백업 내보내기·불러오기(교사가 정한 비밀번호로 암호화), 이 컴퓨터에서 지우기.
//  - 학생별 실명 고치기(이 컴퓨터만)·[다시 정하기](별명·비밀 그림 지우기)·잠긴 학생 [풀기]·삭제(5초 되돌리기).
//  - 학생 확인 방식(교사 한 명에 하나): 쌤허브 기본값 / 비밀 그림 / 확인 없음.
//  학생 실명·별명은 textContent 로만 넣는다.
import { initHub, openInvite } from "/shared/index.js";
import { qrSvg } from "/shared/invite.js";
import { h } from "/shared/ui.js";
import { ask, openModal } from "/shared/dialog.js";
import { parseCsv, parseNumberRoster } from "/shared/util.js";
import { XLSX_URL } from "/shared/config.js";
import { loadRoster, nameOf, realNameOf, rosterCount, rosterCountIn, rosterPersisted, rosterPurged, yearEndSoon, setNames, removeNames, clearRoster, relinkRoster, exportBackup, importBackup, encodeTabletPayload, TABLET_QR_MINUTES } from "/shared/roster.js";
import { fillTopbar, mountLiveStrip } from "/js/lib.js";

const $ = (s, r = document) => r.querySelector(s);
const MAX = 1000;
const COLS = "id, grade, class_no, number, nickname, has_secret, secret_fails, locked_at";
const hub = await initHub({});
fillTopbar(hub);
mountLiveStrip(hub, openInvite);
await loadRoster(hub.user.id);
// 학년 말 자동 삭제 안내: 2월에는 미리 알리고, 3월에 지웠으면 몇 명을 지웠는지 알린다
$("[data-year-end]").hidden = !yearEndSoon();
if (rosterPurged()) { $("[data-purged]").hidden = false; $("[data-purged]").textContent = `학년 말이 지나 이 컴퓨터의 지난 학년 실명 ${rosterPurged()}명을 지웠어요.`; }

const opts = (sel, from, n, unit) => { sel.replaceChildren(); for (let i = from; i <= n; i++) sel.append(new Option(`${i}${unit}`, i)); };
opts($("#f-grade"), 1, 6, "학년"); opts($("#f-class"), 1, 30, "반"); opts($("#n-to"), 1, 30, "");
$("#n-to").value = "24";
const errText = (e) => e?.message?.includes("student_limit") ? "한 교사당 최대 1,000명까지 저장할 수 있어요."
  : e?.code === "23505" ? "같은 반에 같은 번호가 이미 있어요." : "저장하지 못했어요. 잠시 후 다시 시도해 주세요.";

let all = null, loadError = false, view = { grade: 1, cls: 1 }, editing = null;
const pendingDel = new Map();     // id → 지울 예정(되돌리기 기다리는 중)
const inView = () => (all || []).filter((s) => s.grade === view.grade && s.class_no === view.cls && !pendingDel.has(s.id));

async function load(first = false) {
  if (!all) $("[data-rows]").replaceChildren(h("tr", {}, h("td", { colspan: 5 }, h("div", { class: "ss-skeleton" }))));
  const { data, error } = await hub.sb.from("students").select(COLS).order("grade").order("class_no").order("number");
  loadError = !!error;
  if (!error) {
    all = data.filter((s) => s.number != null);     // 예전(이름) 방식으로 넣은 학생은 이 화면에서 다루지 않는다
    if (await relinkRoster(all)) showRoster();
  }
  if (first && all) {
    // 처음에는 담임 반, 없으면 학생이 있는 첫 반
    const hg = hub.profile.homeroom_grade, hc = hub.profile.homeroom_class, f = all[0];
    view = hg && hc ? { grade: hg, cls: hc } : f ? { grade: f.grade, cls: f.class_no } : { grade: 1, cls: 1 };
    $("#f-grade").value = view.grade; $("#f-class").value = view.cls;
  }
  render();
}

/* ───────── 명단 표 ───────── */
function statusCell(s) {
  if (s.locked_at) return h("span", { class: "ss-badge ss-badge--admin", text: "잠김" });
  if (!s.nickname) return h("span", { class: "ss-badge", text: "아직 안 들어옴" });
  if (!s.has_secret) return h("span", { class: "ss-badge", text: "비밀 그림 아직" });
  return h("span", { class: "ss-badge ss-badge--on", text: "정함" });
}
const btn = (text, attrs) => h("button", { class: "ss-btn ss-btn--sm", type: "button", text, ...attrs });

function render() {
  $("[data-paste-class]").textContent = `${view.grade}학년 ${view.cls}반`;
  const msg = $("[data-list-msg]");
  if (loadError && !all) {
    $("[data-rows]").replaceChildren();
    msg.replaceChildren(h("div", { class: "ss-alert ss-alert--error ss-errbox", role: "alert" }, h("span", { text: "명단을 불러오지 못했어요. 인터넷 연결을 확인해 주세요. " }), btn("다시 시도", { onclick: () => load(true) })));
    msg.hidden = false; return;
  }
  if (!all) return;
  const rows = inView();
  $("[data-rows]").replaceChildren(...rows.map((s) => {
    const real = realNameOf(s);
    const nameCell = editing === s.id
      ? h("td", {}, h("input", { class: "ss-input", "data-edit-input": "", value: real, maxlength: 50, "aria-label": `${s.number}번 실명`, autocomplete: "off" }))
      : h("td", { text: real || "—", class: real ? null : "ss-hint" });
    const acts = editing === s.id
      ? [btn("저장", { class: "ss-btn ss-btn--sm ss-btn--yellow", "data-save": s.id }), " ", btn("취소", { "data-cancel": "" })]
      : [btn("실명", { "data-edit": s.id, "aria-label": `${s.number}번 실명 고치기` }), " ",
         (s.nickname || s.has_secret) ? btn("다시 정하기", { "data-reset": s.id }) : null, " ",
         s.locked_at ? btn("풀기", { class: "ss-btn ss-btn--sm ss-btn--main", "data-unlock": s.id }) : null, " ",
         btn("삭제", { "data-del": s.id, "aria-label": `${s.number}번 삭제` })];
    return h("tr", {}, h("td", { text: `${s.number}번` }), nameCell, h("td", { text: s.nickname || "—" }), h("td", {}, statusCell(s)), h("td", { class: "ss-cell-acts" }, acts));
  }));
  $("[data-shown]").textContent = `${rows.length}명`;
  $("[data-total]").textContent = `전체 ${all.length - pendingDel.size} / ${MAX.toLocaleString()}`;
  msg.hidden = rows.length > 0;
  msg.replaceChildren(h("div", { class: "ss-empty" }, h("b", { text: "이 반에는 학생이 없어요" }), h("span", { text: "왼쪽에서 \"번호, 이름\"을 붙여 넣거나 번호만 만들어 주세요." })));
  $("[data-clear-class]").disabled = rows.length === 0;
  $("[data-edit-input]")?.focus();
}

function showRoster() {
  const n = rosterCount(), here = rosterCountIn(view.grade, view.cls);
  $("[data-roster-on]").hidden = n === 0;
  $("[data-roster-on]").textContent = `이 컴퓨터에 실명 표 있음 · ${n}명` + (n && here !== n ? ` (이 반 ${here}명)` : "");
  $("[data-roster-off]").hidden = n > 0;
  $("[data-roster-temp]").hidden = rosterPersisted();
  $("[data-export]").disabled = n === 0;
  $("[data-roster-clear]").disabled = n === 0;
}
addEventListener("ss:roster", () => { showRoster(); render(); });

const setView = () => { view = { grade: Number($("#f-grade").value), cls: Number($("#f-class").value) }; editing = null; showRoster(); render(); resetPaste(); };
$("#f-grade").addEventListener("change", setView);
$("#f-class").addEventListener("change", setView);
$("[data-reload]").addEventListener("click", () => load());

/* ───────── 표의 단추들 ───────── */
async function saveEdit(id) {
  const s = all.find((x) => x.id === id);
  const name = $("[data-edit-input]").value.normalize("NFC").trim().replace(/\s+/g, " ");
  await setNames([{ id, grade: s.grade, class_no: s.class_no, number: s.number, name }]);
  editing = null; render();
  SSUI.toast(name ? "실명을 고쳤어요(이 컴퓨터만)" : "실명을 지웠어요(이 컴퓨터만)");
}
async function rpc(fn, id, okText) {
  const { error } = await hub.sb.rpc(fn, { p_id: id });
  if (error) { SSUI.toast("저장하지 못했어요. 잠시 후 다시 시도해 주세요."); return; }
  SSUI.toast(okText);
  load();
}
async function reallyDelete(id) {
  pendingDel.delete(id);
  const { error } = await hub.sb.from("students").delete().eq("id", id);
  if (error) { SSUI.toast("삭제하지 못했어요. 새로고침해 주세요."); load(); return; }
  all = all.filter((s) => s.id !== id);
  await removeNames([id]);
  render();
}
function flushDeletes() { for (const [id, t] of pendingDel) { clearTimeout(t); reallyDelete(id); } }
document.addEventListener("visibilitychange", () => { if (document.hidden) flushDeletes(); });
addEventListener("pagehide", flushDeletes);

$("[data-rows]").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const find = (k) => all.find((x) => x.id === b.dataset[k]);
  if (b.hasAttribute("data-edit")) { editing = b.dataset.edit; render(); }
  else if (b.hasAttribute("data-cancel")) { editing = null; render(); }
  else if (b.hasAttribute("data-save")) saveEdit(b.dataset.save);
  else if (b.hasAttribute("data-reset")) {
    const s = find("reset");
    if (await ask({ title: `${nameOf(s)} 학생의 별명과 비밀 그림을 지울까요?`, text: "학생이 다음에 들어올 때 별명과 비밀 그림을 새로 정해요. 친구가 대신 정했을 때 써요. 지금 들어와 있으면 나가져요.", ok: "다시 정하기" })) {
      rpc("reset_student", s.id, `${s.number}번은 다음 입장 때 다시 정해요`);
    }
  }
  else if (b.hasAttribute("data-unlock")) rpc("unlock_student", b.dataset.unlock, "잠금을 풀었어요");
  else if (b.hasAttribute("data-del")) {
    const id = b.dataset.del, s = find("del");
    pendingDel.set(id, setTimeout(() => reallyDelete(id), 5000)); render();
    SSUI.toast(`${nameOf(s)} 학생을 지웠어요`, { action: "되돌리기 (5초)", timeout: 5000, onAction: () => { clearTimeout(pendingDel.get(id)); pendingDel.delete(id); render(); } });
  }
});
$("[data-rows]").addEventListener("keydown", (e) => {
  if (!e.target.hasAttribute("data-edit-input")) return;
  if (e.key === "Enter") $("[data-save]")?.click();
  if (e.key === "Escape") { editing = null; render(); }
});

/* ───────── 이 반 전체 삭제 ───────── */
$("[data-clear-class]").addEventListener("click", async () => {
  const rows = inView();
  if (!(await ask({ title: "이 반 학생을 모두 지울까요?", text: `${view.grade}학년 ${view.cls}반 학생 ${rows.length}명이 모두 지워져요. 지운 번호로는 입장할 수 없고, 앱에 남은 그 학생 기록도 함께 지워질 수 있어요.`, ok: "모두 삭제", danger: true }))) return;
  const { error } = await hub.sb.from("students").delete().eq("grade", view.grade).eq("class_no", view.cls);
  if (error) { SSUI.toast("삭제하지 못했어요. 다시 시도해 주세요."); return; }
  await removeNames(rows.map((s) => s.id));
  all = all.filter((s) => !(s.grade === view.grade && s.class_no === view.cls)); render();
  SSUI.toast("이 반 학생을 모두 지웠어요");
});

/* ───────── 번호·이름 붙여 넣기 ───────── */
let parsed = null;
const pasteBox = $("[data-paste-result]"), pasteGo = $("[data-paste-go]");
function resetPaste() { parsed = null; pasteBox.hidden = true; pasteGo.disabled = true; pasteGo.textContent = "등록"; }
function preview(rows) {
  parsed = parseNumberRoster(rows);
  const have = new Set(inView().map((s) => s.number));
  const fresh = parsed.rows.filter((r) => !have.has(r.number)).length, named = parsed.rows.filter((r) => r.name).length;
  $("[data-paste-summary]").textContent = parsed.rows.length
    ? `${view.grade}학년 ${view.cls}반 · ${parsed.rows.length}명을 읽었어요(새 번호 ${fresh}명, 실명 ${named}명).` + (parsed.duplicates ? ` 겹친 번호 ${parsed.duplicates}개는 뺐어요.` : "")
    : "읽은 학생이 없어요. 한 줄에 \"번호, 이름\"으로 넣어 주세요.";
  const ee = $("[data-paste-errors]");
  ee.hidden = !parsed.errors.length;
  ee.textContent = parsed.errors.length ? `오류 ${parsed.errors.length}건 · ${parsed.errors.slice(0, 5).map((x) => `${x.line}행: ${x.reason}`).join(" / ")}${parsed.errors.length > 5 ? " …" : ""}` : "";
  pasteBox.hidden = false;
  pasteGo.disabled = !parsed.rows.length;
  pasteGo.textContent = parsed.rows.length ? `${parsed.rows.length}명 등록` : "등록";
}
$("#p-text").addEventListener("input", (e) => { $("#p-file").value = ""; e.target.value.trim() ? preview(e.target.value) : resetPaste(); });
$("#p-file").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  $("#p-text").value = "";
  if (f.size > 2_000_000) { resetPaste(); SSUI.toast("파일이 너무 커요(2MB까지)."); return; }
  try {
    if (/\.csv$/i.test(f.name)) preview(parseCsv(await f.text()));
    else { const X = await import(XLSX_URL); const wb = X.read(await f.arrayBuffer()); preview(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" })); }
  } catch { resetPaste(); SSUI.toast("파일을 읽지 못했어요. 엑셀에서 두 열을 복사해 붙여 넣어 주세요."); }
});

/** 이 반에 번호를 만들고(없는 것만) 서버 학생 목록을 돌려준다 */
async function ensureNumbers(numbers) {
  const have = new Set(inView().map((s) => s.number));
  const add = numbers.filter((n) => !have.has(n));
  if ((all.length - pendingDel.size) + add.length > MAX) throw new Error("최대 1,000명을 넘어서 등록할 수 없어요.");
  // 없는 번호만 넣는다. 번호 겹침 규칙은 부분 인덱스(number 가 있을 때만)라 upsert(on conflict)로는 쓸 수 없다.
  // 다른 탭에서 방금 같은 번호를 만들었으면(23505) 목록을 다시 읽고 남은 번호만 한 번 더 넣는다
  const insert = (nums) => hub.sb.from("students").insert(nums.map((number) => ({ teacher_id: hub.user.id, grade: view.grade, class_no: view.cls, number })));
  if (add.length) {
    let { error } = await insert(add);
    if (error?.code === "23505") {
      await load();
      const now = new Set(inView().map((s) => s.number));
      const rest = add.filter((n) => !now.has(n));
      error = rest.length ? (await insert(rest)).error : null;
    }
    if (error) throw new Error(errText(error));
  }
  await load();
  return add.length;
}
$("#paste-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!parsed?.rows.length) return;
  pasteGo.disabled = true;
  try {
    const added = await ensureNumbers(parsed.rows.map((r) => r.number));
    const byNum = new Map(inView().map((s) => [s.number, s]));
    const names = parsed.rows.filter((r) => r.name && byNum.get(r.number)).map((r) => { const s = byNum.get(r.number); return { id: s.id, grade: s.grade, class_no: s.class_no, number: s.number, name: r.name }; });
    const saved = names.length ? await setNames(names) : true;
    SSUI.toast(`번호 ${added}개를 새로 만들고 실명 ${names.length}명을 이 컴퓨터에 저장했어요` + (saved ? "" : " · 이 브라우저는 저장이 막혀 있어 화면을 닫으면 사라져요"));
    $("#p-text").value = ""; $("#p-file").value = ""; resetPaste();
  } catch (err) { SSUI.toast(err.message); pasteGo.disabled = false; }
});
$("#nums-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const to = Number($("#n-to").value);
  try {
    const added = await ensureNumbers(Array.from({ length: to }, (_, i) => i + 1));
    SSUI.toast(added ? `${view.grade}학년 ${view.cls}반에 번호 ${added}개를 만들었어요` : "이미 모두 있는 번호예요");
  } catch (err) { SSUI.toast(err.message); }
});

/* ───────── 실명 표 백업·불러오기·지우기 ───────── */
function pwField(id, label, auto) {
  return h("div", {}, h("label", { class: "ss-label", for: id, text: label }), h("input", { class: "ss-input", id, type: "password", autocomplete: auto, minlength: 4, maxlength: 100 }));
}
$("[data-export]").addEventListener("click", () => {
  const err = h("p", { class: "ss-alert ss-alert--error", role: "alert", hidden: true });
  const go = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "내보내기" });
  const m = openModal({
    title: "실명 표 백업 파일 만들기",
    body: [h("p", { class: "ss-modal__text", text: "백업 파일은 비밀번호로 잠겨요. 다른 컴퓨터에서 불러올 때 이 비밀번호가 필요하고, 잊으면 아무도 열 수 없어요(서버에도 없어요)." }),
      pwField("bk-pw", "비밀번호(4글자 이상)", "new-password"), pwField("bk-pw2", "비밀번호 한 번 더", "new-password"), err],
    foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close() }), go],
  });
  $("#bk-pw").focus();
  go.addEventListener("click", async () => {
    const a = $("#bk-pw").value, b = $("#bk-pw2").value;
    const fail = (t) => { err.textContent = t; err.hidden = false; };
    if (a.length < 4) return fail("비밀번호는 4글자 이상으로 정해 주세요.");
    if (a !== b) return fail("두 비밀번호가 달라요.");
    go.disabled = true;
    try {
      const blob = await exportBackup(a);
      const d = new Date(), pad = (n) => String(n).padStart(2, "0");
      const link = h("a", { href: URL.createObjectURL(blob), download: `ssamhub-roster-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.ssroster` });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      m.close();
      SSUI.toast("백업 파일을 내려받았어요. USB·학교 드라이브 등 안전한 곳에 두세요.");
    } catch (e2) { fail(e2.message); go.disabled = false; }
  });
});
$("[data-import]").addEventListener("click", () => $("#import-file").click());
$("#import-file").addEventListener("change", (e) => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  const err = h("p", { class: "ss-alert ss-alert--error", role: "alert", hidden: true });
  const go = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "불러오기" });
  const m = openModal({
    title: "실명 표 불러오기",
    body: [h("p", { class: "ss-modal__text", text: `${file.name} 을(를) 이 컴퓨터의 실명 표에 더해요. 백업 파일을 만들 때 정한 비밀번호를 넣어 주세요.` }), pwField("im-pw", "비밀번호", "current-password"), err],
    foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close() }), go],
  });
  $("#im-pw").focus();
  $("#im-pw").addEventListener("keydown", (k) => { if (k.key === "Enter") go.click(); });
  go.addEventListener("click", async () => {
    go.disabled = true;
    try {
      const n = await importBackup(file, $("#im-pw").value);
      if (all) await relinkRoster(all);
      m.close(); showRoster(); render();
      SSUI.toast(`실명 ${n}명을 불러왔어요`);
    } catch (e2) { err.textContent = e2.message; err.hidden = false; go.disabled = false; }
  });
});
$("[data-roster-clear]").addEventListener("click", async () => {
  if (!(await ask({ title: "이 컴퓨터에서 실명 표를 지울까요?", text: "서버의 학생 명단(번호·별명)은 그대로예요. 이 컴퓨터에서는 학생이 \"7번 · 파란고래\"처럼 보여요. 다시 보려면 백업 파일을 불러오세요.", ok: "지우기", danger: true }))) return;
  await clearRoster(); showRoster(); render();
  SSUI.toast("이 컴퓨터의 실명 표를 지웠어요");
});

/* ───────── 교실 태블릿에 실명 넣기(설계 11-1) ─────────
 * 이 반 "번호·이름"만 QR 주소의 # 뒤에 담는다(서버로 가지 않음). 반 태블릿이 찍으면 /roster-in.html 이 그 태블릿에 저장한다.
 * QR 은 TABLET_QR_MINUTES 분 동안만 쓸 수 있고, 창을 닫으면 화면에서 사라진다. */
$("[data-tablet-qr]").addEventListener("click", async () => {
  const rows = inView().map((s) => [s.number, realNameOf(s)]).filter(([n, name]) => n && name).sort((a, b) => a[0] - b[0]);
  if (!rows.length) { SSUI.toast(`${view.grade}학년 ${view.cls}반은 이 컴퓨터에 실명이 없어요. 먼저 "번호, 이름"을 넣어 주세요.`); return; }
  const box = h("div", { class: "ss-stack" });
  const left = h("p", { class: "ss-hint" });
  let timer = null;
  async function make() {
    const until = Date.now() + TABLET_QR_MINUTES * 60_000;
    const url = `${location.origin}/roster-in.html#${encodeTabletPayload({ grade: view.grade, class_no: view.cls, rows })}`;
    let qr;
    try { qr = await qrSvg(url, `${view.grade}학년 ${view.cls}반 실명 넣기 QR`); }
    catch {   // 아주 긴 이름(외국어 이름 등)이 많아 QR 한 장에 들어가지 않을 때
      box.replaceChildren(h("div", { class: "ss-alert ss-alert--error", text: "이름이 너무 길어 QR 한 장에 담을 수 없어요. 긴 이름을 줄여(예: 이름만) 다시 해 주세요." }));
      return;
    }
    qr.classList.add("ss-invite__qr--big");
    box.replaceChildren(qr, left);
    const tick = () => {
      const ms = until - Date.now();
      if (ms <= 0) {
        clearInterval(timer);
        box.replaceChildren(h("div", { class: "ss-alert ss-alert--warn", text: "QR 시간이 지났어요. 더 넣을 태블릿이 있으면 다시 만들어 주세요." }),
          h("button", { class: "ss-btn", type: "button", text: "QR 다시 만들기", onclick: make }));
        return;
      }
      left.textContent = `남은 시간 ${Math.floor(ms / 60000)}분 ${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}초 · 다 찍으면 닫아 주세요.`;
    };
    clearInterval(timer); tick(); timer = setInterval(tick, 1000);
  }
  const m = openModal({
    title: `${view.grade}학년 ${view.cls}반 실명을 교실 태블릿에 넣기`,
    body: [
      h("p", { text: `반 태블릿마다 카메라로 이 QR 을 찍으면 그 태블릿의 학생 화면에 친구 이름이 실명으로 보여요(${rows.length}명). 이 반 명단만 들어가고, 서버로는 보내지 않아요.` }),
      box,
      h("p", { class: "ss-hint", text: `QR 은 ${TABLET_QR_MINUTES}분 동안만 쓸 수 있어요. 학생 개인 휴대폰처럼 교실 밖으로 가져가는 기기에는 찍지 마세요. 태블릿의 실명은 학년 말(3월 1일)에 저절로 지워지고, 태블릿에서 직접 지울 수도 있어요.` }),
    ],
    foot: [h("button", { class: "ss-btn ss-btn--main", type: "button", text: "닫기", onclick: () => m.close() })],
    onClose: () => clearInterval(timer),
    wide: true,
  });
  await make();
});
/* ───────── 학생 확인 방식 ───────── */
const LEVEL_TEXT = { picture: "(지금: 비밀 그림)", none: "(지금: 확인 없음)" };
async function loadVerify() {
  const { data: def } = await hub.sb.rpc("student_verify_default");
  $("[data-verify-default]").textContent = LEVEL_TEXT[def] || "";
  const { data: p } = await hub.sb.from("profiles").select("student_verify").eq("id", hub.user.id).maybeSingle();
  const v = p?.student_verify ?? "";
  for (const r of document.querySelectorAll('[name="verify"]')) r.checked = r.value === v;
}
$("#verify-form").addEventListener("change", async (e) => {
  const v = e.target.value || null;
  const { error } = await hub.sb.from("profiles").update({ student_verify: v }).eq("id", hub.user.id);
  if (error) { SSUI.toast("저장하지 못했어요. 잠시 후 다시 시도해 주세요."); loadVerify(); return; }
  SSUI.toast("학생 확인 방식을 바꿨어요. 다음 입장부터 적용돼요.");
});

showRoster();
load(true);
loadVerify().catch(() => { $("[data-verify-default]").textContent = ""; });
