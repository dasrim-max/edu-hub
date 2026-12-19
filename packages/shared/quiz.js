// 쌤허브 문제 만들기 공통 모듈(순수 함수, DOM 없음): 게임 앱들이 화면과 서버(Deno)에서 함께 쓴다.
//   화면: import { normPack, packLabel, makeQuestion, isRight } from "/shared/quiz.js";
//   서버: import { normPack, makeQuestion, isRight, publicQuestion, cleanAnswer } from "../_shared/quiz.js";
//   서버 채점 흐름: 학생마다 지금 문제 q 와 번호 qn 을 저장 → 학생에게는 publicQuestion(q, qn) → 답이 오면 isRight(q, cleanAnswer(답)) → 다음 문제.
//   정답 글자는 answerText(q)(틀렸을 때 보여 주기), 여러 문제는 makeQuestions(pack, n).
// 꾸러미(pack) = 교사가 고른 범위. { v: 2, lessons: ["m1-1-3-4", ...] } (차시 id) 또는 { v: 2, kinds: ["add.le9"] } (유형 id).
//   옛 섬피스 꾸러미 { ops: ["add","sub"], levels: [1,2] } 도 읽는다(같은 범위의 유형으로 바꿈).
// makeQuestion(pack, rnd) → { t: "7 + 8", a: 15, k: 유형 id, s: "7 + 8 = ?" } (+ 분수·소수·두 칸 답이면 f·u·lowest·mixed — isRight 참고). 학생 화면에는 s(문장·빈칸 문제는 그대로)를 보여 준다.
//   정답 a 는 학생에게 보내지 않는다(서버 채점).
// 1~2학년은 국정 교과서 단원·차시, 3~6학년은 교육과정 성취기준(학년군 → 영역 → 소제목 → 성취기준)으로 고른다.
// 단원·차시 표는 quiz-curriculum.js, 문제 유형은 quiz-kinds.js. 서버 사본은 supabase/functions/_shared/ 에 똑같이 둔다.
import { KIND, KINDS } from "./quiz-kinds.js";
import { questionText } from "./quiz-text.js";
export { questionText, plainText } from "./quiz-text.js";   // 학생 화면은 quiz-text.js 를 바로(문제 만들기 파일을 받지 않게)
import { CURRICULUM, PUB_BUTTON } from "./quiz-curriculum.js";

export { KINDS, CURRICULUM, PUB_BUTTON };

/** 차시 id → { lesson, unit, sem, grade } */
export const LESSON = {};
/** 단원 id → { unit, sem, grade } */
export const UNIT = {};
for (const g of CURRICULUM) g.key = g.pub ? `${g.grade}${g.pub}` : String(g.grade);   // 학년 + 출판사(교과서가 여럿인 학년)
for (const g of CURRICULUM) for (const s of g.sems) for (const u of s.units) {
  UNIT[u.id] = { unit: u, sem: s, grade: g };
  for (const l of u.lessons) LESSON[l.id] = { lesson: l, unit: u, sem: s, grade: g };
}

/** 학기 하나의 숫자 문제가 있는 차시 id 들 (학기 전체 고르기) */
/** 학기 하나의 숫자 문제가 있는 차시 id 들. key = 학년(1, 56) 또는 학년+출판사("5cj", "5ic") */
export const lessonsOfSem = (key, sem) => CURRICULUM.find((g) => g.key === String(key))?.sems.find((s) => s.sem === sem)?.units.flatMap((u) => lessonsOfUnit(u.id)) || [];
/** 단원 하나의 숫자 문제가 있는 차시 id 들 (단원 전체 고르기) */
export const lessonsOfUnit = (unitId) => (UNIT[unitId]?.unit.lessons || []).filter((l) => l.kinds.length).map((l) => l.id);

export const DEFAULT_PACK = Object.freeze({ v: 2, kinds: ["add.le9", "sub.le9", "add.make10", "sub.from10", "add.1d.carry", "sub.teen.borrow"] });

// 옛 섬피스 단계(1~5) × 셈 → 같은 범위의 유형
const LEGACY = {
  add: { 1: ["add.le9", "add.make10"], 2: ["add.1d.carry"], 3: ["add.2d1d", "add.tens"], 4: ["add.2d2d"], 5: ["add.2d2d.carry"] },
  sub: { 1: ["sub.le9", "sub.from10"], 2: ["sub.teen.borrow"], 3: ["sub.2d1d", "sub.tens"], 4: ["sub.2d2d"], 5: ["sub.2d2d.borrow"] },
};
const uniq = (a) => [...new Set(a)];

/** 차시 id 들이 몇 개의 표(학년·출판사 또는 성취기준)에 걸쳐 있는지 */
export const tablesOf = (ids) => [...new Set((ids || []).filter((id) => LESSON[id]).map((id) => LESSON[id].grade.key))];

/** 교사가 고른 값을 검사해 고친 꾸러미를 돌려준다. 고를 것이 하나도 없으면 null.
 *  { oneGrade: true } 면 차시가 두 표 이상(다른 학년, 또는 같은 학년의 다른 출판사·성취기준)에 걸칠 때도 null — 한 학년만 받는 앱의 서버 검사 */
export function normPack(p, { oneGrade = false } = {}) {
  if (!p || typeof p !== "object") return null;
  if (Array.isArray(p.ops) || Array.isArray(p.levels)) {   // 옛 형식
    const ops = (p.ops || []).filter((o) => LEGACY[o]);
    const levels = (p.levels || []).map(Number);
    const kinds = uniq(ops.flatMap((o) => levels.flatMap((l) => LEGACY[o][l] || [])));
    return kinds.length ? { v: 2, kinds } : null;
  }
  const lessons = Array.isArray(p.lessons) ? uniq(p.lessons.filter((id) => LESSON[id]?.lesson.kinds.length)) : [];
  const kinds = Array.isArray(p.kinds) ? uniq(p.kinds.filter((id) => KIND[id])) : [];
  const sets = Array.isArray(p.sets) ? uniq(p.sets.filter(isSetId)).slice(0, MAX_SETS) : [];   // 문제 꾸러미 세트 id(2026-12-19)
  if (!lessons.length && !kinds.length && !sets.length) return null;
  if (oneGrade && tablesOf(lessons).length > 1) return null;
  const out = { v: 2 };
  if (lessons.length) out.lessons = sortLessons(lessons);
  if (kinds.length) out.kinds = kinds;
  if (sets.length) out.sets = sets;
  return out;
}

/** 문제 꾸러미 세트(docs/문제-꾸러미-설계.md): 꾸러미 { sets: [세트 id] }, 한 꾸러미에 20개까지 */
export const MAX_SETS = 20;
const isSetId = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const ORDER = {};
Object.keys(LESSON).forEach((id, i) => { ORDER[id] = i; });
const sortLessons = (ids) => [...ids].sort((a, b) => ORDER[a] - ORDER[b]);

/** 꾸러미에서 나올 수 있는 유형 id 들(중복 없음, 차시 순). 세트만 있는 꾸러미면 빈 목록 */
export function kindsOf(pack) {
  const p = normPack(pack) || DEFAULT_PACK;
  return uniq([...(p.lessons || []).flatMap((id) => LESSON[id].lesson.kinds), ...(p.kinds || [])]);
}

/** 고르기 화면·요약에 보이는 이름: "1학년"·"5~6학년", "1학기"·"수와 연산" */
export const gradeLabel = (g) => g.label || `${g.grade}학년`;
export const semLabel = (s) => s.label || `${s.sem}학기`;

/** 꾸러미를 사람이 읽는 한 줄로: "1-1 3단원 덧셈과 뺄셈(2·4차시) · 2-2 2단원 곱셈구구" */
export function packLabel(pack) {
  const p = normPack(pack) || DEFAULT_PACK;
  const parts = [];
  if (p.lessons) {
    const byUnit = new Map();
    for (const id of p.lessons) {
      const { unit } = LESSON[id];
      if (!byUnit.has(unit.id)) byUnit.set(unit.id, []);
      byUnit.get(unit.id).push(LESSON[id].lesson);
    }
    for (const [uid, ls] of byUnit) {
      const { unit, sem, grade } = UNIT[uid];
      const all = ls.length === lessonsOfUnit(uid).length;
      if (grade.std) parts.push(`${gradeLabel(grade)} ${unit.name}${all ? "" : `(${ls.map((l) => l.id).join(", ")})`}`);
      else parts.push(`${grade.grade}-${sem.sem}${grade.pubShort ? `(${grade.pubShort})` : ""} ${unit.no}단원 ${unit.name}${all ? "" : `(${ls.map((l) => l.no).join(", ")}차시)`}`);
    }
  }
  if (p.kinds) parts.push(p.kinds.map((k) => KIND[k].label).join(", "));
  if (p.sets) parts.push(`내 문제 세트 ${p.sets.length}개`);
  return parts.join(" · ");
}

/** 문제 하나: { t: "7 + 8", a: 15, k: "add.1d.carry" }. 화면에는 t 뒤에 " = ?" 를 붙여 보여 준다. 같은 rnd 면 같은 문제 */
export function makeQuestion(pack, rnd = Math.random, { sets } = {}) {
  const p = normPack(pack);
  // 문제 꾸러미 세트 문제: sets = { 세트 id: [{ kind, prompt, choices, answers }] }(서버는 loadSets 로 읽어 넘김). 수학 차시와 함께면 반반
  const items = p?.sets && sets ? p.sets.flatMap((id) => (Array.isArray(sets[id]) ? sets[id] : [])) : [];
  const kinds = p && !p.lessons && !p.kinds ? [] : kindsOf(pack);
  if (items.length && (!kinds.length || rnd() < 0.5)) return setQuestion(items[Math.floor(rnd() * items.length)]);
  const ks = kinds.length ? kinds : kindsOf(DEFAULT_PACK);   // 세트만 골랐는데 세트 문제를 받지 못했으면 기본 문제
  const k = ks[Math.floor(rnd() * ks.length)];
  const q = KIND[k].gen(rnd);
  return { ...q, k, s: questionText(q) };
}

/** 세트 문제 하나 → 문제 모양. 단답 f "text"(정답 여러 개 a), 객관식·OX f "choice"(보기 c, 정답 a). 문구는 그대로(" = ?" 없음) */
export function setQuestion(it) {
  const t = String(it?.prompt ?? "").trim();
  const ans = (Array.isArray(it?.answers) ? it.answers : []).map((x) => String(x).trim()).filter(Boolean);
  if (it?.kind === "ox") return { t, s: t, a: ans[0] === "X" ? "X" : "O", f: "choice", c: ["O", "X"], k: "set.ox" };
  if (it?.kind === "choice") return { t, s: t, a: ans[0] ?? "", f: "choice", c: (it.choices || []).map(String), k: "set.choice" };
  return { t, s: t, a: ans, f: "text", k: "set.short" };
}

/** 단답 채점용으로 다듬기: 앞뒤·가운데 빈칸 없애고 영문은 소문자(띄어쓰기·대소문자 무시) */
export const normText = (v) => String(v ?? "").normalize("NFC").replace(/\s+/g, "").toLowerCase();


/** 문제 여러 개(한꺼번에 보여 주는 화면: 모둠원이 다음 문제를 미리 풀기 등) */
export function makeQuestions(pack, n, rnd = Math.random, opt = {}) {
  return Array.from({ length: Math.max(0, Math.min(50, Math.floor(n) || 0)) }, () => makeQuestion(pack, rnd, opt));
}

/**
 * 정답 글자(틀렸을 때 보여 주기·교사 미리 보기). 정수 "15", 소수 "2.4", 분수는 1보다 크면 대분수 "2 5/12" 아니면 "5/12", 두 칸 "4시간 15분".
 * { rich: true } 면 분수를 [2 5/12] 로(quiz-answer.js 의 renderQuestion 이 쌓은 분수로 그림). 단위(도형 문제 q.u 글자)는 붙이지 않는다.
 * (섬피스 rules.js 의 answerText 를 옮김, 2026-12-19)
 */
export function answerText(q, { rich = false } = {}) {
  if (!q) return "";
  if (q.f === "frac") {
    const [n, d] = Array.isArray(q.a) ? q.a : [0, 1];
    if (!d) return "";
    const w = Math.floor(n / d), r = n % d;
    if (!r) return String(w);
    const t = w ? `${w} ${r}/${d}` : `${r}/${d}`;
    return rich ? `[${t}]` : t;
  }
  if (q.f === "two") { const a = Array.isArray(q.a) ? q.a : [], u = Array.isArray(q.u) ? q.u : ["", ""]; return `${a[0] ?? ""}${u[0] || ""} ${a[1] ?? ""}${u[1] || ""}`.trim(); }
  if (q.f === "text") return String((Array.isArray(q.a) ? q.a[0] : q.a) ?? "");
  return String(q.a ?? "");
}

/** 학생에게 보낼 문제: 정답 a 는 빼고 글자·답 형식·보기·그림만. n = 문제 번호(서버가 이 번호로 답을 맞춰 봄, 없으면 넣지 않음) */
export function publicQuestion(q, n) {
  if (!q) return null;
  const out = n === undefined ? { t: q.t, s: q.s ?? questionText(q) } : { n, t: q.t, s: q.s ?? questionText(q) };
  for (const k of ["f", "u", "c", "g", "lowest", "mixed"]) if (q[k] !== undefined) out[k] = q[k];
  return out;
}

/** 학생이 보낸 답을 채점할 모양으로 다듬기(서버에서 isRight 전에, 글자 길이 제한): 글자 · 분수 { w, n, d } · 두 칸 [앞, 뒤] */
export function cleanAnswer(v) {
  const s = (x) => String(x ?? "").slice(0, 12);
  if (Array.isArray(v)) return v.slice(0, 2).map(s);
  if (v && typeof v === "object") return { w: s(v.w), n: s(v.n), d: s(v.d) };
  return String(v ?? "").slice(0, 60);   // 단답(문제 꾸러미)은 60자까지
}


const gcdN = (a, b) => (b ? gcdN(b, a % b) : a);
const digitsOnly = (v) => String(v ?? "").trim().replace(/,/g, "");

/** 분수 답 읽기: { w, n, d }(입력칸) 또는 "2 10/24"·"29/12"·"3"(글자) → { w, n, d } 정수, 못 읽으면 null */
export function readFraction(v) {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const w = digitsOnly(v.w), n = digitsOnly(v.n), d = digitsOnly(v.d);
    if (![w, n, d].every((x) => x === "" || /^\d{1,6}$/.test(x))) return null;
    if (n === "" && d === "") return w === "" ? null : { w: Number(w), n: 0, d: 1 };
    if (n === "" || d === "" || Number(d) === 0) return null;
    return { w: Number(w || 0), n: Number(n), d: Number(d) };
  }
  const m = digitsOnly(v).match(/^(?:(\d{1,6})\s+)?(\d{1,6})(?:\/(\d{1,6}))?$/);
  if (!m) return null;
  if (m[3] === undefined) return m[1] === undefined ? { w: Number(m[2]), n: 0, d: 1 } : null;
  if (Number(m[3]) === 0) return null;
  return { w: Number(m[1] || 0), n: Number(m[2]), d: Number(m[3]) };
}

/** 학생이 낸 답이 맞는지. 답 형식은 q.f 를 따른다:
 *  (없음) 정수 — "15", 15, "10,000"
 *  "frac" — { w, n, d } 또는 "2 5/12". 크기가 같으면 맞음(가분수·약분 안 한 답 포함). q.lowest 면 기약분수만, q.mixed 면 대분수(분자 < 분모)만
 *  "dec"  — "2.4"·"2.40"·2.4
 *  "two"  — [4, 15] 또는 "4,15"·"4 15"
 *  "choice" — 고른 보기 글자(q.c 의 하나, 예: "[7/4]"·"약 800"·">") */
export function isRight(q, input) {
  if (!q) return false;
  if (q.f === "text") { const x = normText(input); return !!x && (Array.isArray(q.a) ? q.a : [q.a]).some((a) => normText(a) === x); }
  if (q.f === "choice") return typeof input === "string" && input.trim() === String(q.a);
  if (q.f === "frac") {
    const x = readFraction(input), [an, ad] = q.a || [];
    if (!x || !ad) return false;
    if ((x.w * x.d + x.n) * ad !== an * x.d) return false;
    if (q.lowest && x.n && gcdN(x.n, x.d) !== 1) return false;
    if (q.mixed && x.n >= x.d) return false;
    return true;
  }
  if (q.f === "dec") {
    const s = digitsOnly(input);
    if (!/^\d{1,9}(\.\d{1,6})?$/.test(s)) return false;
    const [ai, af = ""] = String(q.a).split("."), [si, sf = ""] = s.split("."), len = Math.max(af.length, sf.length);
    return BigInt(ai + af.padEnd(len, "0")) === BigInt(si + sf.padEnd(len, "0"));
  }
  if (q.f === "two") {
    const parts = Array.isArray(input) ? input.map(digitsOnly) : String(input ?? "").trim().split(/[\s,]+/);   // 쉼표는 칸 나눔
    return parts.length === 2 && parts.every((p) => /^\d{1,6}$/.test(p)) && Number(parts[0]) === q.a[0] && Number(parts[1]) === q.a[1];
  }
  const s = digitsOnly(input);   // "10,000" 도 받음
  if (!/^\d{1,9}$/.test(s)) return false;
  return Number(s) === q.a;
}
