// 쌤허브 문제 만들기: 빈칸(□) 채우기 문제 유형(순수 함수, 1~2학년). quiz-kinds.js 가 이 목록을 합친다.
// 문제 글에 □ 가 있으면 화면 문구 q.s 는 " = ?" 없이 그대로(quiz.js 의 questionText). 답은 □ 에 들어갈 자연수(정수 칸 그대로).
// 대상 차시(국정 1~2학년): 1-1 모으기와 가르기, 2-1 덧셈과 뺄셈의 관계·□가 사용된 식·묶어 세기·몇의 몇 배, 2-2 곱셈구구로 문제 해결.
// 서버 사본: supabase/functions/_shared/quiz-kinds-box.js (똑같아야 함)

import { josa } from "./quiz-kinds-56.js";

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const box = (t, a) => ({ t, a });
/** 숫자 뒤 조사만 */
const pp = (n, withB, noB) => josa(n, withB, noB).slice(String(n).length);

/** 낱말 끝 글자에 받침이 있으면 withB, 없으면 noB: jo("사탕", "이", "가") → "사탕이" */
const jo = (w, withB, noB) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c <= 11171 && c % 28 ? withB : noB); };

/** 곱셈구구 이야기 장면: [묶음, 묶음 세는 말, 세는 것, 단위, 한 묶음에 몇 개(없으면 2~9개 "씩")] */
const SCENES = [
  ["봉지", "봉지", "사탕", "개"], ["상자", "상자", "귤", "개"], ["접시", "접시", "쿠키", "개"], ["바구니", "바구니", "사과", "개"], ["필통", "개", "연필", "자루"],
  ["자동차", "대", "바퀴", "개", 4], ["세발자전거", "대", "바퀴", "개", 3], ["꽃", "송이", "꽃잎", "장", 5], ["문어", "마리", "다리", "개", 8],
  ["강아지", "마리", "다리", "개", 4], ["오리", "마리", "다리", "개", 2], ["무당벌레", "마리", "다리", "개", 6],
];

export const KINDS_BOX = [
  // ── 1-1 모으기와 가르기(9까지)
  { id: "box.gather", label: "모으기 (□ 채우기)", ex: "2와 3을 모으면 □", gen: (r) => {
    const a = int(r, 1, 8), b = int(r, 1, 9 - a); return box(`${josa(a, "과", "와")} ${b}${pp(b, "을", "를")} 모으면 □`, a + b);
  } },
  { id: "box.split", label: "가르기 (□ 채우기)", ex: "7을 가르면 3과 □", gen: (r) => {
    const n = int(r, 2, 9), a = int(r, 1, n - 1);
    return box(`${josa(n, "을", "를")} 가르면 ${josa(a, "과", "와")} □`, n - a);   // □ 뒤에 조사가 오지 않게
  } },
  // ── 2-1 덧셈과 뺄셈의 관계: 덧셈식 ↔ 뺄셈식
  { id: "box.rel", label: "덧셈과 뺄셈의 관계 (□ 채우기)", ex: "8 + 5 = 13 이면 13 − 5 = □", gen: (r) => {
    const a = int(r, 3, 59), b = int(r, 2, 39), c = a + b;   // 99 이하
    return pick(r, [
      () => box(`${a} + ${b} = ${c} 이면 ${c} − ${b} = □`, a),
      () => box(`${a} + ${b} = ${c} 이면 ${c} − ${a} = □`, b),
      () => box(`${c} − ${b} = ${a} 이면 ${a} + ${b} = □`, c),
      () => box(`${c} − ${a} = ${b} 이면 ${b} + □ = ${c}`, a),
    ])();
  } },
  // ── 2-1 □가 사용된 식: □의 값 구하기(두 자리 수 범위)
  { id: "box.addunk", label: "□가 사용된 덧셈식", ex: "□ + 5 = 12, 26 + □ = 41", gen: (r) => {
    const a = int(r, 2, 69), b = int(r, 2, 29), c = a + b;
    return r() < 0.5 ? box(`□ + ${b} = ${c}`, a) : box(`${a} + □ = ${c}`, b);
  } },
  { id: "box.subunk", label: "□가 사용된 뺄셈식", ex: "□ − 6 = 9, 15 − □ = 8", gen: (r) => {
    const c = int(r, 11, 99), b = int(r, 2, Math.min(39, c - 2)), a = c - b;
    return r() < 0.5 ? box(`□ − ${b} = ${a}`, c) : box(`${c} − □ = ${a}`, b);
  } },
  // ── 2-1 곱셈: 묶어 세기·몇의 몇 배
  { id: "box.count", label: "묶어 세기·뛰어 세기 (□ 채우기)", ex: "4씩 3묶음은 □", gen: (r) => {
    const n = int(r, 2, 9), k = int(r, 2, 6);
    if (r() < 0.5) return box(`${n}씩 ${k}묶음은 □`, n * k);
    const seq = Array.from({ length: 5 }, (_, i) => n * (i + 1)), hole = int(r, 1, 4);
    return box(`${n}씩 뛰어 세면 ${seq.map((v, i) => (i === hole ? "□" : v)).join(", ")}`, seq[hole]);
  } },
  { id: "box.times", label: "몇의 몇 배 (□ 채우기)", ex: "3의 4배는 □", gen: (r) => {
    const n = int(r, 2, 9), k = int(r, 2, 6);
    return r() < 0.6 ? box(`${n}의 ${k}배는 □`, n * k) : box(`${n}씩 ${k}묶음은 ${n}의 □배`, k);
  } },
  // ── 2-2 곱셈구구로 문제 해결
  { id: "box.mulunk", label: "곱셈구구에서 □의 값", ex: "7 × □ = 42", gen: (r) => {
    const a = int(r, 2, 9), b = int(r, 1, 9); return r() < 0.5 ? box(`${a} × □ = ${a * b}`, b) : box(`□ × ${b} = ${a * b}`, a);
  } },
  { id: "box.mulword", label: "곱셈구구 이야기 문제", ex: "한 봉지에 사탕이 6개씩, 4봉지에는 모두 몇 개?", gen: (r) => {
    const [g, cnt, thing, u, fixed] = pick(r, SCENES), n = fixed || int(r, 2, 9), k = int(r, 2, 9);
    const t = fixed
      ? `${jo(g, "은", "는")} 한 ${cnt}에 ${jo(thing, "이", "가")} ${n}${u} 있어요. ${g} ${k}${cnt}의 ${jo(thing, "은", "는")} 모두 몇 ${u}인가요?`
      : `한 ${g}에 ${jo(thing, "이", "가")} ${n}${u}씩 들어 있어요. ${k}${cnt}에는 ${jo(thing, "이", "가")} 모두 몇 ${u}인가요?`;
    return box(t, n * k);
  } },
];
