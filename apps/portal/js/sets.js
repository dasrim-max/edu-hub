// 문제 꾸러미(설계: docs/문제-꾸러미-설계.md): 내 세트 만들기·고치기, 파일(엑셀·CSV)·표 붙여 넣기에서 가져오기, 공개 범위, 공개 세트 가져오기·알리기.
// 선생님이 넣은 글은 모두 textContent·입력 값으로만 넣는다. 파일은 서버에 올리지 않고 이 브라우저에서만 읽는다. AI 는 쓰지 않는다.
import { initHub, openInvite } from "/shared/index.js";
import { h } from "/shared/ui.js";
import { ask, openModal, errorBox, emptyBox, loadingBox } from "/shared/dialog.js";
import { XLSX_URL } from "/shared/config.js";
import { parseCsv } from "/shared/util.js";
import { SUBJECTS, KIND_LABEL, MAX_ITEMS, TEMPLATE_CSV, rowsToItems, tablesToItems, parseTsv, listMySets, listSharedSets, loadItems, saveSet, shareSet, copySet, reportSet, deleteSet } from "/shared/quiz-sets.js";
import { fillTopbar, mountLiveStrip } from "/js/lib.js";

const $ = (s, r = document) => r.querySelector(s);
const hub = await initHub({});
fillTopbar(hub);
mountLiveStrip(hub, openInvite);
const toast = (t) => window.SSUI?.toast(t);

const SUBJECT = Object.fromEntries(SUBJECTS);
const VIS = { private: "나만", school: "우리 학교", public: "쌤허브 전체" };
const listEl = $("[data-sets-list]"), editEl = $("[data-edit]"), titleEl = $("[data-edit-title]"), badgeEl = $("[data-edit-badge]");
let scope = "mine", query = "", mine = [], cur = null;   // cur = { set, items(편집 줄), dirty, readOnly }

/* ───── 목록 ───── */
async function loadList() {
  listEl.replaceChildren(loadingBox());
  try {
    const rows = scope === "mine" ? (mine = await listMySets(hub.sb, hub.user.id)) : await listSharedSets(hub.sb, scope, query);
    const shown = scope === "mine" && query ? rows.filter((r) => r.title.includes(query)) : rows;
    if (!shown.length) {
      listEl.replaceChildren(scope === "mine"
        ? emptyBox(query ? "찾는 세트가 없어요" : "아직 세트가 없어요", query ? "다른 낱말로 찾아보세요." : "[+ 새 세트]로 만들거나 [파일에서 가져오기]로 엑셀·표를 넣어 보세요.")
        : emptyBox("공개된 세트가 없어요", scope === "school" ? "우리 학교 선생님이 공개한 세트가 여기에 보여요(내 정보에서 소속 학교를 등록해야 보여요)." : "쌤허브 선생님들이 공개한 세트가 여기에 보여요."));
      return;
    }
    listEl.replaceChildren(...shown.map((r) => h("button", { type: "button", class: "ss-sets-item", "data-id": r.id, "aria-current": String(cur?.set?.id === r.id), onclick: () => openSet(r) },
      h("b", { text: r.title }),
      h("span", { class: "ss-sets-item__meta" },
        scope === "mine"
          ? h("span", { class: `ss-badge${r.visibility !== "private" ? " ss-badge--on" : ""}`, text: r.origin === "imported" ? `가져온 문제 · ${VIS[r.visibility]}` : VIS[r.visibility] })
          : h("span", { class: "ss-badge", text: r.author }),
        h("small", { text: `${SUBJECT[r.subject] || "기타"}${r.grade ? ` · ${r.grade}학년` : ""} · ${r.item_count}문제` })))));
  } catch (e) { listEl.replaceChildren(errorBox(e.message, loadList)); }
}
document.querySelectorAll("[data-scope]").forEach((b) => b.addEventListener("click", async () => {
  if (!(await leaveOk())) return;
  scope = b.dataset.scope;
  cur = null; resetEdit();
  document.querySelectorAll("[data-scope]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
  document.querySelectorAll("[data-mine-only]").forEach((x) => { x.hidden = scope !== "mine"; });
  $("[data-shared-hint]").hidden = scope === "mine";
  loadList();
}));
let qTimer;
$("[data-sets-q]").addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { query = e.target.value.trim(); loadList(); }, 300); });

async function leaveOk() {
  if (!cur?.dirty) return true;
  return ask({ title: "저장하지 않은 문제가 있어요", text: "저장하지 않고 다른 세트로 갈까요?", ok: "저장하지 않고 가기", danger: true });
}

/* ───── 세트 열기 ───── */
async function openSet(r) {
  if (cur?.set?.id !== r.id && !(await leaveOk())) return;
  const readOnly = scope !== "mine";
  cur = { set: r, items: [], dirty: false, readOnly };
  titleEl.textContent = r.title; badgeEl.hidden = false; badgeEl.textContent = readOnly ? r.author : VIS[r.visibility];
  editEl.replaceChildren(loadingBox());
  try {
    const items = await loadItems(hub.sb, r.id);
    cur.items = items.map(toRow);
    readOnly ? drawView() : drawEditor();
    if (matchMedia("(max-width: 720px)").matches) editEl.closest(".ss-panel").scrollIntoView({ behavior: "smooth" });
    listEl.querySelectorAll(".ss-sets-item").forEach((x) => x.setAttribute("aria-current", String(x.dataset.id === r.id)));
  } catch (e) { editEl.replaceChildren(errorBox(e.message, () => openSet(r))); }
}
const toRow = (it) => ({ kind: it.kind, prompt: it.prompt || "", choices: (it.choices || []).join(" / "), answer: it.kind === "short" ? (it.answers || []).join("|") : (it.answers || [])[0] || "" });
const blankRow = () => ({ kind: "short", prompt: "", choices: "", answer: "" });
/** 편집 줄 → 검사(가져오기와 같은 규칙) */
function checkRows(rows) {
  const table = rows.map((r) => { const ch = r.kind === "choice" ? r.choices.split("/").map((x) => x.trim()) : []; return [KIND_LABEL[r.kind], r.prompt, ...[0, 1, 2, 3, 4].map((i) => ch[i] || ""), r.answer]; });
  const over = rows.map((r) => r.kind === "choice" && r.choices.split("/").filter((x) => x.trim()).length > 5);
  const { items, problems } = rowsToItems(table);
  const bad = new Map(problems.filter((p) => p.row).map((p) => [p.row - 1, p.msg]));
  over.forEach((o, i) => { if (o) bad.set(i, "보기는 5개까지예요"); });
  return { items, bad, blankRows: rows.map((r) => !r.prompt.trim() && !r.answer.trim() && !r.choices.trim()) };
}

/* ───── 내 세트 고치기 ───── */
function drawEditor() {
  const s = cur.set;
  const title = h("input", { class: "ss-input", type: "text", maxlength: 60, value: s.title || "", "aria-label": "세트 이름", placeholder: "예: 5학년 사회 · 우리 국토", oninput: (e) => { s.title = e.target.value; cur.dirty = true; } });
  const subj = h("select", { class: "ss-select", "aria-label": "교과", onchange: (e) => { s.subject = e.target.value; cur.dirty = true; } },
    SUBJECTS.map(([v, l]) => h("option", { value: v, selected: s.subject === v, text: l })));
  const grade = h("select", { class: "ss-select", "aria-label": "학년", onchange: (e) => { s.grade = e.target.value ? Number(e.target.value) : null; cur.dirty = true; } },
    h("option", { value: "", text: "학년 없음" }), [1, 2, 3, 4, 5, 6].map((g) => h("option", { value: g, selected: s.grade === g, text: `${g}학년` })));
  const err = h("div", { class: "ss-alert ss-alert--error", role: "alert", hidden: true });
  const tbody = h("tbody");
  const count = h("span", { class: "ss-hint" });
  function drawRows() {
    const { bad } = checkRows(cur.items);
    tbody.replaceChildren(...cur.items.map((r, i) => {
      const set = (k) => (e) => { r[k] = e.target.value; cur.dirty = true; if (k === "kind") drawRows(); else markRow(); };
      const tr = h("tr", { class: bad.has(i) ? "is-bad" : "" },
        h("td", { class: "ss-sets-n", text: String(i + 1) }),
        h("td", {}, h("select", { class: "ss-select", "aria-label": `${i + 1}번 종류`, onchange: set("kind") },
          Object.entries(KIND_LABEL).map(([v, l]) => h("option", { value: v, selected: r.kind === v, text: l })))),
        h("td", {}, h("input", { class: "ss-input", type: "text", maxlength: 300, value: r.prompt, "aria-label": `${i + 1}번 문제`, oninput: set("prompt") })),
        h("td", {}, r.kind === "choice"
          ? h("input", { class: "ss-input", type: "text", value: r.choices, placeholder: "강원도 / 경상북도 / 전라남도", "aria-label": `${i + 1}번 보기( / 로 나눔)`, oninput: set("choices") })
          : h("span", { class: "ss-hint", text: "–" })),
        h("td", {}, r.kind === "ox"
          ? h("select", { class: "ss-select", "aria-label": `${i + 1}번 정답`, onchange: set("answer") }, h("option", { value: "", text: "고르기" }), ["O", "X"].map((v) => h("option", { value: v, selected: r.answer === v, text: v })))
          : h("input", { class: "ss-input", type: "text", value: r.answer, placeholder: r.kind === "choice" ? "번호나 보기 글자" : "백두산|백두", "aria-label": `${i + 1}번 정답`, oninput: set("answer") }),
          h("small", { class: "ss-sets-err", text: bad.get(i) || "" })),
        h("td", {}, h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", "aria-label": `${i + 1}번 문제 빼기`, text: "×", onclick: () => { cur.items.splice(i, 1); cur.dirty = true; drawRows(); } })));
      return tr;
    }));
    count.textContent = `${cur.items.length} / ${MAX_ITEMS}문제`;
  }
  function markRow() {
    const { bad } = checkRows(cur.items);
    [...tbody.rows].forEach((tr, i) => { tr.classList.toggle("is-bad", bad.has(i)); tr.querySelector(".ss-sets-err").textContent = bad.get(i) || ""; });
  }
  const addBtn = h("button", { class: "ss-btn", type: "button", text: "+ 문제 더하기", onclick: () => {
    if (cur.items.length >= MAX_ITEMS) { toast(`한 세트에는 ${MAX_ITEMS}문제까지예요`); return; }
    cur.items.push(blankRow()); cur.dirty = true; drawRows(); tbody.lastElementChild?.querySelector("input")?.focus();
  } });
  const saveBtn = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "저장", onclick: save });
  async function save() {
    err.hidden = true;
    const rows = cur.items.filter((r, i) => !checkRows(cur.items).blankRows[i]);
    const { items, bad } = checkRows(rows);
    if (!String(s.title || "").trim()) { err.textContent = "세트 이름을 넣어 주세요."; err.hidden = false; title.focus(); return; }
    if (bad.size) { cur.items = rows; drawRows(); err.textContent = `빨간 줄 ${bad.size}개를 고쳐 주세요.`; err.hidden = false; return; }
    saveBtn.disabled = true;
    try {
      const id = await saveSet(hub.sb, { id: s.id || null, title: s.title.trim(), subject: s.subject || "etc", grade: s.grade || null, items, origin: s.origin || "own", source: s.source_note || null });
      cur.dirty = false; toast("세트를 저장했어요");
      const fresh = (await listMySets(hub.sb, hub.user.id)).find((x) => x.id === id);
      if (fresh) { scope = "mine"; await openSet(fresh); }
    } catch (e) { err.textContent = e.message; err.hidden = false; }
    finally { saveBtn.disabled = false; }
  }
  const head = h("div", { class: "ss-sets-bar" },
    s.id ? h("button", { class: "ss-btn", type: "button", text: "공개 설정", onclick: () => openShare(s) }) : null,
    h("button", { class: "ss-btn", type: "button", text: "파일에서 가져오기", onclick: () => openImport(false) }),
    s.id ? h("button", { class: "ss-btn ss-btn--danger", type: "button", text: "지우기", onclick: remove }) : null,
    h("span", { class: "ss-sets-sp" }), saveBtn);
  async function remove() {
    if (!(await ask({ title: "세트를 지울까요?", text: `「${s.title}」의 문제 ${cur.items.length}개가 모두 지워져요. 되돌릴 수 없어요.`, ok: "지우기", danger: true }))) return;
    try { await deleteSet(hub.sb, s.id); cur = null; toast("세트를 지웠어요"); resetEdit(); loadList(); } catch (e) { err.textContent = e.message; err.hidden = false; }
  }
  editEl.replaceChildren(...[head,
    h("div", { class: "ss-sets-meta" }, title, subj, grade),
    s.origin === "imported" ? h("div", { class: "ss-alert ss-alert--warn", text: `가져온 문제예요${s.source_note ? `(출처: ${s.source_note})` : ""}. 내 수업에서는 쓸 수 있지만 다시 공개할 수 없어요.` }) : null,
    err,
    h("div", { class: "ss-table-wrap" }, h("table", { class: "ss-table ss-table--sets" },
      h("thead", {}, h("tr", {}, ...["#", "종류", "문제", "보기(객관식)", "정답", ""].map((t) => h("th", { text: t })))), tbody)),
    h("div", { class: "ss-sets-bar" }, addBtn, h("span", { class: "ss-sets-sp" }), count),
    h("p", { class: "ss-hint", text: "단답 정답은 | 로 여러 개(예: 백두산|백두). 채점할 때 띄어쓰기·영문 대소문자는 무시해요. 객관식은 보기를 / 로 나누고, 정답은 번호(3)나 보기 글자로." })].filter(Boolean));
  if (!cur.items.length) cur.items.push(blankRow());
  drawRows();
}

/* ───── 공개 세트 보기 ───── */
function drawView() {
  const s = cur.set;
  const rows = cur.items.map((r, i) => h("tr", {},
    h("td", { class: "ss-sets-n", text: String(i + 1) }), h("td", { text: KIND_LABEL[r.kind] }), h("td", { text: r.prompt }),
    h("td", { text: r.kind === "choice" ? r.choices : "–" })));
  editEl.replaceChildren(
    h("div", { class: "ss-sets-bar" },
      h("span", { class: "ss-hint", text: `${SUBJECT[s.subject] || "기타"}${s.grade ? ` · ${s.grade}학년` : ""} · ${s.item_count}문제 · 만든 사람 ${s.author}` }),
      h("span", { class: "ss-sets-sp" }),
      s.mine ? null : h("button", { class: "ss-btn ss-btn--ghost", type: "button", text: "저작권 문제 알리기", onclick: () => openReport(s) }),
      h("button", { class: "ss-btn ss-btn--main", type: "button", text: "내 세트로 가져오기", onclick: async (e) => {
        e.currentTarget.disabled = true;
        try { await copySet(hub.sb, s.id); toast("내 세트로 가져왔어요(가져온 문제로 표시돼요)"); document.querySelector('[data-scope="mine"]').click(); }
        catch (er) { editEl.prepend(errorBox(er.message)); } finally { e.currentTarget.disabled = false; }
      } })),
    h("p", { class: "ss-hint", text: "정답은 가져온 뒤 내 세트에서 볼 수 있어요." }),
    h("div", { class: "ss-table-wrap" }, h("table", { class: "ss-table ss-table--sets" },
      h("thead", {}, h("tr", {}, ...["#", "종류", "문제", "보기"].map((t) => h("th", { text: t })))), h("tbody", {}, ...rows))));
}
function openReport(s) {
  const reason = h("textarea", { class: "ss-input", rows: 3, maxlength: 200, "aria-label": "알리는 까닭", placeholder: "예: ○○ 문제집 3단원 문제를 그대로 옮겼어요" });
  const m = openModal({ title: "저작권 문제 알리기", body: [h("p", { class: "ss-modal__text", text: `「${s.title}」에 저작권 문제가 있으면 관리자에게 알려요. 관리자가 확인한 뒤 공개를 내릴 수 있어요.` }), reason],
    foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close() }),
      h("button", { class: "ss-btn ss-btn--main", type: "button", text: "알리기", onclick: async () => {
        try { await reportSet(hub.sb, s.id, reason.value.trim()); m.close(); toast("관리자에게 알렸어요"); } catch (e) { m.body.append(errorBox(e.message)); }
      } })] });
}

/* ───── 공개 설정 ───── */
function openShare(s) {
  const imported = s.origin === "imported";
  const radio = (v, title, hint) => h("label", { class: "ss-check ss-sets-vis" }, h("input", { type: "radio", name: "vis", value: v, checked: s.visibility === v, disabled: imported && v !== "private" }),
    h("span", {}, h("b", { text: title }), h("br"), h("span", { class: "ss-hint", text: hint })));
  const checked = h("input", { type: "checkbox" });
  const source = h("input", { class: "ss-input", type: "text", maxlength: 100, value: s.source_note || "", placeholder: "예: 우리 학년 협의회에서 함께 만듦", "aria-label": "출처(선택)" });
  const err = h("div", { class: "ss-alert ss-alert--error", role: "alert", hidden: true });
  const m = openModal({ title: `공개 설정 · ${s.title}`, body: [
    imported ? h("div", { class: "ss-alert ss-alert--warn", text: "가져온 문제는 공개할 수 없어요(나만)." }) : null,
    radio("private", "나만", "내 수업에서만 써요. 교과서·문제집 문제를 옮겨 쓴 것은 여기에 두세요."),
    radio("school", "우리 학교", "같은 학교 선생님이 가져가 쓸 수 있어요(내 정보에서 소속 학교 등록 필요)."),
    radio("public", "쌤허브 전체", "모든 선생님이 볼 수 있어요. 만든 사람은 학교 이름(별명 학교면 별명) + 선생님으로만 보여요."),
    h("label", { class: "ss-check ss-sets-copy" }, checked, h("span", { text: "직접 만든 문제이거나 공개해도 되는 자료예요. 교과서·문제집·시험지 문제를 그대로 옮기지 않았어요. 공개한 문제의 저작권 책임은 올린 선생님에게 있어요." })),
    h("label", { class: "ss-field" }, h("span", { class: "ss-hint", text: "출처(선택)" }), source), err].filter(Boolean),
    foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close() }),
      h("button", { class: "ss-btn ss-btn--main", type: "button", text: "공개 범위 저장", onclick: async () => {
        const v = m.el.querySelector('[name="vis"]:checked')?.value || "private";
        if (v !== "private" && !checked.checked) { err.textContent = "공개하려면 저작권 확인에 체크해 주세요."; err.hidden = false; return; }
        try { await shareSet(hub.sb, s.id, v, checked.checked, source.value.trim()); s.visibility = v; m.close(); toast(`공개 범위: ${VIS[v]}`); badgeEl.textContent = VIS[v]; loadList(); }
        catch (e) { err.textContent = e.message; err.hidden = false; }
      } })] });
}

/* ───── 파일에서 가져오기(엑셀·CSV·표 붙여 넣기) ───── */
function openImport(asNew) {
  let found = { items: [], problems: [] }, fileName = "";
  const file = h("input", { class: "ss-input", type: "file", accept: ".xlsx,.xls,.csv,.hwpx", "aria-label": "엑셀·CSV·한글(hwpx) 파일 고르기" });
  const paste = h("textarea", { class: "ss-input", rows: 4, "aria-label": "표 붙여 넣기", placeholder: "한글·엑셀·구글 시트의 표를 복사해 여기에 붙여 넣으세요(종류 · 문제 · 보기1~5 · 정답 순서, 첫 줄 제목은 있어도 돼요)" });
  const tpl = h("a", { class: "ss-btn ss-btn--ghost", href: URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: "text/csv" })), download: "쌤허브-문제-양식.csv", text: "엑셀 양식 내려받기" });
  const imported = h("input", { type: "checkbox" });
  const source = h("input", { class: "ss-input", type: "text", maxlength: 100, placeholder: "출처 예: ○○ 사이트 공개 세트", "aria-label": "출처" });
  const out = h("div", { class: "ss-stack" });
  const go = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "넣기", disabled: true, onclick: apply });
  function show() {
    const { items, problems } = found;
    go.disabled = !items.length;
    go.textContent = problems.length ? `${items.length}문제 넣기(고칠 줄 ${problems.length}개는 빼고)` : `${items.length}문제 넣기`;
    if (!items.length && !problems.length) { out.replaceChildren(); return; }
    out.replaceChildren(...[
      h("p", { class: "ss-hint", text: `${fileName ? `${fileName} · ` : ""}${items.length}문제 찾음${problems.length ? ` · 고칠 줄 ${problems.length}개` : ""}` }),
      h("div", { class: "ss-table-wrap" }, h("table", { class: "ss-table ss-table--sets" },
        h("thead", {}, h("tr", {}, ...["종류", "문제", "보기", "정답"].map((t) => h("th", { text: t })))),
        h("tbody", {},
          ...problems.filter((p) => p.raw).map((p) => h("tr", { class: "is-bad" }, h("td", { text: `${p.row}줄` }), h("td", { text: p.raw.prompt }), h("td", { text: p.raw.choices.join(" / ") }), h("td", {}, h("span", { class: "ss-sets-err", text: p.msg })))),
          ...problems.filter((p) => !p.raw).map((p) => h("tr", { class: "is-bad" }, h("td", { colspan: 4 }, h("span", { class: "ss-sets-err", text: p.msg })))),
          ...items.slice(0, 50).map((it) => h("tr", {}, h("td", { text: KIND_LABEL[it.kind] }), h("td", { text: it.prompt }), h("td", { text: (it.choices || []).join(" / ") || "–" }), h("td", { text: it.answers.join("|") })))))),
      items.length > 50 ? h("p", { class: "ss-hint", text: `…외 ${items.length - 50}문제` }) : null].filter(Boolean));
  }
  file.addEventListener("change", async () => {
    const f = file.files?.[0]; if (!f) return;
    fileName = f.name;
    try {
      if (/\.hwp$/i.test(f.name)) { out.replaceChildren(errorBox("옛 한글 파일(.hwp)은 읽지 못해요. 한글에서 [다른 이름으로 저장] → 파일 형식 \"한글 표준 문서(*.hwpx)\"로 저장해 다시 골라 주세요.")); return; }
      if (/\.hwpx$/i.test(f.name)) {   // 한글: 문서 안의 표(제목 줄 종류·문제·정답이 있는 표)를 읽음
        const { readHwpxTables } = await import("/shared/hwpx.js");
        found = tablesToItems(await readHwpxTables(await f.arrayBuffer())); show(); return;
      }
      let rows;
      if (/\.csv$/i.test(f.name)) rows = parseCsv((await f.text()).replace(/^\ufeff/, ""));
      else { const X = await import(XLSX_URL); const wb = X.read(await f.arrayBuffer()); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" }); }
      found = rowsToItems(rows); show();
    } catch { out.replaceChildren(errorBox("파일을 읽지 못했어요. 엑셀(xlsx)·CSV·한글(hwpx) 파일인지 확인해 주세요.")); }
  });
  paste.addEventListener("input", () => { fileName = ""; found = rowsToItems(parseTsv(paste.value)); show(); });
  function apply() {
    const add = found.items.map(toRow);
    const asImported = imported.checked;
    if (asNew || !cur || cur.readOnly) {
      cur = { set: { id: null, title: fileName.replace(/\.(xlsx|xls|csv|hwpx)$/i, "") || "새 세트", subject: "etc", grade: null, visibility: "private", origin: asImported ? "imported" : "own", source_note: asImported ? source.value.trim() || null : null }, items: [], dirty: true, readOnly: false };
      if (scope !== "mine") { scope = "mine"; document.querySelectorAll("[data-scope]").forEach((x) => x.setAttribute("aria-selected", String(x.dataset.scope === "mine"))); document.querySelectorAll("[data-mine-only]").forEach((x) => { x.hidden = false; }); $("[data-shared-hint]").hidden = true; }
      titleEl.textContent = "새 세트"; badgeEl.hidden = false; badgeEl.textContent = "나만";
    } else if (asImported && cur.set.origin !== "imported") {
      cur.set.origin = "imported"; cur.set.source_note = source.value.trim() || cur.set.source_note || null;
    }
    const room = MAX_ITEMS - cur.items.filter((r) => r.prompt.trim()).length;
    cur.items = [...cur.items.filter((r) => r.prompt.trim() || r.answer.trim()), ...add.slice(0, Math.max(0, room))];
    cur.dirty = true;
    m.close(); drawEditor();
    toast(add.length > room ? `${room}문제만 넣었어요(한 세트 ${MAX_ITEMS}문제까지)` : `${add.length}문제를 넣었어요. 확인한 뒤 [저장]을 눌러 주세요`);
  }
  const m = openModal({ title: "파일에서 가져오기", wide: true, body: [
    h("p", { class: "ss-modal__text", text: "파일은 서버에 올리지 않고 이 컴퓨터에서만 읽어요. 엑셀·CSV 는 쌤허브 양식이면 그대로 들어와요. 한글(hwpx)은 문서 안의 표 중 첫 줄이 \"종류 · 문제 · 보기1~5 · 정답\"인 표를 읽어요(옛 .hwp 는 hwpx 로 저장해 주세요)." }),
    h("div", { class: "ss-sets-bar" }, file, tpl), paste,
    h("label", { class: "ss-check ss-sets-copy" }, imported, h("span", { text: "다른 사이트나 다른 선생님이 공개한 문제예요 → \"가져온 문제\"로 표시하고, 쌤허브에 다시 공개하지 않아요." })),
    source, out],
    foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close() }), go],
    onClose: () => URL.revokeObjectURL(tpl.href) });
}

/* ───── 새 세트 ───── */
function resetEdit() { titleEl.textContent = "세트를 고르거나 새로 만들어 주세요"; badgeEl.hidden = true; editEl.replaceChildren(emptyBox("세트를 골라 주세요", "왼쪽 목록에서 세트를 고르거나 [+ 새 세트]를 눌러요.")); }
$("[data-new]").addEventListener("click", async () => {
  if (!(await leaveOk())) return;
  cur = { set: { id: null, title: "", subject: "etc", grade: null, visibility: "private", origin: "own" }, items: [blankRow()], dirty: false, readOnly: false };
  titleEl.textContent = "새 세트"; badgeEl.hidden = false; badgeEl.textContent = "나만";
  drawEditor(); editEl.querySelector('input[aria-label="세트 이름"]')?.focus();
});
$("[data-import-new]").addEventListener("click", async () => { if (await leaveOk()) openImport(true); });
addEventListener("beforeunload", (e) => { if (cur?.dirty) { e.preventDefault(); e.returnValue = ""; } });

resetEdit();
loadList();
