// 학생 명단: 학년·반·이름만(번호·아이디·비밀번호 없음). 한 반씩 보고, 일괄 등록(엑셀·CSV)·한 명 추가·이름 고치기·삭제·반 전체 삭제.
//  - 같은 반에 같은 이름을 한 명씩 추가하면 새 학생 이름 뒤에 B, C… 를 붙인다(먼저 있던 학생 이름은 바꾸지 않는다: 학생이 알고 있는 이름이라서).
//  - 일괄 등록은 이미 있는 학생(같은 학년·반·이름)을 건너뛴다(같은 명단을 다시 올려도 겹치지 않게).
//  - 삭제는 5초 되돌리기 뒤에 실제로 지운다(지우면 그 학생의 응답 기록도 함께 지워지므로 바로 지우지 않는다).
//  학생 이름은 textContent 로만 넣는다.
import { initHub, openInvite } from "/shared/index.js";
import { h } from "/shared/ui.js";
import { normName, parseCsv, rosterFromRows } from "/shared/util.js";
import { XLSX_URL } from "/shared/config.js";
import { fillTopbar, mountLiveStrip } from "/js/lib.js";

const $ = (s, r = document) => r.querySelector(s);
const MAX = 1000;
const hub = await initHub({});
fillTopbar(hub);
mountLiveStrip(hub, openInvite);

const opts = (sel, n, unit) => { sel.replaceChildren(); for (let i = 1; i <= n; i++) sel.append(new Option(`${i}${unit}`, i)); };
opts($("#f-grade"), 6, "학년"); opts($("#f-class"), 30, "반"); opts($("#a-grade"), 6, ""); opts($("#a-class"), 30, "");
const errText = (e) => e?.message?.includes("student_limit") ? "한 교사당 최대 1,000명까지 저장할 수 있어요."
  : e?.code === "23505" ? "같은 학년·반에 같은 이름이 이미 있어요. 이름 뒤에 구분(예: 김민준A)을 붙여 주세요." : "저장하지 못했어요. 잠시 후 다시 시도해 주세요.";

let all = [], view = { grade: 1, cls: 1 }, editing = null;
const pendingDel = new Map();     // id → 지울 예정(되돌리기 기다리는 중)

async function load(first = false) {
  const { data, error } = await hub.sb.from("students").select("id, grade, class_no, name").order("grade").order("class_no").order("name");
  if (error) { $("[data-rows]").replaceChildren(h("tr", {}, h("td", { colspan: 4 }, h("div", { class: "ss-alert ss-alert--error", text: "명단을 불러오지 못했어요. 새로고침해 주세요." })))); return; }
  all = data;
  if (first) {
    // 처음에는 담임 반, 없으면 학생이 있는 첫 반
    const hg = hub.profile.homeroom_grade, hc = hub.profile.homeroom_class;
    const firstCls = all[0];
    view = hg && hc ? { grade: hg, cls: hc } : firstCls ? { grade: firstCls.grade, cls: firstCls.class_no } : { grade: 1, cls: 1 };
    $("#f-grade").value = view.grade; $("#f-class").value = view.cls;
    $("#a-grade").value = view.grade; $("#a-class").value = view.cls;
  }
  render();
}

function render() {
  const rows = all.filter((s) => s.grade === view.grade && s.class_no === view.cls && !pendingDel.has(s.id))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  $("[data-rows]").replaceChildren(...rows.map((s) => {
    if (editing === s.id) {
      const input = h("input", { class: "ss-input", "data-edit-input": "", value: s.name, maxlength: 50, "aria-label": "이름 고치기" });
      return h("tr", {}, h("td", { text: String(s.grade) }), h("td", { text: String(s.class_no) }), h("td", {}, input),
        h("td", {}, h("button", { class: "ss-btn ss-btn--sm ss-btn--yellow", type: "button", "data-save": s.id, text: "저장" }), " ",
          h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-cancel": "", text: "취소" })));
    }
    return h("tr", {}, h("td", { text: String(s.grade) }), h("td", { text: String(s.class_no) }), h("td", { text: s.name }),
      h("td", {}, h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-edit": s.id, text: "수정" }), " ",
        h("button", { class: "ss-btn ss-btn--sm", type: "button", "data-del": s.id, text: "삭제" })));
  }));
  $("[data-shown]").textContent = `${rows.length}명`;
  $("[data-total]").textContent = `전체 ${all.length - pendingDel.size} / ${MAX.toLocaleString()}`;
  $("[data-list-empty]").hidden = rows.length > 0;
  $("[data-clear-class]").disabled = rows.length === 0;
  $("[data-edit-input]")?.focus();
}

$("#f-grade").addEventListener("change", (e) => { view.grade = Number(e.target.value); editing = null; render(); });
$("#f-class").addEventListener("change", (e) => { view.cls = Number(e.target.value); editing = null; render(); });

/* 이름 고치기·삭제 */
async function saveEdit(id) {
  const name = normName($("[data-edit-input]").value);
  if (!name) { SSUI.toast("이름을 입력해 주세요"); return; }
  const { error } = await hub.sb.from("students").update({ name }).eq("id", id);
  if (error) { SSUI.toast(errText(error)); return; }
  all.find((s) => s.id === id).name = name; editing = null; render();
  SSUI.toast("이름을 고쳤어요");
}
async function reallyDelete(id) {
  pendingDel.delete(id);
  const { error } = await hub.sb.from("students").delete().eq("id", id);
  if (error) { SSUI.toast("삭제하지 못했어요. 새로고침해 주세요."); load(); return; }
  all = all.filter((s) => s.id !== id); render();
}
function flushDeletes() { for (const [id, t] of pendingDel) { clearTimeout(t); reallyDelete(id); } }
document.addEventListener("visibilitychange", () => { if (document.hidden) flushDeletes(); });
addEventListener("pagehide", flushDeletes);

$("[data-rows]").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.hasAttribute("data-edit")) { editing = b.dataset.edit; render(); }
  else if (b.hasAttribute("data-cancel")) { editing = null; render(); }
  else if (b.hasAttribute("data-save")) saveEdit(b.dataset.save);
  else if (b.hasAttribute("data-del")) {
    const id = b.dataset.del, s = all.find((x) => x.id === id);
    pendingDel.set(id, setTimeout(() => reallyDelete(id), 5000)); render();
    SSUI.toast(`${s.name} 학생을 지웠어요`, { action: "되돌리기 (5초)", timeout: 5000, onAction: () => { clearTimeout(pendingDel.get(id)); pendingDel.delete(id); render(); } });
  }
});
$("[data-rows]").addEventListener("keydown", (e) => {
  if (!e.target.hasAttribute("data-edit-input")) return;
  if (e.key === "Enter") $("[data-save]")?.click();
  if (e.key === "Escape") { editing = null; render(); }
});

/* 한 명 추가: 같은 반에 같은 이름이 있으면 새 학생 이름 뒤에 B, C… */
function uniqueName(grade, cls, name) {
  const taken = new Set(all.filter((s) => s.grade === grade && s.class_no === cls).map((s) => s.name));
  if (!taken.has(name)) return name;
  for (let k = 1; k < 26; k++) { const n = name + String.fromCharCode(65 + k); if (!taken.has(n)) return n; }   // B, C, …
  return null;
}
$("#add-one").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("[data-add-error]"), g = Number($("#a-grade").value), c = Number($("#a-class").value), n = normName($("#a-name").value);
  err.hidden = true;
  const fail = (t) => { err.textContent = t; err.hidden = false; };
  if (!n) { fail("이름을 입력해 주세요."); $("#a-name").focus(); return; }
  if (all.length - pendingDel.size >= MAX) { fail("한 교사당 최대 1,000명까지 저장할 수 있어요."); return; }
  const name = uniqueName(g, c, n);
  if (!name || name.length > 50) { fail("같은 이름이 너무 많아요. 이름 뒤에 구분을 직접 붙여 주세요."); return; }
  const { data, error } = await hub.sb.from("students").insert({ teacher_id: hub.user.id, grade: g, class_no: c, name }).select("id, grade, class_no, name").single();
  if (error) { fail(errText(error)); return; }
  all.push(data);
  view = { grade: g, cls: c }; $("#f-grade").value = g; $("#f-class").value = c;
  $("#a-name").value = ""; render();
  SSUI.toast(name === n ? `${g}학년 ${c}반 ${name} 학생을 추가했어요` : `같은 이름이 있어 '${name}'(으)로 추가했어요`);
});

/* 이 반 전체 삭제 */
$("[data-clear-class]").addEventListener("click", () => {
  $("[data-clear-text]").textContent = `${view.grade}학년 ${view.cls}반 학생 ${$("[data-shown]").textContent}이 모두 지워져요.`;
  SSUI.openModal($("#clear-confirm"));
});
$("[data-clear-go]").addEventListener("click", async () => {
  const b = $("[data-clear-go]"); b.disabled = true;
  const { error } = await hub.sb.from("students").delete().eq("grade", view.grade).eq("class_no", view.cls);
  b.disabled = false;
  SSUI.closeModal($("#clear-confirm"));
  if (error) { SSUI.toast("삭제하지 못했어요. 다시 시도해 주세요."); return; }
  all = all.filter((s) => !(s.grade === view.grade && s.class_no === view.cls)); render();
  SSUI.toast("이 반 학생을 모두 지웠어요");
});

/* 양식 내려받기 */
const TPL = [["학년", "반", "이름"], [3, 2, "김민준"], [3, 2, "이서연"]];
$('[data-template="csv"]').href = "data:text/csv;charset=utf-8," + encodeURIComponent("﻿" + TPL.map((r) => r.join(",")).join("\r\n") + "\r\n");
$('[data-template="xlsx"]').addEventListener("click", async (e) => {
  e.preventDefault();
  try { const X = await import(XLSX_URL); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(TPL), "명단"); X.writeFile(wb, "학생명단_양식.xlsx"); }
  catch { SSUI.toast("엑셀 양식을 만들지 못했어요. CSV 양식을 써 주세요."); }
});

/* 일괄 등록: 파일 → 미리보기 요약·오류 → 등록 */
let parsed = null;
const box = $("[data-bulk-result]"), go = $("[data-bulk-go]");
$("#r-file").addEventListener("change", async (e) => {
  parsed = null; box.hidden = true;
  const f = e.target.files[0]; if (!f) return;
  const show = (summary, errors = []) => {
    $("[data-bulk-summary]").textContent = summary;
    const ee = $("[data-bulk-errors]"); ee.hidden = !errors.length;
    ee.textContent = errors.length ? `오류 ${errors.length}건 · ${errors.slice(0, 5).join(" / ")}${errors.length > 5 ? " …" : ""}` : "";
    box.hidden = false;
  };
  if (f.size > 2_000_000) { go.disabled = true; show("파일이 너무 커요(2MB까지)."); return; }
  let rows;
  try {
    if (/\.csv$/i.test(f.name)) rows = parseCsv(await f.text());
    else { const X = await import(XLSX_URL); const wb = X.read(await f.arrayBuffer()); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" }); }
  } catch { go.disabled = true; show("파일을 읽지 못했어요. 양식을 내려받아 다시 작성해 주세요."); return; }
  parsed = rosterFromRows(rows);
  show(`미리보기: ${parsed.students.length}명을 읽었어요.` + (parsed.duplicates ? ` 파일 안에서 겹친 ${parsed.duplicates}명은 뺐어요.` : ""),
    parsed.errors.map((x) => `${x.line}행: ${x.reason}`));
  go.textContent = `${parsed.students.length}명 등록`; go.disabled = !parsed.students.length;
});
go.addEventListener("click", async () => {
  if (!parsed?.students.length) return;
  if (all.length + parsed.students.length > MAX) { SSUI.toast("최대 1,000명을 넘어서 등록할 수 없어요. 파일을 나누거나 명단을 정리해 주세요."); return; }
  go.disabled = true;
  let added = 0;
  for (let i = 0; i < parsed.students.length; i += 200) {
    const chunk = parsed.students.slice(i, i + 200).map((s) => ({ ...s, teacher_id: hub.user.id }));
    const { data, error } = await hub.sb.from("students").upsert(chunk, { onConflict: "teacher_id,grade,class_no,name", ignoreDuplicates: true }).select("id");
    if (error) { SSUI.toast(`${added}명 등록한 뒤 멈췄어요: ${errText(error)}`); go.disabled = false; load(); return; }
    added += data.length;
  }
  const skipped = parsed.students.length - added;
  SSUI.toast(`${added}명을 등록했어요` + (skipped ? ` · 이미 있던 ${skipped}명은 건너뛰었어요` : ""));
  parsed = null; box.hidden = true; $("#r-file").value = "";
  load();
});

load(true);
