// 쌤허브 문제 만들기: 3~4학년 문제 유형(정수 답만, 순수 함수). quiz-kinds.js 가 이 목록을 합친다.
// 근거: 2022 개정 수학과 교육과정 3~4학년군 성취기준과 해설·"적용 시 고려 사항"
//   (덧셈은 합이 네 자리인 경우 포함, 곱셈은 (두·세 자리)×(한·두 자리), 나눗셈은 (두·세 자리)÷(한·두 자리),
//    동치 관계는 두 자리 수 범위, 단위 바꾸기는 이웃한 단위만 — 1km–1cm, 1t–1g 같은 지나친 환산은 다루지 않음).
// 나머지가 있는 나눗셈은 몫과 나머지를 따로 묻는다(답 하나). "몇 시간 몇 분"처럼 답이 둘인 문제는 다음 단계(여러 칸 입력).
// 묶음 유형(예: mul.32)은 세부 유형(mul.h10·mul.3x10·mul.3x2)을 섞는다. 차시에는 세부, 성취기준에는 묶음을 잇는다.
// 서버 사본: supabase/functions/_shared/quiz-kinds-34.js (똑같아야 함)

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const q = (t, a) => ({ t, a });
const digits = (n) => String(n).split("").map(Number).reverse();   // 일의 자리부터
const times = (a, b) => q(`${a} × ${b}`, a * b);

/** 세 자리 + 세 자리, 받아올림 횟수 c(0·1·2 이상) — 합은 네 자리가 될 수 있음 */
function add3(r, c) {
  for (;;) {
    const a = int(r, 100, 899), b = int(r, 100, 899);
    const da = digits(a), db = digits(b); let carry = 0, n = 0;
    for (let i = 0; i < 3; i++) { const s = da[i] + db[i] + carry; carry = s >= 10 ? 1 : 0; n += carry; }
    if (c === 2 ? n >= 2 : n === c) return q(`${a} + ${b}`, a + b);
  }
}
/** 세 자리 − 세 자리, 받아내림 횟수 c(0·1·2) */
function sub3(r, c) {
  for (;;) {
    const a = int(r, 200, 999), b = int(r, 100, a - 1);
    const da = digits(a), db = digits(b); let borrow = 0, n = 0;
    for (let i = 0; i < 3; i++) { const d = da[i] - borrow - db[i]; borrow = d < 0 ? 1 : 0; n += borrow; }
    if (n === c) return q(`${a} − ${b}`, a - b);
  }
}
/** 나눗셈: 나누는 수 d, 몫 범위 [qlo, qhi], rem = 나머지 있음(그러면 몫·나머지 중 하나를 물음) */
function div(r, d, qlo, qhi, rem) {
  const qq = int(r, qlo, qhi), rr = rem ? int(r, 1, d - 1) : 0, n = d * qq + rr;
  if (!rem) return q(`${n} ÷ ${d}`, qq);
  const ask = r() < 0.5 ? "몫" : "나머지";
  return q(`${n} ÷ ${d}의 ${ask}${ask === "몫" ? "은" : "는"} 얼마인가요?`, ask === "몫" ? qq : rr);
}

/** a × b(한 자리)에서 자리마다 올림이 생기는 곳: [일의 자리, 십의 자리, 백의 자리] 순서로 true/false */
function carriesOf(a, b) {
  const out = []; let carry = 0;
  for (const d of digits(a)) { const p = d * b + carry; out.push(p >= 10); carry = Math.floor(p / 10); }
  return out;
}
/** 조건 ok(올림 배열)를 맞출 때까지 a(lo~hi) × b(2~9) */
function mulWith(r, lo, hi, ok) {
  for (;;) { const a = int(r, lo, hi), b = int(r, 2, 9); if (a % 10 && ok(carriesOf(a, b))) return times(a, b); }   // 일의 자리가 0 인 수(몇십)는 빼고
}
/** 나머지가 있는 (몇십몇)÷(몇), 몫은 두 자리. borrow = 십의 자리에서 내림이 있는지 */
function div21r(r, borrow) {
  for (;;) {
    const d = int(r, 2, 9), n = int(r, 10 * d, 99), t = Math.floor(n / 10);
    if (n % d && (t % d !== 0) === borrow) return askFixed(r, n, d);
  }
}
/** 몇십몇(일의 자리가 0 이 아닌 두 자리 수) */
function twoDigit(r, lo, hi) { for (;;) { const d = int(r, lo, hi); if (d % 10) return d; } }
/** 이미 정한 n ÷ d 에서 몫 또는 나머지를 묻는다 */
function askFixed(r, n, d) {
  const ask = r() < 0.5 ? "몫" : "나머지";
  return q(`${n} ÷ ${d}의 ${ask}${ask === "몫" ? "은" : "는"} 얼마인가요?`, ask === "몫" ? Math.floor(n / d) : n % d);
}

// 세부 유형 만드는 함수들(묶음 유형이 섞어 쓴다)
const G = {
  mul2x10: (r) => times(int(r, 11, 99), int(r, 1, 9) * 10),
  mul1x2: (r) => times(int(r, 2, 9), int(r, 11, 99)),
  mulh10: (r) => times(int(r, 1, 9) * 100, int(r, 1, 9) * 10),
  mul3x10: (r) => times(int(r, 101, 999), int(r, 1, 9) * 10),
  mul3x2: (r) => times(int(r, 101, 999), int(r, 11, 99)),
  div31e: (r) => { const d = int(r, 2, 9); return div(r, d, Math.ceil(100 / d), Math.floor(999 / d), false); },
  div31r: (r) => { const d = int(r, 2, 9); return div(r, d, Math.ceil(100 / d), Math.floor((999 - d + 1) / d), true); },
  sec: (r) => { const m = int(r, 1, 9), s = int(r, 1, 59); return q(`${m}분 ${s}초 = □초`, m * 60 + s); },
  min: (r) => { const h = int(r, 1, 9), m = int(r, 1, 59); return q(`${h}시간 ${m}분 = □분`, h * 60 + m); },
  mm: (r) => { const c = int(r, 1, 30), m = int(r, 1, 9); return q(`${c}cm ${m}mm = □mm`, c * 10 + m); },
  km: (r) => { const k = int(r, 1, 9), m = int(r, 1, 999); return q(`${k}km ${m}m = □m`, k * 1000 + m); },
  t3: (r) => { const a = int(r, 20, 120), b = int(r, 10, 160 - a); return q(`삼각형의 두 각이 ${a}°, ${b}°일 때 나머지 한 각은 몇 도인가요?`, 180 - a - b); },
  q4: (r) => {   // 볼록 사각형: 네 각 모두 30°~150°
    for (;;) { const a = int(r, 40, 140), b = int(r, 40, 140), c = int(r, 30, 150), d = 360 - a - b - c; if (d >= 30 && d <= 150) return q(`사각형의 세 각이 ${a}°, ${b}°, ${c}°일 때 나머지 한 각은 몇 도인가요?`, d); }
  },
};

export const KINDS_34 = [
  // ── 4수01-03 세 자리 수의 덧셈과 뺄셈
  { id: "add3.c0", label: "받아올림이 없는 세 자리 덧셈", ex: "352 + 416", gen: (r) => add3(r, 0) },
  { id: "add3.c1", label: "받아올림이 한 번 있는 세 자리 덧셈", ex: "358 + 416", gen: (r) => add3(r, 1) },
  { id: "add3.c2", label: "받아올림이 여러 번 있는 세 자리 덧셈", ex: "587 + 659", gen: (r) => add3(r, 2) },
  { id: "sub3.b0", label: "받아내림이 없는 세 자리 뺄셈", ex: "768 − 425", gen: (r) => sub3(r, 0) },
  { id: "sub3.b1", label: "받아내림이 한 번 있는 세 자리 뺄셈", ex: "762 − 425", gen: (r) => sub3(r, 1) },
  { id: "sub3.b2", label: "받아내림이 두 번 있는 세 자리 뺄셈", ex: "613 − 387", gen: (r) => sub3(r, 2) },
  // ── 4수01-04 곱셈
  { id: "mul.t1", label: "(몇십)×(몇)", ex: "30 × 4", gen: (r) => times(int(r, 1, 9) * 10, int(r, 2, 9)) },
  { id: "mul.21", label: "(몇십몇)×(몇)", ex: "34 × 6", gen: (r) => times(int(r, 11, 99), int(r, 2, 9)) },
  { id: "mul.21.n0", label: "올림이 없는 (몇십몇)×(몇)", ex: "23 × 3", gen: (r) => mulWith(r, 11, 99, ([o, t]) => !o && !t) },
  { id: "mul.21.ct", label: "십의 자리에서 올림이 있는 (몇십몇)×(몇)", ex: "41 × 3", gen: (r) => mulWith(r, 11, 99, ([o, t]) => !o && t) },
  { id: "mul.21.co", label: "일의 자리에서 올림이 있는 (몇십몇)×(몇)", ex: "16 × 3", gen: (r) => mulWith(r, 11, 99, ([o, t]) => o && !t) },
  { id: "mul.21.c2", label: "올림이 두 번 있는 (몇십몇)×(몇)", ex: "47 × 6", gen: (r) => mulWith(r, 11, 99, ([o, t]) => o && t) },
  { id: "mul.31.c0", label: "올림이 없는 (세 자리 수)×(한 자리 수)", ex: "213 × 3", gen: (r) => mulWith(r, 101, 999, (c) => c.every((x) => !x)) },
  { id: "mul.31.c1", label: "올림이 한 번 있는 (세 자리 수)×(한 자리 수)", ex: "214 × 3", gen: (r) => mulWith(r, 101, 999, (c) => c.filter(Boolean).length === 1) },
  { id: "mul.31.c2", label: "올림이 여러 번 있는 (세 자리 수)×(한 자리 수)", ex: "587 × 6", gen: (r) => mulWith(r, 101, 999, (c) => c.filter(Boolean).length >= 2) },
  { id: "mul.1x10", label: "(한 자리 수)×(몇십)", ex: "6 × 30", gen: (r) => times(int(r, 2, 9), int(r, 1, 9) * 10) },
  { id: "mul.31", label: "(세 자리 수)×(한 자리 수)", ex: "234 × 3", gen: (r) => times(int(r, 101, 999), int(r, 2, 9)) },
  { id: "mul.2x10", label: "(몇십몇)×(몇십)", ex: "23 × 40", gen: G.mul2x10 },
  { id: "mul.1x2", label: "(몇)×(몇십몇)", ex: "6 × 37", gen: G.mul1x2 },
  { id: "mul.22", label: "(몇십몇)×(몇십몇)", ex: "27 × 35", gen: (r) => times(int(r, 11, 99), int(r, 11, 99)) },
  { id: "mul.h10", label: "(몇백)×(몇십)", ex: "300 × 40", gen: G.mulh10 },
  { id: "mul.3x10", label: "(세 자리 수)×(몇십)", ex: "214 × 30", gen: G.mul3x10 },
  { id: "mul.3x2", label: "(세 자리 수)×(몇십몇)", ex: "214 × 36", gen: G.mul3x2 },
  { id: "mul.32", label: "(세 자리 수)×(두 자리 수)", ex: "300 × 40, 214 × 36", gen: (r) => pick(r, [G.mulh10, G.mul3x10, G.mul3x2])(r) },
  // ── 4수01-05·06 나눗셈 (나누는 수가 한 자리)
  { id: "div.basic", label: "곱셈구구로 나눗셈", ex: "24 ÷ 6", gen: (r) => div(r, int(r, 2, 9), 2, 9, false) },
  { id: "div.t1", label: "(몇십)÷(몇)", ex: "60 ÷ 3, 80 ÷ 5", gen: (r) => {
    for (;;) { const d = int(r, 2, 9), n = int(r, 1, 9) * 10; if (n % d === 0) return q(`${n} ÷ ${d}`, n / d); }
  } },
  { id: "div.t1.n", label: "내림이 없는 (몇십)÷(몇)", ex: "80 ÷ 4", gen: (r) => {
    for (;;) { const d = int(r, 2, 9), t = int(r, 1, 9); if (t % d === 0) return q(`${t * 10} ÷ ${d}`, t * 10 / d); }
  } },
  { id: "div.t1.c", label: "내림이 있는 (몇십)÷(몇)", ex: "70 ÷ 5", gen: (r) => {
    for (;;) { const d = int(r, 2, 9), t = int(r, 1, 9); if (t >= d && t % d !== 0 && (t * 10) % d === 0) return q(`${t * 10} ÷ ${d}`, t * 10 / d); }
  } },
  { id: "div.21.n", label: "내림이 없는 (몇십몇)÷(몇)", ex: "48 ÷ 4", gen: (r) => {
    for (;;) { const d = int(r, 2, 4), t = int(r, 1, 9), o = int(r, 1, 9); if (t % d === 0 && o % d === 0) return q(`${t * 10 + o} ÷ ${d}`, (t * 10 + o) / d); }
  } },
  { id: "div.21.c", label: "내림이 있는 (몇십몇)÷(몇)", ex: "72 ÷ 4", gen: (r) => {
    for (;;) { const d = int(r, 2, 9), qq = int(r, 10, Math.floor(99 / d)), n = d * qq; if ( Math.floor(n / 10) % d !== 0 && n % 10 !== 0) return q(`${n} ÷ ${d}`, qq); }
  } },
  { id: "div.21", label: "(몇십몇)÷(몇) — 나누어떨어짐", ex: "72 ÷ 4", gen: (r) => { const d = int(r, 2, 9); return div(r, d, Math.ceil(11 / d), Math.floor(99 / d), false); } },
  { id: "div.21r", label: "나머지가 있는 (몇십몇)÷(몇)", ex: "47 ÷ 5의 몫·나머지", gen: (r) => { const d = int(r, 2, 9); return div(r, d, Math.ceil(10 / d), Math.floor((99 - d + 1) / d), true); } },
  { id: "div.21r.n", label: "나머지가 있는 (몇십몇)÷(몇) — 내림이 없음", ex: "65 ÷ 3의 몫·나머지", gen: (r) => div21r(r, false) },
  { id: "div.21r.c", label: "나머지가 있는 (몇십몇)÷(몇) — 내림이 있음", ex: "75 ÷ 4의 몫·나머지", gen: (r) => div21r(r, true) },
  { id: "div.31e", label: "(세 자리 수)÷(한 자리 수) — 나누어떨어짐", ex: "456 ÷ 3", gen: G.div31e },
  { id: "div.31r", label: "나머지가 있는 (세 자리 수)÷(한 자리 수)", ex: "457 ÷ 3의 몫·나머지", gen: G.div31r },
  { id: "div.31", label: "(세 자리 수)÷(한 자리 수)", ex: "456 ÷ 3, 457 ÷ 3의 나머지", gen: (r) => (r() < 0.5 ? G.div31e : G.div31r)(r) },
  // ── 4수01-07 나눗셈 (나누는 수가 두 자리)
  { id: "div.t", label: "(몇십)으로 나누기", ex: "240 ÷ 30, 250 ÷ 30의 나머지", gen: (r) => div(r, int(r, 1, 9) * 10, 2, 9, r() < 0.5) },
  { id: "div.2by2", label: "(두 자리 수)÷(두 자리 수)", ex: "84 ÷ 21, 87 ÷ 21의 나머지", gen: (r) => { const d = int(r, 11, 32); return div(r, d, 2, Math.floor((99 - d + 1) / d), r() < 0.5); } },
  { id: "div.3by2", label: "(세 자리 수)÷(두 자리 수)", ex: "432 ÷ 18, 435 ÷ 21의 나머지", gen: (r) => {
    const d = int(r, 11, 49), qlo = Math.ceil(100 / d); return div(r, d, qlo, Math.floor(999 / d) - 1, r() < 0.5);
  } },
  { id: "div.22.q1", label: "몇십몇으로 나누기 — 몫이 한 자리", ex: "182 ÷ 26, 190 ÷ 26의 나머지", gen: (r) => { const d = twoDigit(r, 11, 99); return div(r, d, 2, Math.min(9, Math.floor(999 / d) - 1), r() < 0.5); } },
  { id: "div.22.q2e", label: "몇십몇으로 나누기 — 몫이 두 자리, 나누어떨어짐", ex: "432 ÷ 18", gen: (r) => { const d = twoDigit(r, 11, 49); return div(r, d, 10, Math.floor(999 / d), false); } },
  { id: "div.22.q2r", label: "몇십몇으로 나누기 — 몫이 두 자리, 나머지 있음", ex: "435 ÷ 18의 몫·나머지", gen: (r) => { const d = twoDigit(r, 11, 49); return div(r, d, 10, Math.floor((999 - d + 1) / d), true); } },
  { id: "div.22", label: "(몇십몇)으로 나누기", ex: "96 ÷ 24, 435 ÷ 21의 나머지", gen: (r) => { const d = int(r, 11, 49); return div(r, d, 2, Math.floor(999 / d) - 1, r() < 0.5); } },
  // ── 4수02-03 등호 (두 자리 수 범위)
  { id: "eq.box", label: "등호가 있는 식에서 □ 구하기", ex: "35 + 18 = 30 + □", gen: (r) => {
    const w = int(r, 0, 2);
    if (w === 0) { const a = int(r, 11, 80), b = int(r, 5, 19), c = r() < 0.5 ? a - int(r, 1, 9) : a + int(r, 1, b - 1); return q(`${a} + ${b} = ${c} + □`, a + b - c); }   // □ 는 1 이상
    if (w === 1) { const a = int(r, 30, 99), b = int(r, 1, a - 10), c = a - b + int(r, 1, 20); return q(`${a} − ${b} = ${c} − □`, c - (a - b)); }
    const a = int(r, 2, 9), c = int(r, 2, 9); return q(`${a} × ${c * 2} = ${a * 2} × □`, c);
  } },
  // ── 4수03-13·16·18·21·22 단위 바꾸기(이웃한 단위만)
  { id: "u.sec", label: "몇 분 몇 초를 초로", ex: "2분 15초 = □초", gen: G.sec },
  { id: "u.min", label: "몇 시간 몇 분을 분으로", ex: "1시간 20분 = □분", gen: G.min },
  { id: "u.time", label: "시간 단위 바꾸기", ex: "2분 15초 = □초, 1시간 20분 = □분", gen: (r) => (r() < 0.6 ? G.sec : G.min)(r) },
  { id: "u.mm", label: "몇 cm 몇 mm를 mm로", ex: "5cm 3mm = □mm", gen: G.mm },
  { id: "u.km", label: "몇 km 몇 m를 m로", ex: "3km 400m = □m", gen: G.km },
  { id: "u.len", label: "길이 단위 바꾸기", ex: "5cm 3mm = □mm, 3km 400m = □m", gen: (r) => (r() < 0.5 ? G.mm : G.km)(r) },
  { id: "u.vol", label: "들이 단위 (L·mL)", ex: "2L 300mL = □mL", gen: (r) => { const l = int(r, 1, 9), m = int(r, 1, 999); return q(`${l}L ${m}mL = □mL`, l * 1000 + m); } },
  { id: "u.wt", label: "무게 단위 (kg·g, t·kg)", ex: "4kg 50g = □g, 3t = □kg", gen: (r) => {
    if (r() < 0.7) { const k = int(r, 1, 9), g = int(r, 1, 999); return q(`${k}kg ${g}g = □g`, k * 1000 + g); }
    const t = int(r, 2, 9); return q(`${t}t = □kg`, t * 1000);
  } },
  // ── 4수03-24·25 각도
  { id: "ang.add", label: "각도의 합과 차", ex: "35° + 70° = □°", gen: (r) => {
    const a = int(r, 10, 170), b = int(r, 5, 175);
    return r() < 0.5 && a + b <= 360 ? q(`${a}° + ${b}° = □°`, a + b) : q(`${Math.max(a, b)}° − ${Math.min(a, b)}° = □°`, Math.abs(a - b));
  } },
  { id: "ang.t3", label: "삼각형의 나머지 한 각", ex: "두 각이 50°, 70°인 삼각형", gen: G.t3 },
  { id: "ang.q4", label: "사각형의 나머지 한 각", ex: "세 각이 90°, 80°, 100°인 사각형", gen: G.q4 },
  { id: "ang.tri", label: "삼각형·사각형의 나머지 한 각", ex: "두 각이 50°, 70°인 삼각형의 나머지 한 각", gen: (r) => (r() < 0.5 ? G.t3 : G.q4)(r) },
  // ── 4수01-02 큰 수(뛰어 세기)
  { id: "big.skip", label: "큰 수 뛰어 세기", ex: "45000에서 1000씩 3번 뛰어 센 수", gen: (r) => {
    const step = pick(r, [1000, 10000, 100000]), start = int(r, 10, 99) * step + pick(r, [0, step / 10]), n = int(r, 2, 5);
    return q(`${start}에서 ${step}씩 ${n}번 뛰어 센 수는 얼마인가요?`, start + step * n);
  } },
];
