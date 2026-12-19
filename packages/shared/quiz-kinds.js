// 쌤허브 문제 만들기: 문제 유형(순수 함수, DOM 없음). quiz.js 가 이 파일을 쓴다.
// 유형 하나 = 숫자로 답하는 계산 한 가지. gen(rnd) → { t: "7 + 8", a: 15 }. 같은 rnd 면 같은 문제.
// 교과서 문제를 옮기지 않고, 차시마다 "유형"만 정해 그때그때 새 수를 고른다(저작권).
// 서버 사본: supabase/functions/_shared/quiz-kinds.js (똑같아야 함 — quiz.test.mjs 가 확인)

import { KINDS_34 } from "./quiz-kinds-34.js";
import { KINDS_56 } from "./quiz-kinds-56.js";
import { KINDS_FD } from "./quiz-kinds-fd.js";
import { KINDS_MC } from "./quiz-kinds-mc.js";
import { KINDS_GEO } from "./quiz-kinds-geo.js";
import { KINDS_BOX } from "./quiz-kinds-box.js";
import { KINDS_WORD } from "./quiz-kinds-word.js";
import { KINDS_SHAPE } from "./quiz-kinds-shape.js";

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const add = (a, b) => ({ t: `${a} + ${b}`, a: a + b });
const sub = (a, b) => ({ t: `${a} − ${b}`, a: a - b });
const mul = (a, b) => ({ t: `${a} × ${b}`, a: a * b });

/** 곱셈구구 k단: k × (1~9). 0·1 단은 0~9 */
const dan = (k) => (rnd) => mul(k, int(rnd, k <= 1 ? 0 : 1, 9));

/**
 * 문제 유형 표. id 는 저장되므로 바꾸지 않는다(새 유형은 새 id 로 더한다).
 * label: 교사 화면에 보이는 짧은 이름, ex: 예시
 */
export const KINDS = [
  // ── 1학년: 9까지
  { id: "add.le9", label: "합이 9까지인 덧셈", ex: "3 + 4", gen: (r) => { const a = int(r, 1, 8); return add(a, int(r, 1, 9 - a)); } },
  { id: "sub.le9", label: "9까지의 뺄셈", ex: "8 − 3", gen: (r) => { const a = int(r, 2, 9); return sub(a, int(r, 1, a - 1)); } },
  { id: "add.zero", label: "0을 더하는 덧셈", ex: "5 + 0", gen: (r) => (r() < 0.5 ? add(int(r, 1, 9), 0) : add(0, int(r, 1, 9))) },
  { id: "sub.zero", label: "0이 나오는·0을 빼는 뺄셈", ex: "6 − 6, 4 − 0", gen: (r) => { const a = int(r, 1, 9); return sub(a, r() < 0.5 ? a : 0); } },
  // ── 1학년: 10 만들기·세 수
  { id: "add.make10", label: "10이 되는 더하기", ex: "6 + 4", gen: (r) => { const a = int(r, 1, 9); return add(a, 10 - a); } },
  { id: "sub.from10", label: "10에서 빼기", ex: "10 − 7", gen: (r) => sub(10, int(r, 1, 9)) },
  { id: "add.3n.10", label: "10을 만들어 세 수 더하기", ex: "4 + 6 + 3", gen: (r) => {
    const a = int(r, 1, 9), c = int(r, 1, 9);
    return r() < 0.5 ? { t: `${a} + ${10 - a} + ${c}`, a: 10 + c } : { t: `${c} + ${a} + ${10 - a}`, a: 10 + c };
  } },
  { id: "add.3n.le9", label: "세 수의 덧셈 (합이 9까지)", ex: "2 + 3 + 1", gen: (r) => {
    const a = int(r, 1, 7), b = int(r, 1, 8 - a), c = int(r, 1, 9 - a - b); return { t: `${a} + ${b} + ${c}`, a: a + b + c };
  } },
  { id: "sub.3n.le9", label: "세 수의 뺄셈 (9까지)", ex: "8 − 2 − 3", gen: (r) => {
    const a = int(r, 3, 9), b = int(r, 1, a - 2), c = int(r, 1, a - b - 1); return { t: `${a} − ${b} − ${c}`, a: a - b - c };
  } },
  // ── 1학년: 받아올림·받아내림 한 자리
  { id: "add.1d.carry", label: "받아올림 있는 (몇)+(몇)", ex: "7 + 8", gen: (r) => { const a = int(r, 2, 9); return add(a, int(r, Math.max(2, 11 - a), 9)); } },
  { id: "sub.teen.borrow", label: "받아내림 있는 (십몇)−(몇)", ex: "15 − 9", gen: (r) => { const b = int(r, 2, 9); return sub(int(r, 11, 9 + b), b); } },
  // ── 1학년: 두 자리 (받아올림·받아내림 없음)
  { id: "add.tens", label: "(몇십)+(몇십)", ex: "30 + 20", gen: (r) => { const a = int(r, 1, 8); return add(a * 10, int(r, 1, 9 - a) * 10); } },
  { id: "sub.tens", label: "(몇십)−(몇십)", ex: "70 − 40", gen: (r) => { const a = int(r, 2, 9); return sub(a * 10, int(r, 1, a - 1) * 10); } },
  { id: "add.2d1d", label: "(몇십몇)+(몇), 받아올림 없음", ex: "34 + 5", gen: (r) => { const t = int(r, 1, 9), o = int(r, 0, 8); return add(t * 10 + o, int(r, 1, 9 - o)); } },
  { id: "sub.2d1d", label: "(몇십몇)−(몇), 받아내림 없음", ex: "47 − 6", gen: (r) => { const t = int(r, 1, 9), o = int(r, 1, 9); return sub(t * 10 + o, int(r, 1, o)); } },
  { id: "add.2d2d", label: "(몇십몇)+(몇십몇), 받아올림 없음", ex: "23 + 45", gen: (r) => {
    const t1 = int(r, 1, 8), t2 = int(r, 1, 9 - t1), o1 = int(r, 0, 9), o2 = int(r, 0, 9 - o1); return add(t1 * 10 + o1, t2 * 10 + o2);
  } },
  { id: "sub.2d2d", label: "(몇십몇)−(몇십몇), 받아내림 없음", ex: "68 − 32", gen: (r) => {
    const t1 = int(r, 2, 9), t2 = int(r, 1, t1 - 1), o1 = int(r, 0, 9), o2 = int(r, 0, o1); return sub(t1 * 10 + o1, t2 * 10 + o2);
  } },
  // ── 2학년: 받아올림·받아내림 있는 두 자리
  { id: "add.2d1d.carry", label: "받아올림 있는 (두 자리)+(한 자리)", ex: "27 + 8", gen: (r) => {
    const o = int(r, 2, 9), b = int(r, 10 - o, 9); return add(int(r, 1, 8) * 10 + o, b);
  } },
  { id: "add.2d2d.carry", label: "받아올림 한 번 (두 자리)+(두 자리)", ex: "38 + 47", gen: (r) => {
    const o1 = int(r, 2, 9), o2 = int(r, 10 - o1, 9), t1 = int(r, 1, 7), t2 = int(r, 1, 8 - t1); return add(t1 * 10 + o1, t2 * 10 + o2);
  } },
  { id: "add.2d2d.carry2", label: "받아올림 두 번, 합이 세 자리", ex: "76 + 58", gen: (r) => {
    const o1 = int(r, 1, 9), o2 = int(r, Math.max(1, 10 - o1), 9), t1 = int(r, 1, 9), t2 = int(r, Math.max(1, 9 - t1), 9); return add(t1 * 10 + o1, t2 * 10 + o2);
  } },
  { id: "sub.tens1d", label: "(몇십)−(몇)", ex: "40 − 7", gen: (r) => sub(int(r, 1, 9) * 10, int(r, 1, 9)) },
  { id: "sub.2d1d.borrow", label: "받아내림 있는 (두 자리)−(한 자리)", ex: "32 − 5", gen: (r) => {
    const o = int(r, 0, 8), b = int(r, o + 1, 9); return sub(int(r, 2, 9) * 10 + o, b);
  } },
  { id: "sub.tens2d", label: "(몇십)−(몇십몇)", ex: "60 − 24", gen: (r) => { const a = int(r, 2, 9); return sub(a * 10, int(r, 1, a - 1) * 10 + int(r, 1, 9)); } },
  { id: "sub.2d2d.borrow", label: "받아내림 있는 (두 자리)−(두 자리)", ex: "62 − 28", gen: (r) => {
    const o1 = int(r, 0, 8), o2 = int(r, o1 + 1, 9), t1 = int(r, 2, 9), t2 = int(r, 1, t1 - 1); return sub(t1 * 10 + o1, t2 * 10 + o2);
  } },
  { id: "n3.2d", label: "세 수의 계산 (두 자리)", ex: "25 + 16 − 8", gen: (r) => {
    const a = int(r, 11, 59), b = int(r, 11, 39), c = int(r, 2, Math.min(9, a + b - 1)), op2 = pick(r, ["+", "−"]);
    return op2 === "+" ? { t: `${a} + ${b} + ${c}`, a: a + b + c } : { t: `${a} + ${b} − ${c}`, a: a + b - c };
  } },
  // ── 2학년: 곱셈
  { id: "mul.intro", label: "곱셈식 (곱하는 수 2~5)", ex: "3 × 4", gen: (r) => mul(int(r, 2, 9), int(r, 2, 5)) },
  { id: "mul.2", label: "2단", ex: "2 × 7", gen: dan(2) },
  { id: "mul.5", label: "5단", ex: "5 × 3", gen: dan(5) },
  { id: "mul.3", label: "3단", ex: "3 × 6", gen: dan(3) },
  { id: "mul.6", label: "6단", ex: "6 × 4", gen: dan(6) },
  { id: "mul.4", label: "4단", ex: "4 × 8", gen: dan(4) },
  { id: "mul.8", label: "8단", ex: "8 × 7", gen: dan(8) },
  { id: "mul.7", label: "7단", ex: "7 × 9", gen: dan(7) },
  { id: "mul.9", label: "9단", ex: "9 × 6", gen: dan(9) },
  { id: "mul.1", label: "1단", ex: "1 × 5", gen: dan(1) },
  { id: "mul.0", label: "0의 곱", ex: "0 × 4, 7 × 0", gen: (r) => (r() < 0.5 ? mul(0, int(r, 0, 9)) : mul(int(r, 1, 9), 0)) },
  { id: "mul.all", label: "곱셈구구 섞어서 (2~9단)", ex: "7 × 8", gen: (r) => mul(int(r, 2, 9), int(r, 1, 9)) },
  // ── 3~4학년: quiz-kinds-34.js
  ...KINDS_34,
  // ── 5~6학년(성취기준): quiz-kinds-56.js
  ...KINDS_56,
  // ── 분수·소수·두 칸 답: quiz-kinds-fd.js
  ...KINDS_FD,
  ...KINDS_MC,
  ...KINDS_GEO,
  ...KINDS_BOX,
  ...KINDS_WORD,
  ...KINDS_SHAPE,
];

export const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k]));
