// 쌤허브 문제 만들기: 이야기 문제(문장제) 유형(순수 함수, 2~6학년). quiz-kinds.js 가 이 목록을 합친다.
// 교과서 문제를 옮기지 않고, 생활 장면(물건·단위)과 수를 코드가 고른다. 답 형식은 계산 유형과 같다(정수, 분수 "frac", 소수 "dec").
// 차시 연결은 quiz-curriculum-mc.js 의 WORD_WITH: 같은 계산이 있는 단원의 "문제 해결·활용·확인" 차시와 성취기준에 넣는다.
// 문장은 끝이 "?" 라서 화면 문구 q.s 에 " = ?" 가 붙지 않는다. 조사는 낱말·단위마다 맞춘다(개를·권을·kg을).
// 서버 사본: supabase/functions/_shared/quiz-kinds-word.js (똑같아야 함)

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const red = (n, d) => { const g = gcd(n, d); return [n / g, d / g]; };
const comma = (n) => n.toLocaleString("en-US");

/** 낱말 끝 글자에 받침이 있으면 withB: jo("사탕", "이", "가") → "사탕이" */
const jo = (w, withB, noB) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c <= 11171 && c % 28 ? withB : noB); };
/** 단위 뒤 조사(을/를, 이/가, 은/는): 받침 있는 단위 */
const HARD = new Set(["권", "명", "원", "장", "kg", "g", "쪽", "병", "알"]);   // 받침 있게 읽는 단위(킬로그램·그램 포함)
const uj = (u, withB, noB) => u + (HARD.has(u) ? withB : noB);
/** 수 + 단위 + 조사: nu(24, "개", "을", "를") → "24개를" */
const nu = (n, u, withB, noB) => `${typeof n === "number" ? comma(n) : n}${uj(u, withB, noB)}`;

/** 셀 것: [물건, 단위] */
const THINGS = [["사탕", "개"], ["구슬", "개"], ["공책", "권"], ["색종이", "장"], ["딱지", "장"], ["연필", "자루"], ["귤", "개"], ["사과", "개"], ["동화책", "권"], ["스티커", "장"], ["밤", "개"], ["달걀", "개"]];
/** 수가 클 때(100 이상) 어울리는 작은 물건 */
const SMALL = [["구슬", "개"], ["색종이", "장"], ["스티커", "장"], ["사탕", "개"], ["딱지", "장"]];
const thingFor = (r, ...ns) => pick(r, ns.some((n) => n >= 100) ? SMALL : THINGS);
/** 사람 모임 */
const PEOPLE = [["학생", "명"], ["관객", "명"], ["어린이", "명"]];
const NAMES = ["지우", "서준", "하린", "민호", "수아", "도윤", "예린", "시우"];

const twoNames = (r) => { const a = pick(r, NAMES); let b = pick(r, NAMES); while (b === a) b = pick(r, NAMES); return [a, b]; };

// ── 덧셈·뺄셈: 합치기·더하기·덜어내기·비교하기
function addWord(r, a, b) {
  const [t, u] = thingFor(r, a, b), [x, y] = twoNames(r);
  return pick(r, [
    () => ({ t: `${jo(x, "이", "")}는 ${t} ${nu(a, u, "을", "를")} 가지고 있고, ${jo(y, "이", "")}는 ${nu(b, u, "을", "를")} 가지고 있어요. 두 사람이 가진 ${jo(t, "은", "는")} 모두 몇 ${u}인가요?`, a: a + b }),
    () => ({ t: `${pick(r, ["운동장", "강당", "공원"])}에 ${pick(r, PEOPLE)[0]} ${nu(a, "명", "이", "가")} 있었는데 ${nu(b, "명", "이", "가")} 더 왔어요. 모두 몇 명인가요?`, a: a + b }),
    () => ({ t: `${t} ${nu(a, u, "이", "가")} 있었는데 ${nu(b, u, "을", "를")} 더 샀어요. ${jo(t, "은", "는")} 모두 몇 ${u}인가요?`, a: a + b }),
  ])();
}
function subWord(r, a, b) {   // a > b
  const [t, u] = thingFor(r, a), [x, y] = twoNames(r);
  return pick(r, [
    () => ({ t: `${t} ${nu(a, u, "이", "가")} 있었는데 ${nu(b, u, "을", "를")} 친구에게 주었어요. 남은 ${jo(t, "은", "는")} 몇 ${u}인가요?`, a: a - b }),
    () => ({ t: `${jo(x, "이", "")}는 ${t} ${nu(a, u, "을", "를")}, ${jo(y, "이", "")}는 ${nu(b, u, "을", "를")} 모았어요. ${jo(x, "이", "")}는 ${jo(y, "이", "")}보다 몇 ${u} 더 많이 모았나요?`, a: a - b }),
    () => ({ t: `${pick(r, ["버스", "기차", "배"])}에 ${nu(a, "명", "이", "가")} 타고 있었는데 ${nu(b, "명", "이", "가")} 내렸어요. 남은 사람은 몇 명인가요?`, a: a - b }),
  ])();
}

// ── 곱셈: 묶음 × 묶음 수
const BOXES = [["상자", "상자"], ["봉지", "봉지"], ["묶음", "묶음"], ["바구니", "바구니"]];
/** 곱셈 장면: 묶음에 든 물건(큰 수는 작은 물건), 한 줄 좌석(40명까지), 물건값(세 자리 수일 때만, 10원 단위) */
function mulWord(r, a, b) {
  const [t, u] = thingFor(r, a), [g, cnt] = pick(r, BOXES);
  const list = [() => ({ t: `한 ${g}에 ${t} ${nu(a, u, "이", "가")} 들어 있어요. ${b}${cnt}에 들어 있는 ${jo(t, "은", "는")} 모두 몇 ${u}인가요?`, a: a * b })];
  if (a <= 40) list.push(() => ({ t: `한 줄에 ${nu(a, "명", "이", "가")} 앉을 수 있는 의자가 ${b}줄 있어요. 모두 몇 명이 앉을 수 있나요?`, a: a * b }));
  if (a >= 100) { const p = Math.round(a / 10) * 10; list.push(() => ({ t: `${pick(r, ["공책", "지우개", "자", "풀"])} 한 개의 값은 ${comma(p)}원이에요. ${b}개를 사려면 얼마가 필요한가요?`, a: p * b })); }
  return pick(r, list)();
}

// ── 나눗셈: 똑같이 나누기(몫), 묶어 담기, 나머지
function divWord(r, q, k) {   // 나누어떨어짐: 전체 q*k
  const n = q * k, [t, u] = thingFor(r, n);
  return pick(r, [
    () => ({ t: `${t} ${nu(n, u, "을", "를")} ${k}명에게 똑같이 나누어 주려고 해요. 한 명에게 몇 ${u}씩 줄 수 있나요?`, a: q }),
    () => ({ t: `${t} ${nu(n, u, "을", "를")} 한 상자에 ${k}${u}씩 담으려고 해요. 상자는 몇 개 필요한가요?`, a: q }),
  ])();
}
function divRemWord(r, q, k, m) {   // 전체 q*k+m, 0<m<k
  const n = q * k + m, [t, u] = thingFor(r, n);
  return pick(r, [
    () => ({ t: `${t} ${nu(n, u, "을", "를")} ${k}명에게 똑같이 나누어 주면 몇 ${uj(u, "이", "가")} 남나요?`, a: m }),
    () => ({ t: `${t} ${nu(n, u, "을", "를")} ${k}명에게 똑같이 나누어 주면 한 명에게 몇 ${u}씩 줄 수 있나요?`, a: q }),
    () => ({ t: `${t} ${nu(n, u, "을", "를")} 한 상자에 ${k}${u}씩 모두 담으려고 해요. 상자는 적어도 몇 개 필요한가요?`, a: q + 1 }),
  ])();
}

// ── 분수·소수
const LIQ = [["우유", "L"], ["주스", "L"], ["물", "L"]], LEN = [["리본", "m"], ["끈", "m"], ["철사", "m"]], WT = [["밀가루", "kg"], ["설탕", "kg"], ["찰흙", "kg"]];
const fr = (w, n, d) => (w ? `[${w} ${n}/${d}]` : `[${n}/${d}]`);
const frWord = (t, a) => ({ t, a, f: "frac" });
const decStr = (n, p) => { const s = (n / 10 ** p).toFixed(p); return p ? s.replace(/0+$/, "").replace(/\.$/, "") : s; };

export const KINDS_WORD = [
  { id: "w.add2", label: "이야기 문제: 두 자리 수의 덧셈", ex: "운동장에 학생 28명이 있었는데 15명이 더 왔어요", gen: (r) => addWord(r, int(r, 12, 69), int(r, 8, 29)) },
  { id: "w.sub2", label: "이야기 문제: 두 자리 수의 뺄셈", ex: "사탕 52개 중 17개를 주었어요. 남은 것은?", gen: (r) => { const a = int(r, 31, 95), b = int(r, 7, a - 10); return subWord(r, a, b); } },
  { id: "w.add3", label: "이야기 문제: 세 자리 수의 덧셈", ex: "구슬 368개와 254개", gen: (r) => addWord(r, int(r, 120, 599), int(r, 105, 399)) },
  { id: "w.sub3", label: "이야기 문제: 세 자리 수의 뺄셈", ex: "색종이 523장 중 286장", gen: (r) => { const a = int(r, 300, 999), b = int(r, 105, a - 100); return subWord(r, a, b); } },
  { id: "w.mul21", label: "이야기 문제: (두 자리 수)×(한 자리 수)", ex: "한 상자에 귤 24개씩 6상자", gen: (r) => mulWord(r, int(r, 12, 98), int(r, 2, 9)) },
  { id: "w.mul31", label: "이야기 문제: (세 자리 수)×(한 자리 수)", ex: "한 상자에 구슬 125개씩 4상자", gen: (r) => mulWord(r, int(r, 102, 999), int(r, 2, 9)) },
  { id: "w.mul22", label: "이야기 문제: (두 자리 수)×(두 자리 수)", ex: "한 줄에 24명씩 15줄", gen: (r) => mulWord(r, int(r, 12, 98), int(r, 11, 49)) },
  { id: "w.mul32", label: "이야기 문제: (세 자리 수)×(두 자리 수)", ex: "공책 한 권 850원, 24권", gen: (r) => mulWord(r, int(r, 105, 990), int(r, 11, 39)) },
  { id: "w.div", label: "이야기 문제: 똑같이 나누기 (곱셈구구 범위)", ex: "사탕 24개를 6명에게 똑같이", gen: (r) => divWord(r, int(r, 2, 9), int(r, 2, 9)) },
  { id: "w.div1", label: "이야기 문제: (두·세 자리 수)÷(한 자리 수)", ex: "구슬 96개를 4명에게", gen: (r) => divWord(r, int(r, 11, 99), int(r, 2, 9)) },
  { id: "w.divr", label: "이야기 문제: 나머지가 있는 나눗셈", ex: "사탕 47개를 6명에게 — 남는 것, 한 명에게, 필요한 상자", gen: (r) => { const k = int(r, 3, 9); return divRemWord(r, int(r, 2, 24), k, int(r, 1, k - 1)); } },
  { id: "w.div2", label: "이야기 문제: (세 자리 수)÷(두 자리 수)", ex: "색종이 432장을 24명에게", gen: (r) => { for (;;) { const k = int(r, 12, 39), q = int(r, 4, 30); if (q * k >= 100 && q * k <= 999) return r() < 0.6 ? divWord(r, q, k) : divRemWord(r, q, k, int(r, 1, k - 1)); } } },
  { id: "w.mix", label: "이야기 문제: 자연수의 혼합 계산", ex: "5000원으로 800원짜리 3개를 사고 남은 돈", gen: (r) => {
    const [x] = twoNames(r);
    return pick(r, [
      () => { const p = int(r, 3, 15) * 100, c = int(r, 2, 5), m = (Math.ceil((p * c) / 1000) + int(r, 1, 3)) * 1000; /* 남은 돈이 0 이 되지 않게 */ return { t: `${jo(x, "이", "")}는 ${nu(m, "원", "을", "를")} 가지고 ${comma(p)}원짜리 과자를 ${c}개 샀어요. 남은 돈은 얼마인가요?`, a: m - p * c }; },
      () => { const p = int(r, 5, 20) * 100, c = int(r, 2, 6), q = int(r, 2, 9) * 100, d = int(r, 2, 6); return { t: `${comma(p)}원짜리 공책 ${c}권과 ${comma(q)}원짜리 연필 ${d}자루를 샀어요. 모두 얼마인가요?`, a: p * c + q * d }; },
      () => { const k = int(r, 3, 8), each = int(r, 3, 9), more = int(r, 2, 9), [t, u] = pick(r, THINGS); return { t: `${t} ${nu(k * each, u, "을", "를")} ${k}명이 똑같이 나누어 가진 뒤, ${jo(x, "이", "")}는 ${nu(more, u, "을", "를")} 더 받았어요. ${jo(x, "이", "")}가 가진 ${jo(t, "은", "는")} 몇 ${u}인가요?`, a: each + more }; },
    ])();
  } },
  { id: "w.fr.same", label: "이야기 문제: 분모가 같은 분수의 덧셈과 뺄셈", ex: "우유를 어제 2/5L, 오늘 1/5L 마셨어요", gen: (r) => {
    const [t, u] = pick(r, [...LIQ, ...LEN, ...WT]), d = int(r, 3, 9);
    if (r() < 0.5) { const a = int(r, 1, d - 1), b = int(r, 1, d - 1), w1 = int(r, 0, 2), w2 = int(r, 0, 2); return frWord(`${t} ${fr(w1, a, d)}${uj(u, "과", "와")} ${fr(w2, b, d)}${uj(u, "을", "를")} 합하면 모두 몇 ${u}인가요?`, red((w1 + w2) * d + a + b, d)); }
    const W = int(r, 2, 4), w = int(r, 0, W - 1), b = int(r, 1, d - 1); return frWord(`${t} ${W}${u} 중에서 ${fr(w, b, d)}${uj(u, "을", "를")} 썼어요. 남은 ${jo(t, "은", "는")} 몇 ${u}인가요?`, red(W * d - (w * d + b), d));
  } },
  { id: "w.fr.diff", label: "이야기 문제: 분모가 다른 분수의 덧셈과 뺄셈", ex: "주스 1/2L와 1/3L", gen: (r) => {
    const [t, u] = pick(r, [...LIQ, ...LEN, ...WT]);
    for (;;) { const b = int(r, 2, 8), d = int(r, 2, 8); if (b === d) continue; const a = int(r, 1, b - 1), c = int(r, 1, d - 1); if (gcd(a, b) !== 1 || gcd(c, d) !== 1) continue;
      if (r() < 0.5) return frWord(`${t} ${fr(0, a, b)}${uj(u, "과", "와")} ${fr(0, c, d)}${uj(u, "을", "를")} 합하면 모두 몇 ${u}인가요?`, red(a * d + c * b, b * d));
      if (a * d === c * b) continue; const [x, y] = a * d > c * b ? [[a, b], [c, d]] : [[c, d], [a, b]];
      return frWord(`${t} ${fr(0, ...x)}${u} 중에서 ${fr(0, ...y)}${uj(u, "을", "를")} 썼어요. 남은 ${jo(t, "은", "는")} 몇 ${u}인가요?`, red(x[0] * y[1] - y[0] * x[1], x[1] * y[1])); }
  } },
  { id: "w.fr.mul", label: "이야기 문제: 분수의 곱셈", ex: "한 병에 3/4L씩 6병", gen: (r) => {
    const [t, u] = pick(r, [...LIQ, ...WT]);
    for (;;) { const d = int(r, 2, 9), n = int(r, 1, d - 1); if (gcd(n, d) !== 1) continue; const k = int(r, 2, 9);
      if (r() < 0.6) return frWord(`한 병에 ${t} ${fr(0, n, d)}${u}씩 들어 있어요. ${k}병에 들어 있는 ${jo(t, "은", "는")} 모두 몇 ${u}인가요?`, red(n * k, d));
      const d2 = int(r, 2, 9), n2 = int(r, 1, d2 - 1); return frWord(`${t} ${fr(0, n, d)}${u}의 ${fr(0, n2, d2)}만큼 썼어요. 쓴 ${jo(t, "은", "는")} 몇 ${u}인가요?`, red(n * n2, d * d2)); }
  } },
  { id: "w.dec.as", label: "이야기 문제: 소수의 덧셈과 뺄셈", ex: "리본 1.25m와 0.8m", gen: (r) => {
    const [t, u] = pick(r, [...LEN, ...WT, ...LIQ]), p = int(r, 1, 2), a = int(r, 11, p === 1 ? 99 : 999), b = int(r, 11, a - 1);
    if (a % 10 === 0 || b % 10 === 0) return { t: `${t} ${decStr(a + 1, p)}${uj(u, "과", "와")} ${decStr(b + 1, p)}${uj(u, "을", "를")} 합하면 모두 몇 ${u}인가요?`, a: decStr(a + b + 2, p), f: "dec" };
    return r() < 0.5 ? { t: `${t} ${decStr(a, p)}${uj(u, "과", "와")} ${decStr(b, p)}${uj(u, "을", "를")} 합하면 모두 몇 ${u}인가요?`, a: decStr(a + b, p), f: "dec" }
      : { t: `${t} ${decStr(a, p)}${u} 중에서 ${decStr(b, p)}${uj(u, "을", "를")} 썼어요. 남은 ${jo(t, "은", "는")} 몇 ${u}인가요?`, a: decStr(a - b, p), f: "dec" };
  } },
  { id: "w.dec.mul", label: "이야기 문제: 소수의 곱셈", ex: "한 개 1.2kg, 5개의 무게", gen: (r) => {
    const [t, u] = pick(r, [...WT, ...LIQ]), a = int(r, 11, 99), k = int(r, 2, 9), v = a % 10 ? a : a + 1, g = u === "L" ? "병" : "봉지";   // 물·우유는 병, 가루·찰흙은 봉지
    return { t: `한 ${g}에 ${t} ${decStr(v, 1)}${u}씩 들어 있어요. ${k}${g}에 든 ${jo(t, "은", "는")} 모두 몇 ${u}인가요?`, a: decStr(v * k, 1), f: "dec" };
  } },
  { id: "w.dec.div", label: "이야기 문제: 소수의 나눗셈", ex: "끈 7.5m를 3명이 똑같이", gen: (r) => {
    const [t, u] = pick(r, [...LEN, ...LIQ, ...WT]);
    for (;;) { const k = int(r, 2, 9), q = int(r, 11, 199); if (q % 10 === 0 || (q * k) % 10 === 0) continue; return { t: `${t} ${decStr(q * k, 1)}${uj(u, "을", "를")} ${k}명이 똑같이 나누어 가지면 한 명이 몇 ${u}씩 가지나요?`, a: decStr(q, 1), f: "dec" }; }
  } },
];
