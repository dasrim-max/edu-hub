// 문제 꾸러미 가져오기(순수 함수, 시험 가능): 표(엑셀·CSV·붙여 넣은 표)의 줄 → 세트 문제. 파일은 서버에 올리지 않고 브라우저에서만 읽는다.
// AI 는 쓰지 않는다(정해진 규칙으로만). 설계: docs/문제-꾸러미-설계.md 3장.
//   쌤허브 양식(첫 줄 제목): 종류 | 문제 | 보기1 | 보기2 | 보기3 | 보기4 | 보기5 | 정답
//     종류: 단답(주관식) · 객관식 · OX(비우면 보기가 있으면 객관식, 정답이 O/X 면 OX, 아니면 단답)
//     정답: 단답은 여러 개를 | 로("백두산|백두"), 객관식은 보기 글자나 번호(3·③), OX 는 O/X(○·×도 됨)
//   import { rowsToItems, parseTsv, TEMPLATE_CSV, MAX_ITEMS } from "/shared/quiz-import.js";
//   const { items, problems } = rowsToItems(rows);   // problems: [{ row: 표의 줄 번호(1부터), msg }]

export const MAX_ITEMS = 100;
export const SUBJECTS = [["kor", "국어"], ["math", "수학"], ["soc", "사회"], ["sci", "과학"], ["eng", "영어"], ["etc", "기타"]];
export const KIND_LABEL = { short: "단답", choice: "객관식", ox: "OX" };

const HEAD = ["종류", "문제", "보기1", "보기2", "보기3", "보기4", "보기5", "정답"];
/** 쌤허브 엑셀 양식(CSV, 엑셀에서 바로 열림 — 맨 앞 BOM 으로 한글이 깨지지 않게) */
export const TEMPLATE_CSV = "\ufeff" + [HEAD, ["단답", "우리나라에서 가장 높은 산은?", "", "", "", "", "", "백두산|백두"],
  ["객관식", "동해와 접하지 않은 도는?", "강원도", "경상북도", "전라남도", "경상남도", "", "3"],
  ["OX", "독도는 우리나라 가장 동쪽 끝 섬이다.", "", "", "", "", "", "O"]]
  .map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";

const cell = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const CIRCLED = "①②③④⑤";
const kindOf = (v) => {
  const x = cell(v).toLowerCase().replace(/\s/g, "");
  if (/^(단답|주관식|단답형|short)$/.test(x)) return "short";
  if (/^(객관식|선다|선택|choice|multiple)$/.test(x)) return "choice";
  if (/^(ox|o\/x|○×|참거짓)$/.test(x)) return "ox";
  return "";
};
const oxOf = (v) => { const x = cell(v).toUpperCase(); return /^(O|○|◯|맞다|참|TRUE)$/.test(x) ? "O" : /^(X|×|✕|틀리다|거짓|FALSE)$/.test(x) ? "X" : ""; };

/** 붙여 넣은 표(탭으로 나뉜 글, 한글·엑셀·구글 시트 복사) → 줄 목록. 따옴표 안 줄바꿈도 받음 */
export function parseTsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  const s = String(text ?? "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; continue; }
    if (ch === '"' && cur === "") q = true;
    else if (ch === "\t") { row.push(cur); cur = ""; }
    else if (ch === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/**
 * 표의 줄 → 세트 문제 { kind, prompt, choices?, answers }. 첫 줄이 제목(종류·문제…)이면 칸 순서를 그대로 따르고, 없으면 쌤허브 양식 순서로 본다.
 * 빈 줄은 건너뛴다. 고칠 줄은 items 에 넣지 않고 problems 에 { row, msg, raw } 로(확인·고치기 화면이 빨간 줄로 보여 줌).
 */
export function rowsToItems(rows) {
  const list = (Array.isArray(rows) ? rows : []).map((r) => (Array.isArray(r) ? r.map(cell) : []));
  let start = 0, col = { kind: 0, prompt: 1, choices: [2, 3, 4, 5, 6], answer: 7 };
  const head = list[0] || [];
  if (head.some((c) => /^(종류|문제|정답)$/.test(c))) {
    start = 1;
    const at = (re) => head.findIndex((c) => re.test(c));
    const ch = head.map((c, i) => (/^보기\s*\d$/.test(c) ? i : -1)).filter((i) => i >= 0);
    col = { kind: at(/^종류$/), prompt: at(/^문제$/), choices: ch, answer: at(/^정답$/) };
  }
  const items = [], problems = [];
  for (let i = start; i < list.length; i++) {
    const r = list[i], get = (k) => (k >= 0 ? r[k] ?? "" : "");
    const prompt = get(col.prompt), choices = col.choices.map(get).filter(Boolean), ans = get(col.answer);
    if (!prompt && !choices.length && !ans) continue;   // 빈 줄
    const raw = { kind: get(col.kind), prompt, choices, answer: ans }, row = i + 1;
    const bad = (msg) => problems.push({ row, msg, raw });
    if (!prompt) { bad("문제가 비어 있어요"); continue; }
    if (prompt.length > 300) { bad("문제는 300자까지예요"); continue; }
    let kind = kindOf(get(col.kind));
    if (!kind) kind = choices.length >= 2 ? "choice" : oxOf(ans) && !choices.length ? "ox" : "short";
    if (!ans) { bad("정답이 없어요"); continue; }
    if (kind === "ox") {
      const o = oxOf(ans);
      if (!o) { bad("OX 문제의 정답은 O 또는 X 예요"); continue; }
      items.push({ kind, prompt, answers: [o] });
    } else if (kind === "choice") {
      if (choices.length < 2) { bad("객관식 보기가 2개보다 적어요"); continue; }
      if (choices.some((c) => c.length > 60)) { bad("보기는 60자까지예요"); continue; }
      const n = /^[1-5]$/.test(ans) ? Number(ans) : CIRCLED.indexOf(ans) + 1;
      const a = n >= 1 ? choices[n - 1] : choices.find((c) => c === ans);
      if (!a) { bad("정답이 보기에 없어요(보기 글자나 번호로 적어 주세요)"); continue; }
      if (new Set(choices).size !== choices.length) { bad("같은 보기가 두 번 있어요"); continue; }
      items.push({ kind, prompt, choices, answers: [a] });
    } else {
      const answers = ans.split("|").map(cell).filter(Boolean).slice(0, 10);
      if (answers.some((a) => a.length > 60)) { bad("정답은 60자까지예요"); continue; }
      items.push({ kind: "short", prompt, answers });
    }
  }
  if (items.length > MAX_ITEMS) {
    problems.push({ row: 0, msg: `한 세트에는 ${MAX_ITEMS}문제까지 넣을 수 있어요(${items.length - MAX_ITEMS}문제는 빠짐)`, raw: null });
    items.length = MAX_ITEMS;
  }
  return { items, problems };
}

/** 표 여러 개(한글 hwpx 등) → 문제. 제목 줄(종류·문제·정답)이 있는 표만 쓴다(없으면 2칸 이상인 표 모두). 고칠 줄은 "표 2의 3줄"처럼 */
export function tablesToItems(tables) {
  const list = (Array.isArray(tables) ? tables : []).filter((t) => Array.isArray(t) && t.length);
  const isHead = (t) => (t[0] || []).some((c) => /^(종류|문제|정답)$/.test(String(c ?? "").trim()));
  const use = list.some(isHead) ? list.filter(isHead) : list.filter((t) => t.some((r) => r.length >= 2));
  const items = [], problems = [];
  use.forEach((t, i) => {
    const r = rowsToItems(t);
    items.push(...r.items);
    problems.push(...r.problems.map((p) => (use.length > 1 ? { ...p, msg: `표 ${i + 1}: ${p.msg}` } : p)));
  });
  if (!use.length) problems.push({ row: 0, msg: "표로 된 문제를 찾지 못했어요. 쌤허브 양식처럼 표(종류·문제·보기1~5·정답)로 만들어 주세요." });
  return { items: items.slice(0, MAX_ITEMS), problems: items.length > MAX_ITEMS ? [...problems, { row: 0, msg: `${MAX_ITEMS}문제까지만 넣어요(${items.length - MAX_ITEMS}문제 뺌)` }] : problems };
}
