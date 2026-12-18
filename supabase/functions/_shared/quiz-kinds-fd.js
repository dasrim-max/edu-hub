// 쌤허브 문제 만들기: 분수·소수·두 칸 답 문제 유형(순수 함수). quiz-kinds.js 가 이 목록을 합친다.
// 답 형식(q.f):
//   "frac" — q.a = [분자, 분모](기약, 가분수 꼴). q.lowest = true 면 기약분수만 맞음("기약분수로" 문제), q.mixed = true 면 대분수만 맞음.
//            그 밖에는 크기가 같은 분수·가분수·대분수 모두 맞음(2022 개정 교육과정 고려 사항: 기약분수를 요구하지 않으면 허용).
//   "dec"  — q.a = "2.4" 처럼 끝 0 을 뺀 글자. 2.40 도 맞음.
//   "two"  — q.a = [앞, 뒤], q.u = ["시간", "분"] 처럼 두 칸 단위.
// 문제 글자(q.t)에서 분수는 [2 5/12]·[3/4] 처럼 대괄호로 쓴다 — 화면은 quiz-answer.js 의 renderQuestion 이 교과서처럼 쌓아 그리고,
//   글자만 필요하면 quiz.js 의 plainText 가 "2 5/12" 로 바꾼다.
// 서버 사본: supabase/functions/_shared/quiz-kinds-fd.js (똑같아야 함)

import { josa } from "./quiz-kinds-56.js";

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const gcdOf = gcd;
const lcm = (a, b) => (a * b) / gcd(a, b);

// ── 분수 도우미: [분자, 분모] 기약 가분수
const red = (n, d) => { const g = gcd(Math.abs(n), d) || 1; return [n / g, d / g]; };
const add = ([a, b], [c, d]) => red(a * d + c * b, b * d);
const sub = ([a, b], [c, d]) => red(a * d - c * b, b * d);
const mul = ([a, b], [c, d]) => red(a * c, b * d);
const div = ([a, b], [c, d]) => red(a * d, b * c);
const ofMixed = (w, n, d) => [w * d + n, d];
/** 문제 글자용 분수: fr(1, 2, 3) → "[1 2/3]", fr(0, 3, 4) → "[3/4]" */
const fr = (w, n, d) => (w ? `[${w} ${n}/${d}]` : `[${n}/${d}]`);
const frQ = (t, a, more = {}) => ({ t, a, f: "frac", ...more });

/** 분수 뒤 조사: 분수는 "4분의 3"처럼 분자를 마지막에 읽으므로 분자 소리로 고른다. pp(3, "을", "를") → "을" */
const pp = (n, withB, noB) => josa(n, withB, noB).slice(String(n).length);

/** 진분수 하나(분모 lo~hi) */
/** 기약 진분수(문제에 2/6 같은 약분 전 분수가 나오지 않게) */
function proper(r, lo = 3, hi = 12) { for (;;) { const d = int(r, lo, hi), n = int(r, 1, d - 1); if (gcd(n, d) === 1) return [n, d]; } }
/** 분모가 다른 진분수 두 개(최소공배수 60 이하) */
function twoDen(r) {
  for (;;) { const b = int(r, 2, 12), d = int(r, 2, 12); if (b !== d && lcm(b, d) <= 60) return [[int(r, 1, b - 1), b], [int(r, 1, d - 1), d]]; }
}
const bigger = (x, y) => x[0] * y[1] > y[0] * x[1];

// ── 소수 도우미: 정수로 계산하고 글자로 바꾼다
/** n / 10^p 를 끝 0 없는 글자로: dec(240, 2) → "2.4" */
function dec(n, p) {
  if (!p) return String(n);
  const s = String(Math.abs(n)).padStart(p + 1, "0"), w = s.slice(0, -p), f = s.slice(-p).replace(/0+$/, "");
  return (n < 0 ? "-" : "") + (f ? `${w}.${f}` : w);
}
const decQ = (t, a) => ({ t, a, f: "dec" });
/** 끝자리가 0 이 아닌 수(소수로 보일 때 자릿수가 줄지 않게): 1.2·0.35 는 되고 1.0·0.30 은 안 됨 */
function nz(r, lo, hi) { for (;;) { const n = int(r, lo, hi); if (n % 10) return n; } }

// ── 두 칸 도우미
const twoQ = (t, a, u) => ({ t, a, f: "two", u });
function twoUnit(r, big, small, per, op, maxBig) {
  const a = int(r, 1, maxBig) * per + int(r, 1, per - 1), b = int(r, 1, maxBig) * per + int(r, 1, per - 1);
  const [x, y] = op === "+" ? [a, b] : [Math.max(a, b), Math.min(a, b)];
  if (op === "−" && x === y) return twoUnit(r, big, small, per, op, maxBig);
  const z = op === "+" ? x + y : x - y, show = (v) => `${Math.floor(v / per)}${big} ${v % per}${small}`;
  return twoQ(`${show(x)} ${op} ${show(y)} = □${big} □${small}`, [Math.floor(z / per), z % per], [big, small]);
}

export const KINDS_FD = [
  // ── 4수01-15 분모가 같은 분수의 덧셈과 뺄셈
  { id: "fr.add.same", label: "분모가 같은 진분수의 덧셈", ex: "2/7 + 3/7", gen: (r) => {
    const d = int(r, 3, 12), a = int(r, 1, d - 1), b = int(r, 1, d - 1); return frQ(`${fr(0, a, d)} + ${fr(0, b, d)}`, red(a + b, d));
  } },
  { id: "fr.sub.same", label: "분모가 같은 진분수의 뺄셈", ex: "5/7 − 2/7", gen: (r) => {
    const d = int(r, 3, 12), a = int(r, 2, d - 1), b = int(r, 1, a - 1); return frQ(`${fr(0, a, d)} − ${fr(0, b, d)}`, red(a - b, d));
  } },
  { id: "fr.add.msame", label: "분모가 같은 대분수의 덧셈", ex: "1 2/5 + 2 4/5", gen: (r) => {
    const d = int(r, 3, 12), x = ofMixed(int(r, 1, 5), int(r, 1, d - 1), d), y = ofMixed(int(r, 1, 4), int(r, 1, d - 1), d);
    return frQ(`${fr(Math.floor(x[0] / d), x[0] % d, d)} + ${fr(Math.floor(y[0] / d), y[0] % d, d)}`, add(x, y));
  } },
  { id: "fr.sub.msame", label: "분모가 같은 대분수의 뺄셈", ex: "3 1/5 − 1 3/5", gen: (r) => {
    for (;;) {
      const d = int(r, 3, 12), x = ofMixed(int(r, 2, 6), int(r, 1, d - 1), d), y = ofMixed(int(r, 1, 4), int(r, 1, d - 1), d);
      if (x[0] > y[0]) return frQ(`${fr(Math.floor(x[0] / d), x[0] % d, d)} − ${fr(Math.floor(y[0] / d), y[0] % d, d)}`, sub(x, y));
    }
  } },
  { id: "fr.sub.whole", label: "(자연수)−(분수)", ex: "3 − 1 2/5", gen: (r) => {
    const W = int(r, 2, 6), d = int(r, 3, 12), w = int(r, 0, W - 1), n = int(r, 1, d - 1); return frQ(`${W} − ${fr(w, n, d)}`, sub([W, 1], ofMixed(w, n, d)));
  } },
  // 차시가 더 잘게 나뉜 교과서용(천재 박만구 4-2 지도안: 합이 1보다 작은/큰 진분수 덧셈, 분수 부분끼리 뺄 수 있는/없는 대분수 뺄셈)
  { id: "fr.add.same.lt1", label: "합이 1보다 작은 (진분수)+(진분수)", ex: "2/7 + 3/7", gen: (r) => {
    const d = int(r, 3, 12), a = int(r, 1, d - 2), b = int(r, 1, d - 1 - a); return frQ(`${fr(0, a, d)} + ${fr(0, b, d)}`, red(a + b, d));
  } },
  { id: "fr.add.same.gt1", label: "합이 1보다 큰 (진분수)+(진분수)", ex: "5/7 + 4/7", gen: (r) => {
    const d = int(r, 3, 12), a = int(r, 2, d - 1), b = int(r, d - a + 1, d - 1); return frQ(`${fr(0, a, d)} + ${fr(0, b, d)}`, red(a + b, d));
  } },
  { id: "fr.sub.one", label: "1−(진분수)", ex: "1 − 3/5", gen: (r) => {
    const d = int(r, 2, 12), n = int(r, 1, d - 1); return frQ(`1 − ${fr(0, n, d)}`, red(d - n, d));
  } },
  { id: "fr.sub.msame.nb", label: "분수 부분끼리 뺄 수 있는 (대분수)−(대분수)", ex: "3 4/5 − 1 2/5", gen: (r) => {
    const d = int(r, 3, 12), W = int(r, 2, 6), w = int(r, 1, W - 1), n = int(r, 1, d - 1), m = int(r, 1, n);
    return frQ(`${fr(W, n, d)} − ${fr(w, m, d)}`, sub(ofMixed(W, n, d), ofMixed(w, m, d)));
  } },
  { id: "fr.sub.msame.b", label: "분수 부분끼리 뺄 수 없는 (대분수)−(대분수)", ex: "3 1/5 − 1 3/5", gen: (r) => {
    const d = int(r, 3, 12), W = int(r, 2, 6), w = int(r, 1, W - 1), n = int(r, 1, d - 2), m = int(r, n + 1, d - 1);
    return frQ(`${fr(W, n, d)} − ${fr(w, m, d)}`, sub(ofMixed(W, n, d), ofMixed(w, m, d)));
  } },
  // ── 6수01-06 약분과 통분
  { id: "fr.reduce", label: "기약분수로 나타내기", ex: "18/24를 기약분수로", gen: (r) => {
    for (;;) { const q = int(r, 3, 12), p = int(r, 1, q - 1), k = int(r, 2, 6); if (gcd(p, q) === 1) return frQ(`${fr(0, p * k, q * k)}${pp(p * k, "을", "를")} 기약분수로 나타내세요`, [p, q], { lowest: true }); }
  } },
  { id: "fr.lcd", label: "통분할 때 공통분모(최소공배수)", ex: "3/4와 5/6의 공통분모", gen: (r) => {
    const [x, y] = twoDen(r); return { t: `${fr(0, ...x)}${pp(x[0], "과", "와")} ${fr(0, ...y)}${pp(y[0], "을", "를")} 분모의 최소공배수로 통분할 때 공통분모는 얼마인가요?`, a: lcm(x[1], y[1]) };
  } },
  // ── 6수01-08 분모가 다른 분수의 덧셈과 뺄셈
  { id: "fr.add.diff", label: "분모가 다른 진분수의 덧셈", ex: "1/4 + 2/3", gen: (r) => { const [x, y] = twoDen(r); return frQ(`${fr(0, ...x)} + ${fr(0, ...y)}`, add(x, y)); } },
  { id: "fr.sub.diff", label: "분모가 다른 진분수의 뺄셈", ex: "3/4 − 1/6", gen: (r) => {
    for (;;) { const [x, y] = twoDen(r); if (bigger(x, y)) return frQ(`${fr(0, ...x)} − ${fr(0, ...y)}`, sub(x, y)); }
  } },
  { id: "fr.add.mdiff", label: "분모가 다른 대분수의 덧셈", ex: "1 2/3 + 2 3/4", gen: (r) => {
    const [x, y] = twoDen(r), w1 = int(r, 1, 4), w2 = int(r, 1, 4);
    return frQ(`${fr(w1, ...x)} + ${fr(w2, ...y)}`, add(ofMixed(w1, ...x), ofMixed(w2, ...y)));
  } },
  { id: "fr.sub.mdiff", label: "분모가 다른 대분수의 뺄셈", ex: "3 1/4 − 1 2/3", gen: (r) => {
    const [x, y] = twoDen(r), w1 = int(r, 2, 6), w2 = int(r, 1, w1 - 1);
    return frQ(`${fr(w1, ...x)} − ${fr(w2, ...y)}`, sub(ofMixed(w1, ...x), ofMixed(w2, ...y)));
  } },
  // 차시가 더 잘게 나뉜 교과서용(천재 한대희 5-1 지도 계획: 받아올림 없는/있는 진분수 덧셈, 받아내림 없는/있는 대분수 뺄셈 — 모두 분모가 다름)
  { id: "fr.add.diff.lt1", label: "받아올림이 없는 분모가 다른 진분수의 덧셈", ex: "1/4 + 2/5", gen: (r) => {
    for (;;) { const [x, y] = twoDen(r), s2 = add(x, y); if (s2[0] < s2[1]) return frQ(`${fr(0, ...x)} + ${fr(0, ...y)}`, s2); }
  } },
  { id: "fr.add.diff.gt1", label: "받아올림이 있는 분모가 다른 진분수의 덧셈", ex: "3/4 + 2/3", gen: (r) => {
    for (;;) { const [x, y] = twoDen(r), s2 = add(x, y); if (s2[0] > s2[1]) return frQ(`${fr(0, ...x)} + ${fr(0, ...y)}`, s2); }
  } },
  { id: "fr.sub.mdiff.nb", label: "받아내림이 없는 분모가 다른 대분수의 뺄셈", ex: "3 3/4 − 1 1/6", gen: (r) => {
    for (;;) { const [x, y] = twoDen(r); if (!bigger(x, y)) continue; const w1 = int(r, 2, 6), w2 = int(r, 1, w1 - 1);
      return frQ(`${fr(w1, ...x)} − ${fr(w2, ...y)}`, sub(ofMixed(w1, ...x), ofMixed(w2, ...y))); }
  } },
  { id: "fr.sub.mdiff.b", label: "받아내림이 있는 분모가 다른 대분수의 뺄셈", ex: "3 1/4 − 1 2/3", gen: (r) => {
    for (;;) { const [x, y] = twoDen(r); if (!bigger(y, x)) continue; const w1 = int(r, 2, 6), w2 = int(r, 1, w1 - 1);
      return frQ(`${fr(w1, ...x)} − ${fr(w2, ...y)}`, sub(ofMixed(w1, ...x), ofMixed(w2, ...y))); }
  } },
  // ── 6수01-09 분수의 곱셈
  { id: "fr.mul.fn", label: "(분수)×(자연수)", ex: "3/4 × 6", gen: (r) => { const x = proper(r), k = int(r, 2, 9); return frQ(`${fr(0, ...x)} × ${k}`, mul(x, [k, 1])); } },
  { id: "fr.mul.nf", label: "(자연수)×(분수)", ex: "8 × 2/3", gen: (r) => { const x = proper(r), k = int(r, 2, 9); return frQ(`${k} × ${fr(0, ...x)}`, mul([k, 1], x)); } },
  { id: "fr.mul.mn", label: "(대분수)×(자연수)", ex: "2 1/3 × 4", gen: (r) => { const x = proper(r, 2, 9), w = int(r, 1, 4), k = int(r, 2, 9); return frQ(`${fr(w, ...x)} × ${k}`, mul(ofMixed(w, ...x), [k, 1])); } },
  { id: "fr.mul.nm", label: "(자연수)×(대분수)", ex: "3 × 1 2/5", gen: (r) => { const x = proper(r, 2, 9), w = int(r, 1, 4), k = int(r, 2, 9); return frQ(`${k} × ${fr(w, ...x)}`, mul([k, 1], ofMixed(w, ...x))); } },
  { id: "fr.mul.ff", label: "(진분수)×(진분수)", ex: "2/3 × 3/5", gen: (r) => { const x = proper(r, 2, 9), y = proper(r, 2, 9); return frQ(`${fr(0, ...x)} × ${fr(0, ...y)}`, mul(x, y)); } },
  { id: "fr.mul.three", label: "세 분수의 곱셈", ex: "1/2 × 2/3 × 3/4", gen: (r) => {
    const x = proper(r, 2, 7), y = proper(r, 2, 7), z = proper(r, 2, 7); return frQ(`${fr(0, ...x)} × ${fr(0, ...y)} × ${fr(0, ...z)}`, mul(mul(x, y), z));
  } },
  { id: "fr.mul.mixed", label: "대분수의 곱셈", ex: "1 1/2 × 2 2/3", gen: (r) => {
    const x = proper(r, 2, 6), y = proper(r, 2, 6), w1 = int(r, 1, 3), w2 = int(r, 0, 2);
    return frQ(`${fr(w1, ...x)} × ${fr(w2, ...y)}`, mul(ofMixed(w1, ...x), ofMixed(w2, ...y)));
  } },
  // ── 6수01-10·11 분수의 나눗셈
  { id: "fr.divnn", label: "(자연수)÷(자연수)의 몫을 분수로", ex: "3 ÷ 4의 몫을 분수로", gen: (r) => {
    for (;;) { const a = int(r, 1, 20), b = int(r, 2, 9); if (a % b) return frQ(`${a} ÷ ${b}의 몫을 분수로 나타내세요`, red(a, b)); }
  } },
  // 천재 한대희 6-1 지도 계획: 몫이 1보다 작은/큰 경우로 차시가 나뉨
  { id: "fr.divnn.lt1", label: "몫이 1보다 작은 (자연수)÷(자연수)를 분수로", ex: "3 ÷ 4의 몫을 분수로", gen: (r) => {
    const b = int(r, 2, 9), a = int(r, 1, b - 1); return frQ(`${a} ÷ ${b}의 몫을 분수로 나타내세요`, red(a, b));
  } },
  { id: "fr.divnn.gt1", label: "몫이 1보다 큰 (자연수)÷(자연수)를 분수로", ex: "7 ÷ 3의 몫을 분수로", gen: (r) => {
    for (;;) { const b = int(r, 2, 9), a = int(r, b + 1, 30); if (a % b) return frQ(`${a} ÷ ${b}의 몫을 분수로 나타내세요`, red(a, b)); }
  } },
  { id: "fr.div.fn", label: "(분수)÷(자연수)", ex: "4/5 ÷ 2", gen: (r) => { const x = proper(r), k = int(r, 2, 9); return frQ(`${fr(0, ...x)} ÷ ${k}`, div(x, [k, 1])); } },
  { id: "fr.div.imp", label: "(가분수)÷(자연수)", ex: "9/4 ÷ 3", gen: (r) => {
    for (;;) { const d = int(r, 2, 9), n = int(r, d + 1, 3 * d); if (n % d === 0 || gcdOf(n, d) !== 1) continue; const k = int(r, 2, 9); return frQ(`${fr(0, n, d)} ÷ ${k}`, div([n, d], [k, 1])); }
  } },
  { id: "fr.div.mn", label: "(대분수)÷(자연수)", ex: "2 2/5 ÷ 3", gen: (r) => { const x = proper(r, 2, 9), w = int(r, 1, 4), k = int(r, 2, 9); return frQ(`${fr(w, ...x)} ÷ ${k}`, div(ofMixed(w, ...x), [k, 1])); } },
  { id: "fr.div.nf", label: "(자연수)÷(분수)", ex: "6 ÷ 3/4", gen: (r) => { const x = proper(r, 2, 9), k = int(r, 1, 9); return frQ(`${k} ÷ ${fr(0, ...x)}`, div([k, 1], x)); } },
  { id: "fr.div.ff", label: "(분수)÷(분수)", ex: "3/4 ÷ 2/5", gen: (r) => { const x = proper(r, 2, 9), y = proper(r, 2, 9); return frQ(`${fr(0, ...x)} ÷ ${fr(0, ...y)}`, div(x, y)); } },
  // 천재 한대희 6-2 지도 계획: 분모가 같은(분자끼리 나누어떨어짐/아님)·분모가 다른 (분수)÷(분수)로 차시가 나뉨
  { id: "fr.div.same.e", label: "분자끼리 나누어떨어지는 분모가 같은 (분수)÷(분수)", ex: "6/7 ÷ 2/7", gen: (r) => {
    for (;;) { const d = int(r, 3, 12), b = int(r, 1, Math.floor((d - 1) / 2)), a = b * int(r, 2, Math.floor((d - 1) / b)); if (a < d) return frQ(`${fr(0, a, d)} ÷ ${fr(0, b, d)}`, red(a, b)); }
  } },
  { id: "fr.div.same.r", label: "분자끼리 나누어떨어지지 않는 분모가 같은 (분수)÷(분수)", ex: "5/9 ÷ 2/9", gen: (r) => {
    for (;;) { const d = int(r, 4, 12), a = int(r, 1, d - 1), b = int(r, 2, d - 1); if (a !== b && a % b) return frQ(`${fr(0, a, d)} ÷ ${fr(0, b, d)}`, red(a, b)); }
  } },
  { id: "fr.div.diff", label: "분모가 다른 (분수)÷(분수)", ex: "3/4 ÷ 2/5", gen: (r) => {
    for (;;) { const x = proper(r, 2, 9), y = proper(r, 2, 9); if (x[1] !== y[1]) return frQ(`${fr(0, ...x)} ÷ ${fr(0, ...y)}`, div(x, y)); }
  } },
  { id: "fr.div.mixed", label: "대분수의 나눗셈", ex: "2 1/4 ÷ 3/4", gen: (r) => {
    const x = proper(r, 2, 9), y = proper(r, 2, 9), w = int(r, 1, 3); return frQ(`${fr(w, ...x)} ÷ ${fr(0, ...y)}`, div(ofMixed(w, ...x), y));
  } },
  // ── 6수02-03 비율
  { id: "ratio.frac", label: "비율을 분수로", ex: "8에 대한 6의 비율", gen: (r) => {
    const b = int(r, 2, 20), a = int(r, 1, 20); return frQ(`${b}에 대한 ${a}의 비율을 분수로 나타내세요`, red(a, b));
  } },
  { id: "ratio.pct", label: "비율을 백분율로", ex: "3/4을 백분율로", gen: (r) => {
    const d = pick(r, [2, 4, 5, 10, 20, 25, 50]), n = int(r, 1, d - 1); return { t: `비율 ${fr(0, n, d)}${pp(n, "을", "를")} 백분율로 나타내면 몇 %인가요?`, a: (n * 100) / d };
  } },
  // ── 4수01-16 소수의 덧셈과 뺄셈 (소수 두 자리까지)
  { id: "dec.add1", label: "소수 한 자리 수의 덧셈", ex: "0.7 + 0.5", gen: (r) => { const a = nz(r, 1, 99), b = nz(r, 1, 99); return decQ(`${dec(a, 1)} + ${dec(b, 1)}`, dec(a + b, 1)); } },
  { id: "dec.add2", label: "소수 두 자리 수의 덧셈", ex: "1.25 + 0.48", gen: (r) => { const a = nz(r, 1, 999), b = nz(r, 1, 999); return decQ(`${dec(a, 2)} + ${dec(b, 2)}`, dec(a + b, 2)); } },
  { id: "dec.sub1", label: "소수 한 자리 수의 뺄셈", ex: "1.2 − 0.5", gen: (r) => { const a = nz(r, 2, 99), b = nz(r, 1, a - 1); return decQ(`${dec(a, 1)} − ${dec(b, 1)}`, dec(a - b, 1)); } },
  { id: "dec.sub2", label: "소수 두 자리 수의 뺄셈", ex: "2.35 − 1.48", gen: (r) => { const a = nz(r, 11, 999), b = nz(r, 1, a - 1); return decQ(`${dec(a, 2)} − ${dec(b, 2)}`, dec(a - b, 2)); } },
  // ── 6수01-13 소수의 곱셈
  { id: "dec.mul.dn", label: "(소수)×(자연수)", ex: "0.6 × 4", gen: (r) => { const p = int(r, 1, 2), a = nz(r, 1, p === 1 ? 99 : 999), k = int(r, 2, 9); return decQ(`${dec(a, p)} × ${k}`, dec(a * k, p)); } },
  { id: "dec.mul.nd", label: "(자연수)×(소수)", ex: "7 × 0.3", gen: (r) => { const p = int(r, 1, 2), a = nz(r, 1, p === 1 ? 99 : 999), k = int(r, 2, 9); return decQ(`${k} × ${dec(a, p)}`, dec(a * k, p)); } },
  { id: "dec.mul.dd", label: "(소수)×(소수)", ex: "0.4 × 0.7, 1.2 × 2.5", gen: (r) => { const a = nz(r, 1, 99), b = nz(r, 1, 99); return decQ(`${dec(a, 1)} × ${dec(b, 1)}`, dec(a * b, 2)); } },
  // 천재 한대희 5-2 지도 계획: 소수 한 자리/두 자리, 자릿수가 다른 (소수)×(소수)로 차시가 나뉨
  { id: "dec.mul.dn1", label: "(소수 한 자리 수)×(자연수)", ex: "0.6 × 4", gen: (r) => { const a = nz(r, 1, 99), k = int(r, 2, 9); return decQ(`${dec(a, 1)} × ${k}`, dec(a * k, 1)); } },
  { id: "dec.mul.dn2", label: "(소수 두 자리 수)×(자연수)", ex: "1.25 × 3", gen: (r) => { const a = nz(r, 1, 999), k = int(r, 2, 9); return decQ(`${dec(a, 2)} × ${k}`, dec(a * k, 2)); } },
  { id: "dec.mul.nd1", label: "(자연수)×(소수 한 자리 수)", ex: "7 × 0.3", gen: (r) => { const a = nz(r, 1, 99), k = int(r, 2, 9); return decQ(`${k} × ${dec(a, 1)}`, dec(a * k, 1)); } },
  { id: "dec.mul.nd2", label: "(자연수)×(소수 두 자리 수)", ex: "4 × 0.35", gen: (r) => { const a = nz(r, 1, 999), k = int(r, 2, 9); return decQ(`${k} × ${dec(a, 2)}`, dec(a * k, 2)); } },
  { id: "dec.mul.ddx", label: "자릿수가 서로 다른 (소수)×(소수)", ex: "1.2 × 0.35", gen: (r) => {
    const a = nz(r, 1, 99), b = nz(r, 1, 299); return r() < 0.5 ? decQ(`${dec(a, 1)} × ${dec(b, 2)}`, dec(a * b, 3)) : decQ(`${dec(b, 2)} × ${dec(a, 1)}`, dec(a * b, 3));
  } },
  { id: "dec.mul.shift", label: "곱의 소수점 위치", ex: "3.47 × 100, 52 × 0.01", gen: (r) => {
    const p = pick(r, [1, 2, 3]);
    if (r() < 0.5) { const a = nz(r, 101, 999), q = int(r, 1, 2); return decQ(`${dec(a, q)} × ${10 ** p}`, dec(a * 10 ** p, q)); }
    const a = int(r, 1, 999); return decQ(`${a} × ${dec(1, p)}`, dec(a, p));
  } },
  // ── 6수01-14·15 소수의 나눗셈
  { id: "dec.divnn", label: "(자연수)÷(자연수)의 몫을 소수로", ex: "7 ÷ 4", gen: (r) => {
    for (;;) { const b = pick(r, [2, 4, 5, 8]), a = int(r, 1, 30); if (a % b) { const s = 1000; return decQ(`${a} ÷ ${b}의 몫을 소수로 나타내세요`, dec((a * s) / b, 3)); } }
  } },
  { id: "dec.div.dn", label: "(소수)÷(자연수)", ex: "8.4 ÷ 3", gen: (r) => { const k = int(r, 2, 9), y = nz(r, 1, 999), p = 2; return decQ(`${dec(y * k, p)} ÷ ${k}`, dec(y, p)); } },
  // 천재 한대희 6-1 지도 계획: (소수)÷(자연수)를 다섯 경우로 나눔. 몫·나눠지는 수는 100배(소수 두 자리)로 다룬다
  { id: "dec.div.dn.e", label: "각 자리에서 나누어떨어지는 (소수)÷(자연수)", ex: "6.48 ÷ 2", gen: (r) => {
    for (;;) {
      const k = int(r, 2, 4), top = Math.floor(9 / k), p = int(r, 1, 2), n = p + 1;
      const ds = Array.from({ length: n }, (_, i) => (i === 0 ? int(r, 1, top) : int(r, i === n - 1 ? 1 : 0, top)));
      const q = Number(ds.join("")); return decQ(`${dec(q * k, p)} ÷ ${k}`, dec(q, p));
    }
  } },
  { id: "dec.div.dn.ne", label: "각 자리에서 나누어떨어지지 않는 (소수)÷(자연수)", ex: "8.4 ÷ 3", gen: (r) => {
    for (;;) {
      const k = int(r, 2, 9), p = int(r, 1, 2), q = nz(r, 10 ** p + 1, 10 ** p * 20 - 1), d = q * k;
      if (d % 10 === 0 || Math.floor(q / 10 ** (p - 1)) % 10 === 0) continue;   // 0 을 내리는 경우·몫 소수 첫째 자리 0 은 따로
      if (String(d).split("").every((c) => Number(c) % k === 0)) continue;   // 각 자리에서 나누어떨어지면 따로
      return decQ(`${dec(d, p)} ÷ ${k}`, dec(q, p));
    }
  } },
  { id: "dec.div.dn.lt1", label: "몫이 1보다 작은 (소수)÷(자연수)", ex: "2.45 ÷ 5", gen: (r) => {
    for (;;) { const k = int(r, 2, 9), q = nz(r, 11, 99), d = q * k; if (d % 10 && Math.floor(q / 10)) return decQ(`${dec(d, 2)} ÷ ${k}`, dec(q, 2)); }
  } },
  { id: "dec.div.dn.z", label: "소수점 아래 0을 내려 계산하는 (소수)÷(자연수)", ex: "6.3 ÷ 2", gen: (r) => {
    for (;;) { const k = pick(r, [2, 4, 5, 6, 8]), a = nz(r, 11, 199); if ((a * 10) % k === 0 && a % k) return decQ(`${dec(a, 1)} ÷ ${k}`, dec((a * 10) / k, 2)); }
  } },
  { id: "dec.div.dn.0", label: "몫의 소수 첫째 자리에 0이 있는 (소수)÷(자연수)", ex: "8.16 ÷ 4", gen: (r) => {
    for (;;) { const k = int(r, 2, 9), q = int(r, 1, 9) * 100 + int(r, 1, 9), d = q * k; if (d % 10) return decQ(`${dec(d, 2)} ÷ ${k}`, dec(q, 2)); }
  } },
  { id: "dec.div.dd", label: "(소수)÷(소수)", ex: "4.8 ÷ 1.2", gen: (r) => { const e = nz(r, 2, 49), q = int(r, 2, 30); return decQ(`${dec(e * q, 1)} ÷ ${dec(e, 1)}`, String(q)); } },
  // 천재 한대희 6-2 지도 계획: 소수 두 자리끼리, 자릿수가 다른 (소수)÷(소수), 몫을 반올림, 남는 양
  { id: "dec.div.dd2", label: "(소수 두 자리 수)÷(소수 두 자리 수)", ex: "1.56 ÷ 0.12", gen: (r) => {
    for (;;) { const e = nz(r, 2, 99), q = int(r, 2, 30), d = e * q; if (d % 10) return decQ(`${dec(d, 2)} ÷ ${dec(e, 2)}`, String(q)); }
  } },
  { id: "dec.div.ddx", label: "자릿수가 다른 (소수)÷(소수)", ex: "3.84 ÷ 1.2", gen: (r) => {
    for (;;) { const e = nz(r, 2, 49), q = nz(r, 11, 99), d = e * q; if (d % 10) return decQ(`${dec(d, 2)} ÷ ${dec(e, 1)}`, dec(q, 1)); }
  } },
  { id: "dec.div.round", label: "나눗셈의 몫을 반올림하여 나타내기", ex: "7 ÷ 3의 몫을 반올림하여 소수 첫째 자리까지", gen: (r) => {
    for (;;) {
      const k = pick(r, [3, 6, 7, 9, 11, 12]), A = nz(r, 11, 299), p = int(r, 1, 2);   // A 는 나눠지는 수의 10배
      const N = A * 10 ** p, D = 10 * k; if ((N * 10) % D === 0) continue;               // 반올림할 자리 아래까지 나누어떨어지면 다시
      const q = Math.floor((2 * N + D) / (2 * D));
      return decQ(`${dec(A, 1)} ÷ ${k}의 몫을 반올림하여 소수 ${p === 1 ? "첫째" : "둘째"} 자리까지 나타내세요`, dec(q, p));
    }
  } },
  { id: "dec.div.rem", label: "나누어 주고 남는 양 (몫을 자연수까지)", ex: "8.5 ÷ 3 → 남는 양 2.5", gen: (r) => {
    for (;;) {
      const k = int(r, 2, 9), A = nz(r, 21, 999), q = Math.floor(A / (10 * k)), rem = A - q * 10 * k; if (q < 1 || rem <= 0) continue;
      const [thing, u, j] = pick(r, [["주스", "L", "를"], ["리본", "m", "를"], ["설탕", "kg", "을"], ["물", "L", "를"], ["끈", "m", "를"]]);   // 리터·미터 → 를, 킬로그램 → 을
      return decQ(`${thing} ${dec(A, 1)}${u}${j} 한 사람에게 ${k}${u}씩 나누어 줄 때, 나누어 주고 남는 양은 몇 ${u}인가요?`, dec(rem, 1));
    }
  } },
  { id: "dec.div.nd", label: "(자연수)÷(소수)", ex: "6 ÷ 1.5", gen: (r) => {
    for (;;) { const e = pick(r, [2, 4, 5, 15, 25, 12, 8]), q = int(r, 2, 40); if ((e * q) % 10 === 0) return decQ(`${(e * q) / 10} ÷ ${dec(e, 1)}`, String(q)); }
  } },
  // ── 6수03-16 원주와 원의 넓이 (원주율 3.14)
  { id: "circ.c", label: "원주 구하기 (원주율 3.14)", ex: "지름 8cm인 원의 원주", gen: (r) => {
    const d = int(r, 2, 20); return decQ(`지름이 ${d}cm인 원의 원주는 몇 cm인가요? (원주율 3.14)`, dec(d * 314, 2));
  } },
  { id: "circ.a", label: "원의 넓이 (원주율 3.14)", ex: "반지름 5cm인 원의 넓이", gen: (r) => {
    const rr = int(r, 2, 10); return decQ(`반지름이 ${rr}cm인 원의 넓이는 몇 cm²인가요? (원주율 3.14)`, dec(rr * rr * 314, 2));
  } },
  // ── 4수03-14·19·23 두 칸 답: 시간·들이·무게의 덧셈과 뺄셈
  { id: "two.time.add", label: "시간의 덧셈 (몇 시간 몇 분, 몇 분 몇 초)", ex: "2시간 40분 + 1시간 35분", gen: (r) => (r() < 0.5 ? twoUnit(r, "시간", "분", 60, "+", 5) : twoUnit(r, "분", "초", 60, "+", 9)) },
  { id: "two.time.sub", label: "시간의 뺄셈 (몇 시간 몇 분, 몇 분 몇 초)", ex: "4시간 10분 − 1시간 35분", gen: (r) => (r() < 0.5 ? twoUnit(r, "시간", "분", 60, "−", 5) : twoUnit(r, "분", "초", 60, "−", 9)) },
  { id: "two.vol", label: "들이의 덧셈과 뺄셈 (L·mL)", ex: "1L 500mL + 2L 700mL", gen: (r) => twoUnit(r, "L", "mL", 1000, pick(r, ["+", "−"]), 6) },
  { id: "two.wt", label: "무게의 덧셈과 뺄셈 (kg·g)", ex: "3kg 400g − 1kg 800g", gen: (r) => twoUnit(r, "kg", "g", 1000, pick(r, ["+", "−"]), 6) },
];
