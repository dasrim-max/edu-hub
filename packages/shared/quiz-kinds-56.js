// 쌤허브 문제 만들기: 5~6학년 문제 유형(정수 답만, 순수 함수). quiz-kinds.js 가 이 목록을 합친다.
// 근거: 2022 개정 수학과 교육과정(교육부 고시 제2022-33호 [별책 8]) 5~6학년군 성취기준과 "적용 시 고려 사항"
//   (예: 혼합 계산은 지나치게 복잡한 것은 다루지 않음, 최대공약수·최소공배수는 소인수분해 없이 나열로 구할 수 있는 크기).
// 문장으로 묻는 문제는 t 끝을 "?" 로, 빈칸 문제는 t 에 "□" 를 넣는다 — 화면 문구는 quiz.js 의 questionText(q).
// 서버 사본: supabase/functions/_shared/quiz-kinds-56.js (똑같아야 함)

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const q = (t, a) => ({ t, a });

// 숫자 뒤 조사: 우리말로 읽은 끝소리에 받침이 있는지(일·삼·육·칠·팔·십·백·천·만·영 → 받침)
const LAST = { 0: "영", 1: "일", 2: "이", 3: "삼", 4: "사", 5: "오", 6: "육", 7: "칠", 8: "팔", 9: "구" };
function lastSound(n) {
  if (n === 0) return "영";
  if (n % 10) return LAST[n % 10];
  if (n % 100) return "십";
  if (n % 1000) return "백";
  if (n % 10000) return "천";
  return "만";
}
const batchim = (ch) => (ch.charCodeAt(0) - 0xac00) % 28;   // 0 이면 받침 없음, 8 이면 ㄹ
/** josa(12, "과", "와") → "12와", josa(10, "과", "와") → "10과" */
export const josa = (n, withB, noB) => `${n}${batchim(lastSound(n)) ? withB : noB}`;
/** "로/으로": 받침 없음·ㄹ 받침이면 "로" */
export const ro = (n) => { const b = batchim(lastSound(n)); return `${n}${b === 0 || b === 8 ? "로" : "으로"}`; };

// 서로소인 두 수(1~9, 서로 다름)
function coprime(r, lo = 1, hi = 9) {
  for (;;) { const a = int(r, lo, hi), b = int(r, lo, hi); if (a !== b && gcd(a, b) === 1) return [a, b]; }
}

/** 큰 수는 쉼표: 2000000 → "2,000,000" (학생은 쉼표 없이 답해도 됨) */
const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

const PLACES = [[10, "십"], [100, "백"], [1000, "천"]];
const POLY = [[3, "정삼각형"], [5, "정오각형"], [6, "정육각형"], [8, "정팔각형"]];

/** lo 이상/초과 hi 이하/미만인 자연수의 개수 */
// (inLo·inHi 를 주지 않으면 수를 고른 뒤 정한다 — 이미 나간 문제와 같은 rnd 순서)
function range(r, inLo, inHi) {
  const lo = int(r, 10, 80), hi = lo + int(r, 3, 12);
  if (inLo === undefined) { inLo = r() < 0.5; inHi = r() < 0.5; }
  const n = hi - lo - 1 + (inLo ? 1 : 0) + (inHi ? 1 : 0);
  return q(`${lo} ${inLo ? "이상" : "초과"} ${hi} ${inHi ? "이하" : "미만"}인 자연수는 모두 몇 개인가요?`, n);
}
/** 올림·버림·반올림하여 십·백·천의 자리까지 */
function round(r, hows) {
  const [p, name] = pick(r, PLACES), n = int(r, 1000, 99999), how = hows.length > 1 ? pick(r, hows) : hows[0];
  const down = Math.floor(n / p) * p, a = how === "버림" ? down : how === "올림" ? (n % p ? down + p : n) : Math.round(n / p) * p;
  return q(`${josa(n, "을", "를")} ${how}하여 ${name}의 자리까지 나타내면 얼마인가요?`, a);
}
/** 둘레: 직사각형·정사각형·정다각형·평행사변형 (perim 은 이 순서로 고름 — 이미 나간 문제와 같은 rnd 순서) */
const PERIM = [
  (r) => { const x = int(r, 3, 20), y = int(r, 2, x - 1); return q(`가로 ${x}cm, 세로 ${y}cm인 직사각형의 둘레는 몇 cm인가요?`, 2 * (x + y)); },
  (r) => { const x = int(r, 2, 25); return q(`한 변이 ${x}cm인 정사각형의 둘레는 몇 cm인가요?`, 4 * x); },
  (r) => { const [n, name] = pick(r, POLY), x = int(r, 2, 15); return q(`한 변이 ${x}cm인 ${name}의 둘레는 몇 cm인가요?`, n * x); },
  (r) => { const x = int(r, 4, 15), y = int(r, 2, x - 1); return q(`두 변의 길이가 ${x}cm, ${y}cm인 평행사변형의 둘레는 몇 cm인가요?`, 2 * (x + y)); },
];
const PERIM_QUAD = [PERIM[0], PERIM[3], (r) => { const x = int(r, 2, 20); return q(`한 변이 ${x}cm인 마름모의 둘레는 몇 cm인가요?`, 4 * x); }];

/** 넓이: 평행사변형·삼각형·사다리꼴·마름모 (답이 정수가 되게 짝수를 고름) */
const AREA = [
  (r) => { const b = int(r, 3, 20), h = int(r, 2, 15); return q(`밑변이 ${b}cm, 높이가 ${h}cm인 평행사변형의 넓이는 몇 cm²인가요?`, b * h); },
  (r) => { const b = int(r, 1, 10) * 2, h = int(r, 2, 15); return q(`밑변이 ${b}cm, 높이가 ${h}cm인 삼각형의 넓이는 몇 cm²인가요?`, (b * h) / 2); },
  (r) => { const top = int(r, 2, 12), bot = top + int(r, 1, 10), h = int(r, 1, 7) * 2; return q(`윗변이 ${top}cm, 아랫변이 ${bot}cm, 높이가 ${h}cm인 사다리꼴의 넓이는 몇 cm²인가요?`, ((top + bot) * h) / 2); },
  (r) => { const d1 = int(r, 2, 10) * 2, d2 = int(r, 3, 18); return q(`두 대각선의 길이가 ${d1}cm, ${d2}cm인 마름모의 넓이는 몇 cm²인가요?`, (d1 * d2) / 2); },
];

export const KINDS_56 = [
  // ── 6수01-01 자연수의 혼합 계산
  { id: "mix.as", label: "덧셈과 뺄셈이 섞인 식", ex: "45 − 12 + 8", gen: (r) => {
    const a = int(r, 20, 60), b = int(r, 2, 19), c = int(r, 2, 19);
    return r() < 0.5 ? q(`${a} − ${b} + ${c}`, a - b + c) : (b + c <= a ? q(`${a} − (${b} + ${c})`, a - b - c) : q(`${a} + ${b} − ${c}`, a + b - c));
  } },
  { id: "mix.md", label: "곱셈과 나눗셈이 섞인 식", ex: "24 ÷ 4 × 3", gen: (r) => {
    const b = int(r, 2, 9), c = int(r, 2, 9), m = int(r, 2, 9), w = int(r, 0, 2);
    if (w === 0) return q(`${b * m} ÷ ${b} × ${c}`, m * c);
    if (w === 1) return q(`${c * m} × ${b} ÷ ${c}`, m * b);
    const b2 = int(r, 2, 5), c2 = int(r, 2, 5); return q(`${m * b2 * c2} ÷ (${b2} × ${c2})`, m);
  } },
  { id: "mix.asm", label: "덧셈·뺄셈·곱셈이 섞인 식", ex: "17 + 4 × 6", gen: (r) => {
    const b = int(r, 2, 9), c = int(r, 2, 9), w = int(r, 0, 3);
    if (w === 0) { const a = int(r, 5, 40); return q(`${a} + ${b} × ${c}`, a + b * c); }
    if (w === 1) { const a = b * c + int(r, 1, 30); return q(`${a} − ${b} × ${c}`, a - b * c); }
    if (w === 2) { const a = int(r, 2, 15); return q(`(${a} + ${b}) × ${c}`, (a + b) * c); }
    const bb = int(r, 4, 9), d = int(r, 1, bb - 2), e = int(r, 1, 9); return q(`${c} × (${bb} − ${d}) + ${e}`, c * (bb - d) + e);
  } },
  { id: "mix.asd", label: "덧셈·뺄셈·나눗셈이 섞인 식", ex: "30 − 24 ÷ 6", gen: (r) => {
    const c = int(r, 2, 9), m = int(r, 2, 9), w = int(r, 0, 2);
    if (w === 0) { const a = int(r, 5, 40); return q(`${a} + ${c * m} ÷ ${c}`, a + m); }
    if (w === 1) { const a = m + int(r, 1, 30); return q(`${a} − ${c * m} ÷ ${c}`, a - m); }
    const b = int(r, 1, c * m - 1); return q(`(${c * m - b} + ${b}) ÷ ${c}`, m);
  } },
  { id: "mix.all", label: "사칙 계산이 섞인 식", ex: "12 + 3 × 5 − 18 ÷ 6", gen: (r) => {
    const a = int(r, 10, 40), b = int(r, 2, 9), c = int(r, 2, 9), e = int(r, 2, 9), m = int(r, 2, 9);
    if (r() < 0.5) return q(`${a} + ${b} × ${c} − ${e * m} ÷ ${e}`, a + b * c - m);
    const bb = int(r, 4, 9), d = int(r, 1, bb - 2);
    return q(`${c} × (${bb} − ${d}) + ${e * m} ÷ ${e}`, c * (bb - d) + m);
  } },
  // ── 6수01-02 수의 범위
  { id: "range.count", label: "이상·이하·초과·미만인 자연수의 개수", ex: "15 이상 20 미만인 자연수는 몇 개?", gen: (r) => range(r) },
  { id: "range.ie", label: "이상·이하인 자연수의 개수", ex: "15 이상 20 이하인 자연수는 몇 개?", gen: (r) => range(r, true, true) },
  { id: "range.ou", label: "초과·미만인 자연수의 개수", ex: "15 초과 20 미만인 자연수는 몇 개?", gen: (r) => range(r, false, false) },
  // ── 6수01-03 올림·버림·반올림
  { id: "round", label: "올림·버림·반올림", ex: "3847을 반올림하여 백의 자리까지", gen: (r) => round(r, ["올림", "버림", "반올림"]) },
  { id: "round.ud", label: "올림·버림", ex: "3847을 올림하여 백의 자리까지", gen: (r) => round(r, ["올림", "버림"]) },
  { id: "round.up", label: "올림", ex: "3841을 올림하여 백의 자리까지", gen: (r) => round(r, ["올림"]) },
  { id: "round.down", label: "버림", ex: "3847을 버림하여 백의 자리까지", gen: (r) => round(r, ["버림"]) },
  { id: "round.h", label: "반올림", ex: "3847을 반올림하여 백의 자리까지", gen: (r) => round(r, ["반올림"]) },
  // ── 6수01-04·05 약수와 배수
  { id: "div.count", label: "약수의 개수", ex: "18의 약수는 몇 개?", gen: (r) => {
    const n = int(r, 6, 60); let c = 0; for (let i = 1; i <= n; i++) if (n % i === 0) c++;
    return q(`${n}의 약수는 모두 몇 개인가요?`, c);
  } },
  { id: "gcd", label: "최대공약수", ex: "12와 18의 최대공약수", gen: (r) => {
    const g = int(r, 2, 12), [x, y] = coprime(r, 1, Math.min(9, Math.floor(96 / g)));   // 두 수 모두 96 이하
    return q(`${josa(g * x, "과", "와")} ${g * y}의 최대공약수는 얼마인가요?`, g);
  } },
  { id: "lcm", label: "최소공배수", ex: "4와 6의 최소공배수", gen: (r) => {
    for (;;) { const a = int(r, 2, 20), b = int(r, 2, 20); const l = (a * b) / gcd(a, b); if (a !== b && l <= 120) return q(`${josa(a, "과", "와")} ${b}의 최소공배수는 얼마인가요?`, l); }
  } },
  // ── 6수02-04·05 비례식과 비례배분
  { id: "ratio.box", label: "비례식에서 □ 구하기", ex: "3 : 4 = □ : 20", gen: (r) => {
    const [a, b] = coprime(r), k = int(r, 2, 9), v = [a, b, a * k, b * k], i = int(r, 0, 3);
    const s = v.map((x, j) => (j === i ? "□" : String(x)));
    return q(`${s[0]} : ${s[1]} = ${s[2]} : ${s[3]}`, v[i]);
  } },
  { id: "ratio.share", label: "비례배분", ex: "35를 3 : 4로 비례배분", gen: (r) => {
    const [a, b] = coprime(r), k = int(r, 2, 9), first = r() < 0.5;
    return q(`${josa((a + b) * k, "을", "를")} ${a} : ${ro(b)} 비례배분하면 ${first ? "앞" : "뒤"}의 양은 얼마인가요?`, (first ? a : b) * k);
  } },
  // ── 6수03-11 둘레
  { id: "perim", label: "평면도형의 둘레", ex: "가로 7cm, 세로 4cm인 직사각형의 둘레", gen: (r) => PERIM[int(r, 0, 3)](r) },
  { id: "perim.reg", label: "정다각형의 둘레", ex: "한 변이 5cm인 정육각형의 둘레", gen: (r) => PERIM[r() < 0.3 ? 1 : 2](r) },
  { id: "perim.quad", label: "사각형(직사각형·평행사변형·마름모)의 둘레", ex: "가로 7cm, 세로 4cm인 직사각형의 둘레", gen: (r) => PERIM_QUAD[int(r, 0, 2)](r) },
  // ── 6수03-12·18 넓이·부피 단위
  { id: "unit.area", label: "넓이 단위 바꾸기 (cm², m², km²)", ex: "3m² = □cm²", gen: (r) => {
    const n = int(r, 2, 9), w = int(r, 0, 3);
    if (w === 0) return q(`${n}m² = □cm²`, n * 10000);
    if (w === 1) return q(`${comma(n * 10000)}cm² = □m²`, n);
    if (w === 2) return q(`${n}km² = □m²`, n * 1000000);
    return q(`${comma(n * 1000000)}m² = □km²`, n);
  } },
  { id: "unit.vol", label: "부피 단위 바꾸기 (cm³, m³)", ex: "2m³ = □cm³", gen: (r) => {
    const n = int(r, 2, 9);
    return r() < 0.5 ? q(`${n}m³ = □cm³`, n * 1000000) : q(`${comma(n * 1000000)}cm³ = □m³`, n);
  } },
  // ── 6수03-13·14 넓이
  { id: "area.rect", label: "직사각형·정사각형의 넓이", ex: "가로 8cm, 세로 5cm인 직사각형의 넓이", gen: (r) => {
    if (r() < 0.6) { const x = int(r, 3, 25), y = int(r, 2, 20); return q(`가로 ${x}cm, 세로 ${y}cm인 직사각형의 넓이는 몇 cm²인가요?`, x * y); }
    const x = int(r, 2, 20); return q(`한 변이 ${x}cm인 정사각형의 넓이는 몇 cm²인가요?`, x * x);
  } },
  { id: "area.poly", label: "평행사변형·삼각형·사다리꼴·마름모의 넓이", ex: "밑변 8cm, 높이 5cm인 삼각형의 넓이", gen: (r) => pick(r, AREA)(r) },
  { id: "area.para", label: "평행사변형의 넓이", ex: "밑변 8cm, 높이 5cm인 평행사변형의 넓이", gen: (r) => AREA[0](r) },
  { id: "area.tri", label: "삼각형의 넓이", ex: "밑변 8cm, 높이 5cm인 삼각형의 넓이", gen: (r) => AREA[1](r) },
  { id: "area.trap", label: "사다리꼴의 넓이", ex: "윗변 4cm, 아랫변 8cm, 높이 6cm인 사다리꼴의 넓이", gen: (r) => AREA[2](r) },
  { id: "area.rhom", label: "마름모의 넓이", ex: "두 대각선이 8cm, 12cm인 마름모의 넓이", gen: (r) => AREA[3](r) },
  // ── 6수03-17·19 겉넓이와 부피
  { id: "surface", label: "직육면체·정육면체의 겉넓이", ex: "가로 3cm, 세로 4cm, 높이 5cm인 직육면체의 겉넓이", gen: (r) => {
    if (r() < 0.6) { const x = int(r, 2, 12), y = int(r, 2, 12), z = int(r, 2, 12); return q(`가로 ${x}cm, 세로 ${y}cm, 높이 ${z}cm인 직육면체의 겉넓이는 몇 cm²인가요?`, 2 * (x * y + y * z + z * x)); }
    const x = int(r, 2, 12); return q(`한 모서리가 ${x}cm인 정육면체의 겉넓이는 몇 cm²인가요?`, 6 * x * x);
  } },
  { id: "volume", label: "직육면체·정육면체의 부피", ex: "가로 3cm, 세로 4cm, 높이 5cm인 직육면체의 부피", gen: (r) => {
    if (r() < 0.6) { const x = int(r, 2, 12), y = int(r, 2, 12), z = int(r, 2, 12); return q(`가로 ${x}cm, 세로 ${y}cm, 높이 ${z}cm인 직육면체의 부피는 몇 cm³인가요?`, x * y * z); }
    const x = int(r, 2, 12); return q(`한 모서리가 ${x}cm인 정육면체의 부피는 몇 cm³인가요?`, x * x * x);
  } },
  // ── 6수04-01 평균
  { id: "mean", label: "평균", ex: "7, 9, 8, 12의 평균", gen: (r) => {
    for (;;) {
      const n = int(r, 3, 5), m = int(r, 5, 90), xs = Array.from({ length: n - 1 }, () => m + int(r, -6, 6));
      const last = n * m - xs.reduce((s, x) => s + x, 0);
      if (last >= 1 && Math.abs(last - m) <= 12 && xs.every((x) => x >= 1)) return q(`${[...xs, last].join(", ")}의 평균은 얼마인가요?`, m);
    }
  } },
];
