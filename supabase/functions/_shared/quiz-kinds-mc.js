// 쌤허브 문제 만들기: 객관식(보기 고르기) 문제 유형(순수 함수). quiz-kinds.js 가 이 목록을 합친다.
// 답 형식 q.f = "choice": q.c = 보기 글자 목록(2~5개, 분수는 [3/4] 꼴), q.a = 정답 보기 글자(학생에게 보내지 않음).
//   채점은 quiz.js 의 isRight(q, 고른 보기 글자). 학생 화면은 quiz-answer.js 의 mountAnswer 가 보기 단추를 그린다(한 번 누르면 제출).
// 틀린 보기는 아무 수가 아니라 학생이 자주 하는 실수로 만든다(유형마다 주석). 보기 순서는 rnd 로 섞되,
//   크기 비교(>, =, <)와 가능성(불가능하다 → 확실하다)은 순서가 뜻이 있어 섞지 않는다.
// 서버 사본: supabase/functions/_shared/quiz-kinds-mc.js (똑같아야 함)

import { josa } from "./quiz-kinds-56.js";

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const fr = (w, n, d) => (w ? `[${w} ${n}/${d}]` : `[${n}/${d}]`);
const comma = (n) => n.toLocaleString("en-US");

/** 숫자 뒤 조사만: pp(3, "을", "를") → "을". 분수는 분자를 마지막에 읽으므로 분자로 고른다 */
const pp = (n, withB, noB) => josa(n, withB, noB).slice(String(n).length);

/** 보기 섞기(정답 포함, 겹침 없이 n 개) */
function choiceQ(t, a, wrongs, r, { keep = false, n = 4 } = {}) {
  const c = [a];
  for (const w of wrongs) if (c.length < n && !c.includes(w)) c.push(w);
  if (!keep) for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  return { t, a, c, f: "choice" };
}
const CMP = [">", "=", "<"];
const cmpQ = (left, right, sign) => ({ t: `${left} ○ ${right}에서 ○ 안에 알맞은 것은?`, a: sign, c: [...CMP], f: "choice" });
const signOf = (x, y) => (x > y ? ">" : x < y ? "<" : "=");

const CHANCE = ["불가능하다", "~아닐 것 같다", "반반이다", "~일 것 같다", "확실하다"];
/** 가능성 상황 하나: [글, 0~4 단계, 수(0, 1/2, 1 만 쓰는 곳)] */
function chanceCase(r, onlyNum = false) {
  const list = [
    () => ["주사위를 한 번 굴릴 때 눈의 수가 7 이상일", 0],
    () => ["주사위를 한 번 굴릴 때 눈의 수가 6 이하일", 4],
    () => ["동전을 한 번 던질 때 그림 면이 나올", 2],
    () => ["주사위를 한 번 굴릴 때 눈의 수가 짝수일", 2],
    () => { const n = pick(r, [5, 8, 10]); return [`1부터 ${n}까지 수 카드 ${n}장 중 1장을 뽑을 때 ${n + int(r, 1, 5)}이 나올`, 0]; },
    () => { const n = pick(r, [6, 10, 12]); return [`1부터 ${n}까지 수 카드 ${n}장 중 1장을 뽑을 때 홀수가 나올`, 2]; },
    () => { const w = int(r, 2, 9); return [`흰 공 ${w}개만 들어 있는 주머니에서 공 1개를 꺼낼 때 흰 공일`, 4]; },
    () => { const w = int(r, 2, 9); return [`흰 공 ${w}개만 들어 있는 주머니에서 공 1개를 꺼낼 때 검은 공일`, 0]; },
    () => { const w = int(r, 2, 6); return [`흰 공 ${w}개, 검은 공 ${w}개가 든 주머니에서 공 1개를 꺼낼 때 흰 공일`, 2]; },
    () => { const b = int(r, 1, 2), w = b * int(r, 5, 9); return [`흰 공 ${w}개, 검은 공 ${b}개가 든 주머니에서 공 1개를 꺼낼 때 흰 공일`, 3]; },
    () => { const b = int(r, 1, 2), w = b * int(r, 5, 9); return [`흰 공 ${w}개, 검은 공 ${b}개가 든 주머니에서 공 1개를 꺼낼 때 검은 공일`, 1]; },
  ];
  for (;;) { const [s, lv] = pick(r, list)(); if (!onlyNum || lv % 2 === 0) return [s, lv]; }
}

export const KINDS_MC = [
  // ── 분수 크기 비교
  { id: "mc.cmp.fsame", label: "분모가 같은 분수의 크기 비교 (○ 안에 >, =, <)", ex: "3/7 ○ 5/7", gen: (r) => {
    const d = int(r, 3, 12), a = int(r, 1, d - 1), b = r() < 0.15 ? a : int(r, 1, d - 1);
    return cmpQ(fr(0, a, d), fr(0, b, d), signOf(a, b));
  } },
  // 실수: 분모가 크면 더 크다고 고름
  { id: "mc.cmp.funit", label: "단위분수의 크기 비교", ex: "1/4 ○ 1/6", gen: (r) => {
    const a = int(r, 2, 12); let b = int(r, 2, 12); while (b === a) b = int(r, 2, 12);
    return cmpQ(fr(0, 1, a), fr(0, 1, b), signOf(b, a));
  } },
  // 실수: 분자만(또는 분모만) 비교 — 절반은 분자가 큰 쪽이 더 작은 문제
  { id: "mc.cmp.fdiff", label: "분모가 다른 분수의 크기 비교", ex: "2/3 ○ 3/5", gen: (r) => {
    for (;;) {
      const b = int(r, 2, 12), d = int(r, 2, 12); if (b === d) continue;
      const a = int(r, 1, b - 1), c = int(r, 1, d - 1); if (gcd(a, b) !== 1 || gcd(c, d) !== 1) continue;
      const trap = (a > c) !== (a * d > c * b);
      if (r() < 0.5 ? !trap : trap) continue;
      return cmpQ(fr(0, a, b), fr(0, c, d), signOf(a * d, c * b));
    }
  } },
  // 3-2: 분모가 같은 대분수와 가분수. 실수: 자연수 부분을 빼고 분자끼리만 비교
  { id: "mc.cmp.fmix", label: "분모가 같은 대분수와 가분수의 크기 비교", ex: "2 1/4 ○ 7/4", gen: (r) => {
    const d = int(r, 2, 9), w = int(r, 1, 3), m = int(r, 1, d - 1), v = w * d + m;
    let n = v + pick(r, [-3, -2, -1, 0, 1, 2, 3]); if (n <= d) n = v + 1;
    return r() < 0.5 ? cmpQ(fr(w, m, d), fr(0, n, d), signOf(v, n)) : cmpQ(fr(0, n, d), fr(w, m, d), signOf(n, v));
  } },
  // 3-1: 소수 한 자리 수. 실수: 소수점 뒤 숫자만 비교(1.2 < 0.9)
  { id: "mc.cmp.dec1", label: "소수 한 자리 수의 크기 비교", ex: "0.7 ○ 1.2", gen: (r) => {
    const a = int(r, 1, 39), b = r() < 0.1 ? a : r() < 0.5 ? int(r, 1, 39) : (Math.floor(a / 10) + (r() < 0.5 ? 1 : -1)) * 10 + int(r, 0, 9);
    const B = b <= 0 ? a + 11 : b, t = (x) => (x / 10).toFixed(1);
    return cmpQ(t(a), t(B), signOf(a, B));
  } },
  // ── 소수 크기 비교. 실수: 소수점 아래 자릿수가 많으면 크다고 고름(0.395 > 0.6)
  { id: "mc.cmp.dec", label: "소수의 크기 비교", ex: "0.35 ○ 0.4", gen: (r) => {
    const w = r() < 0.6 ? 0 : int(r, 1, 9), x = int(r, 2, 9), y = int(r, 1, x - 1), z = int(r, 1, 9);
    const big = `${w}.${x}`, small = `${w}.${y}${z}${r() < 0.5 ? int(r, 1, 9) : ""}`;
    if (r() < 0.12) return cmpQ(big, `${big}0`, "=");
    return r() < 0.5 ? cmpQ(big, small, ">") : cmpQ(small, big, "<");
  } },
  { id: "mc.max.dec", label: "가장 큰(작은) 소수 고르기", ex: "0.45, 0.6, 0.395, 0.58 중 가장 큰 수", gen: (r) => {
    const w = r() < 0.7 ? 0 : int(r, 1, 5), x = int(r, 4, 9);
    const top = `${w}.${x}`, trap = `${w}.${x - 1}${int(r, 5, 9)}${int(r, 1, 9)}`, mid = `${w}.${x - 1}${int(r, 1, 4)}`, low = `${w}.${x - 2}${int(r, 1, 9)}`;
    if (r() < 0.5) return choiceQ("가장 큰 수는 어느 것인가요?", top, [trap, mid, low], r);
    const bot = `${w}.${x - 3}${int(r, 1, 9)}`, shortBig = `${w}.${x - 1}`;   // 가장 작은 수: 짧으면 작다고 고르는 실수
    return choiceQ("가장 작은 수는 어느 것인가요?", bot, [shortBig, low, top], r);
  } },
  // ── 분수와 소수. 실수: 분자만 소수와 비교
  { id: "mc.cmp.fd", label: "분수와 소수의 크기 비교", ex: "3/4 ○ 0.7", gen: (r) => {
    const d = pick(r, [2, 4, 5, 10, 20, 25]); let n = int(r, 1, d - 1); while (gcd(n, d) !== 1) n = int(r, 1, d - 1);
    const v = (n * 100) / d, eq = r() < 0.12;
    let e = eq ? v : v + pick(r, [-15, -10, -5, -3, 3, 5, 10, 15]);
    if (e <= 0 || e >= 100) e = v > 50 ? v - 7 : v + 7;
    const dec = String(e / 100);
    return r() < 0.5 ? cmpQ(fr(0, n, d), dec, signOf(v, e)) : cmpQ(dec, fr(0, n, d), signOf(e, v));
  } },
  // ── 분수 알아보기
  // 실수: 분자·분모를 거꾸로 본 분수(7/4 ↔ 4/7)
  { id: "mc.fr.kind", label: "진분수·가분수·대분수 고르기", ex: "다음 중 가분수는?", gen: (r) => {
    const prop = () => { for (;;) { const d = int(r, 3, 9), n = int(r, 2, d - 1); if (gcd(n, d) === 1) return [n, d]; } };
    const [n, d] = prop(), [n2, d2] = prop(), mixed = fr(int(r, 1, 4), ...prop());
    const proper = fr(0, n, d), swapped = fr(0, d, n), proper2 = fr(0, n2, d2), swapped2 = fr(0, d2, n2);
    const kind = pick(r, ["가분수", "진분수", "대분수"]);
    if (kind === "가분수") return choiceQ("다음 중 가분수는 어느 것인가요?", swapped, [proper, mixed, proper2], r);
    if (kind === "진분수") return choiceQ("다음 중 진분수는 어느 것인가요?", proper, [swapped, mixed, swapped2], r);
    return choiceQ("다음 중 대분수는 어느 것인가요?", mixed, [proper, swapped, proper2], r);
  } },
  // 실수: 몫과 나머지 자리를 바꿈, 분모 자리에 분자를 씀, 몫을 하나 크게(작게)
  { id: "mc.fr.toMixed", label: "가분수를 대분수로", ex: "11/4를 대분수로", gen: (r) => {
    for (;;) {
      const d = int(r, 2, 9), q = int(r, 1, 5), m = int(r, 1, d - 1), n = q * d + m;
      const a = fr(q, m, d), w = [fr(m, q, d), fr(q, m, n), fr(q + 1, m, d), q > 1 ? fr(q - 1, m, d) : fr(q, d - m, d)].filter((x) => x !== a);
      if (new Set(w).size < 3) continue;
      return choiceQ(`${fr(0, n, d)}${pp(n, "을", "를")} 대분수로 나타내면 어느 것인가요?`, a, w, r);
    }
  } },
  // 실수: 자연수와 분자를 더함, 자연수×분자+분모
  { id: "mc.fr.toImp", label: "대분수를 가분수로", ex: "2 3/4를 가분수로", gen: (r) => {
    for (;;) {
      const d = int(r, 2, 9), w0 = int(r, 1, 5), m = int(r, 1, d - 1), n = w0 * d + m;
      const a = fr(0, n, d), w = [fr(0, w0 + m, d), fr(0, w0 * m + d, d), fr(0, w0 * d - m, d), fr(0, n + d, d)].filter((x) => x !== a && !/\[0\//.test(x));
      if (new Set(w).size < 3) continue;
      return choiceQ(`${fr(w0, m, d)}${pp(m, "을", "를")} 가분수로 나타내면 어느 것인가요?`, a, w, r);
    }
  } },
  // 실수: 분자·분모에 같은 수를 더함, 한쪽에만 곱함
  { id: "mc.fr.equiv", label: "크기가 같은 분수 고르기", ex: "2/3와 크기가 같은 분수", gen: (r) => {
    for (;;) {
      const d = int(r, 3, 9), n = int(r, 1, d - 1); if (gcd(n, d) !== 1) continue;
      const k = int(r, 2, 5), a = fr(0, n * k, d * k);
      const w = [fr(0, n + k, d + k), fr(0, n * k, d + k), fr(0, n + 1, d * k), fr(0, n * k, d * k + 1)].filter((x) => {
        const [, p, q] = x.match(/(\d+)\/(\d+)/).map(Number); return p * d !== q * n && p < q;
      });
      if (new Set(w).size < 3) continue;
      return choiceQ(`${fr(0, n, d)}${pp(n, "과", "와")} 크기가 같은 분수는 어느 것인가요?`, a, w, r);
    }
  } },
  // ── 약수와 배수. 실수: 곱셈구구 이웃 수, 약수와 배수 혼동
  { id: "mc.mult", label: "배수 고르기", ex: "다음 중 6의 배수는?", gen: (r) => {
    const n = pick(r, [3, 4, 6, 7, 8, 9, 12, 15]), k = int(r, 3, 12), a = n * k;
    const near = [a + 1, a - 1, a + 2, a - 2, a + n / 2 | 0, n * k + n - 1].filter((x) => x > 0 && x % n !== 0);
    const w = []; while (w.length < 3) { const x = pick(r, near); if (!w.includes(x)) w.push(x); }
    return choiceQ(`다음 중 ${n}의 배수는 어느 것인가요?`, String(a), w.map(String), r);
  } },
  { id: "mc.factor", label: "약수 고르기", ex: "18의 약수가 아닌 것은?", gen: (r) => {
    const m = pick(r, [12, 16, 18, 20, 24, 28, 30, 32, 36, 40, 42, 45, 48]);
    const divs = []; for (let i = 2; i < m; i++) if (m % i === 0) divs.push(i);
    const non = []; for (let i = 3; i < m; i++) if (m % i !== 0) non.push(i);
    const take = (list, k) => { const out = []; while (out.length < k) { const x = pick(r, list); if (!out.includes(x)) out.push(x); } return out; };
    if (r() < 0.5) { const [a] = take(non, 1); return choiceQ(`다음 중 ${m}의 약수가 아닌 것은 어느 것인가요?`, String(a), take(divs, 3).map(String), r); }
    const [a] = take(divs, 1), mult = m * 2;   // 실수: 배수(m×2)를 약수로 고름
    return choiceQ(`다음 중 ${m}의 약수는 어느 것인가요?`, String(a), [String(mult), ...take(non, 2).map(String)], r);
  } },
  // ── 수의 범위. 실수: 경계 수를 넣고 빼는 것 혼동
  { id: "mc.range", label: "수의 범위에 드는 수 고르기", ex: "15 이상 20 미만인 수는?", gen: (r) => {
    for (;;) {
      const lo = int(r, 10, 60), hi = lo + int(r, 3, 8), L = pick(r, ["이상", "초과"]), H = pick(r, ["이하", "미만"]);
      const inR = (x) => (L === "이상" ? x >= lo : x > lo) && (H === "이하" ? x <= hi : x < hi);
      const cand = [lo - 1, lo, lo + 1, hi - 1, hi, hi + 1, int(r, lo + 1, hi - 1)];
      const ins = [...new Set(cand.filter(inR))], outs = [...new Set(cand.filter((x) => !inR(x)))];
      const edge = ins.filter((x) => x === lo || x === hi), a = edge.length && r() < 0.6 ? pick(r, edge) : pick(r, ins);
      if (outs.length < 3) continue;
      const w = outs.sort((x, y) => (x === lo || x === hi ? -1 : 0) - (y === lo || y === hi ? -1 : 0)).slice(0, 4);
      return choiceQ(`다음 중 ${lo} ${L} ${hi} ${H}인 수는 어느 것인가요?`, String(a), w.slice(0, 3).map(String), r);
    }
  } },
  // ── 어림셈. 실수: 한 수만 어림, 몇백(몇십) 자리를 잘못 어림
  { id: "mc.est.as", label: "덧셈·뺄셈 어림하기 (몇백으로)", ex: "498 + 305 ≈ ?", gen: (r) => {
    const near = () => { const h = int(r, 2, 8); let e = int(r, -12, 12); if (!e) e = 3; return [h * 100 + e, h * 100]; };
    const plus = r() < 0.6;
    for (;;) {
      let [x, hx] = near(), [y, hy] = near();
      if (!plus) { if (hx === hy) continue; if (hx < hy) [x, hx, y, hy] = [y, hy, x, hx]; }
      const a = plus ? hx + hy : hx - hy;
      const opts = [a - 100, a + 100, a + 200, a - 200].filter((v) => v > 0).map((v) => `약 ${comma(v)}`);
      return choiceQ(`${x} ${plus ? "+" : "−"} ${y}${pp(y, "을", "를")} 어림하면 약 얼마인가요?`, `약 ${comma(a)}`, opts, r);
    }
  } },
  { id: "mc.est.mul", label: "곱셈 어림하기 (몇십으로)", ex: "29 × 4 ≈ ?", gen: (r) => {
    const t = int(r, 2, 9), e = pick(r, [-2, -1, 1, 2]), x = t * 10 + e, m = int(r, 3, 9), a = t * 10 * m;
    return choiceQ(`${x} × ${m}${pp(m, "을", "를")} 어림하면 약 얼마인가요?`, `약 ${a}`, [`약 ${(t - 1) * 10 * m}`, `약 ${(t + 1) * 10 * m}`, `약 ${t * m}`], r);
  } },
  // ── 큰 수. 실수: 자릿수를 세지 않고 앞자리만 비교
  { id: "mc.cmp.big", label: "큰 수의 크기 비교", ex: "35,020,000 ○ 3,520,000", gen: (r) => {
    const len = int(r, 6, 9), lead = int(r, 1, 8), x = lead * 10 ** (len - 1) + int(r, 0, 10 ** (len - 1) - 1);
    const y = r() < 0.5
      ? int(r, lead + 1, 9) * 10 ** (len - 2) + int(r, 0, 10 ** (len - 2) - 1)   // 앞자리는 더 큰데 자리 수가 하나 적은 수
      : x + (r() < 0.5 ? 1 : -1) * 10 ** int(r, 1, len - 2);                        // 자리 수가 같고 한 자리만 다른 수
    return r() < 0.5 ? cmpQ(comma(x), comma(y), signOf(x, y)) : cmpQ(comma(y), comma(x), signOf(y, x));
  } },
  // ── 가능성
  { id: "mc.chance", label: "일이 일어날 가능성을 말로", ex: "주사위 7 이상 → 불가능하다", gen: (r) => {
    const [s, lv] = chanceCase(r); return { t: `${s} 가능성을 말로 나타내면 어느 것인가요?`, a: CHANCE[lv], c: [...CHANCE], f: "choice" };
  } },
  { id: "mc.chance.num", label: "일이 일어날 가능성을 수로 (0, 1/2, 1)", ex: "동전 그림 면 → 1/2", gen: (r) => {
    const [s, lv] = chanceCase(r, true), c = ["0", "[1/2]", "1"];
    return { t: `${s} 가능성을 수로 나타내면 어느 것인가요?`, a: c[lv / 2], c, f: "choice" };
  } },
  // ── 비. 실수: 덜 약분, 앞뒤를 바꿈
  { id: "mc.ratio.simple", label: "간단한 자연수의 비로 나타내기", ex: "12 : 18 → 2 : 3", gen: (r) => {
    for (;;) {
      const p = int(r, 1, 7), q = int(r, 1, 9); if (p === q || gcd(p, q) !== 1) continue;
      const h = int(r, 2, 3), k = int(r, 2, 4), g = h * k, R = (x, y) => `${x} : ${y}`;
      return choiceQ(`${R(p * g, q * g)}${pp(q * g, "을", "를")} 가장 간단한 자연수의 비로 나타내면 어느 것인가요?`, R(p, q), [R(p * k, q * k), R(q, p), R(p + 1, q + 1)], r);
    }
  } },
];
