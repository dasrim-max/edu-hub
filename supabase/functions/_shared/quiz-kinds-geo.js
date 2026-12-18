// 쌤허브 문제 만들기: 도형 그림 문제 유형(순수 함수). quiz-kinds.js 가 이 목록을 합친다.
// 문제에 그림 설명 q.g 가 붙는다(그림 자체가 아니라 데이터 — 서버에서도 같은 문제를 만들 수 있게).
//   학생 화면은 quiz-answer.js 의 renderQuestion 이 q.g 를 quiz-figure.js 로 그린다(길이·각에 맞춘 비율, 운영 교사가 맡김 2026-12-18).
//   q.g 의 모양: { t: "rect"|"reg"|"para"|"tri"|"trap"|"rhom"|"angt"|"angq"|"angl"|"circ"|"box"|"cubes", ...치수 }
//   치수는 숫자만(그림 글자는 숫자 + 단위). 답 형식은 다른 유형과 같다(정수, 원은 "dec").
// 학생에게는 s·f·u·g 를 보낸다(정답 a 는 빼고).
// 서버 사본: supabase/functions/_shared/quiz-kinds-geo.js (똑같아야 함)

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
/** 원주율 3.14 계산을 소수 글자로(끝 0 없이): n 은 100 배 값 */
const dec2 = (n) => { const s = String(n).padStart(3, "0"), w = s.slice(0, -2), f = s.slice(-2).replace(/0+$/, ""); return f ? `${w}.${f}` : w; };
const POLY = { 3: "정삼각형", 4: "정사각형", 5: "정오각형", 6: "정육각형", 8: "정팔각형" };

/** 사각형 네 각(50~140도, 합 360)과 그 모양이 그려지는지(볼록, 비율이 너무 길쭉하지 않게) */
function quadAngles(r) {
  for (;;) {
    const A = int(r, 6, 13) * 10, B = int(r, 6, 13) * 10 - int(r, 0, 1) * 5, D = int(r, 6, 13) * 10 + int(r, 0, 1) * 5, C = 360 - A - B - D;
    if (C < 50 || C > 140) continue;
    const rad = (d) => (d * Math.PI) / 180, P = [0, 0], Bp = [1, 0], Dp = [0.75 * Math.cos(rad(A)), 0.75 * Math.sin(rad(A))];
    const u1 = [Math.cos(rad(180 - B)), Math.sin(rad(180 - B))], u2 = [Math.cos(rad(A + D - 180)), Math.sin(rad(A + D - 180))];
    const det = u1[0] * -u2[1] - u1[1] * -u2[0]; if (Math.abs(det) < 1e-6) continue;
    const dx = Dp[0] - Bp[0], dy = Dp[1] - Bp[1], t = (dx * -u2[1] - dy * -u2[0]) / det, s = (u1[0] * dy - u1[1] * dx) / det;
    if (t < 0.35 || s < 0.25 || t > 1.6 || s > 1.6) continue;
    void P; return { A, B, C, D };
  }
}

// ── 합동·선대칭·그래프 도우미
/** 낱말 끝 글자 받침에 맞춘 조사: jo("키", "을", "를") → "키를" */
const jo = (w, withB, noB) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c <= 11171 && c % 28 ? withB : noB); };
const LET1 = ["ㄱ", "ㄴ", "ㄷ"], LET2 = ["ㄹ", "ㅁ", "ㅂ"];   // 대응: ㄱ↔ㄹ, ㄴ↔ㅁ, ㄷ↔ㅂ (자음 이름은 모두 받침 → "은")
const SIDE = [[0, 1], [1, 2], [2, 0]];
/** 세 변이 자연수인 삼각형(너무 납작하지 않게: 가장 작은 각 25° 이상) */
function niceTri(r) {
  for (;;) {
    const a = int(r, 4, 12), b = int(r, 4, 12), c = int(r, 4, 12);
    if (a + b <= c || b + c <= a || c + a <= b) continue;
    const ang = [Math.acos((b * b + c * c - a * a) / (2 * b * c)), Math.acos((a * a + c * c - b * b) / (2 * a * c))];
    if (Math.min(...ang, Math.PI - ang[0] - ang[1]) < (25 * Math.PI) / 180) continue;
    return [a, b, c];   // ㄱㄴ, ㄴㄷ, ㄷㄱ
  }
}
const BAR_THEMES = [
  ["좋아하는 과일", "명", ["사과", "배", "포도", "귤", "수박"]], ["좋아하는 운동", "명", ["축구", "야구", "줄넘기", "수영", "배구"]],
  ["좋아하는 계절", "명", ["봄", "여름", "가을", "겨울"]], ["기르고 싶은 동물", "명", ["강아지", "고양이", "토끼", "햄스터", "앵무새"]],
];
/** [제목, 단위, 가로 눈금, 값 범위, "가장 ○○ 때"] */
const LINE_THEMES = [
  ["교실 온도", "도", ["9시", "10시", "11시", "12시", "1시"], [12, 26], "높을"], ["화분에 심은 콩나물의 키", "cm", ["1일", "2일", "3일", "4일", "5일"], [2, 30], "클"],
  ["강아지의 무게", "kg", ["1월", "2월", "3월", "4월", "5월"], [2, 20], "무거울"], ["운동장 기온", "도", ["10시", "11시", "12시", "1시", "2시"], [10, 30], "높을"],
];
/** 눈금 한 칸 크기와 그 배수인 값들 */
function scaled(r, n, lo, hi) {
  const step = pick(r, hi - lo > 14 ? [2, 5] : [1, 2]);
  for (;;) { const v = Array.from({ length: n }, () => step * int(r, Math.ceil(lo / step), Math.floor(hi / step))); if (new Set(v).size >= n - 1) return { v, step }; }
}

// ── 위·앞·옆에서 본 모양: 두 줄로 쌓은 쌓기나무(앞줄 0~2층, 뒷줄은 앞줄보다 낮지 않게 → 숨은 칸 없음)
/** 본 모양 = 칸의 높이 목록(왼쪽부터). 위는 [앞줄 칸들, 뒷줄 칸들] 의 있음(1)/없음(0) */
const viewOf = (m, dir) => {
  const [front, back] = m, n = front.length;
  if (dir === "앞") return Array.from({ length: n }, (_, i) => Math.max(front[i], back[i]));
  if (dir === "옆") return [Math.max(...front), Math.max(...back)];   // 오른쪽에서 보면 왼쪽이 앞줄
  return [front.map((v) => (v ? 1 : 0)), back.map((v) => (v ? 1 : 0))];
};
const keyOf = (v) => JSON.stringify(v);
const PRISM = { 3: "삼", 4: "사", 5: "오", 6: "육", 7: "칠", 8: "팔" };
/** 그림그래프 주제: [제목, 세는 것, 단위, 항목 4개] */
const PIC_THEMES = [
  ["마을별 학생 수", "학생 수", "명", ["가 마을", "나 마을", "다 마을", "라 마을"]],
  ["반별로 모은 빈 병의 수", "빈 병의 수", "개", ["1반", "2반", "3반", "4반"]],
  ["농장별 사과 생산량", "사과 생산량", "상자", ["햇살 농장", "푸른 농장", "바람 농장", "들꽃 농장"]],
  ["가게별 팔린 우유의 수", "팔린 우유의 수", "병", ["가 가게", "나 가게", "다 가게", "라 가게"]],
];
const LETTERS = ["가", "나", "다", "라"];

export const KINDS_GEO = [
  // ── 직사각형·정사각형·정다각형
  { id: "g.rect.per", label: "그림 보고 직사각형(정사각형)의 둘레", ex: "가로 9cm, 세로 5cm 그림", gen: (r) => {
    const w = int(r, 3, 15), h = r() < 0.25 ? w : int(r, 2, 12), sq = w === h;
    return { t: `${sq ? "정사각형" : "직사각형"}의 둘레는 몇 cm인가요?`, a: 2 * (w + h), g: { t: "rect", w, h }, u: "cm" };
  } },
  { id: "g.rect.area", label: "그림 보고 직사각형(정사각형)의 넓이", ex: "가로 9cm, 세로 5cm 그림", gen: (r) => {
    const w = int(r, 3, 15), h = r() < 0.25 ? w : int(r, 2, 12), sq = w === h;
    return { t: `${sq ? "정사각형" : "직사각형"}의 넓이는 몇 cm²인가요?`, a: w * h, g: { t: "rect", w, h }, u: "cm²" };
  } },
  { id: "g.reg.per", label: "그림 보고 정다각형의 둘레", ex: "한 변 6cm 정오각형", gen: (r) => {
    const n = pick(r, [3, 4, 5, 6, 8]), s = int(r, 2, 15);
    return { t: `${POLY[n]}의 둘레는 몇 cm인가요?`, a: n * s, g: { t: "reg", n, s }, u: "cm" };
  } },
  // ── 넓이(밑변·높이·대각선)
  { id: "g.para.area", label: "그림 보고 평행사변형의 넓이", ex: "밑변 10cm, 높이 6cm", gen: (r) => {
    const b = int(r, 4, 14), h = int(r, 3, 10), s = int(r, 1, Math.max(1, Math.floor(b / 2)));
    return { t: "평행사변형의 넓이는 몇 cm²인가요?", a: b * h, g: { t: "para", b, h, s }, u: "cm²" };
  } },
  { id: "g.tri.area", label: "그림 보고 삼각형의 넓이", ex: "밑변 12cm, 높이 7cm", gen: (r) => {
    for (;;) { const b = int(r, 4, 16), h = int(r, 3, 12); if ((b * h) % 2) continue; const p = int(r, 1, b - 1); return { t: "삼각형의 넓이는 몇 cm²인가요?", a: (b * h) / 2, g: { t: "tri", b, h, p }, u: "cm²" }; }
  } },
  { id: "g.trap.area", label: "그림 보고 사다리꼴의 넓이", ex: "윗변 6cm, 아랫변 11cm, 높이 5cm", gen: (r) => {
    for (;;) { const b = int(r, 6, 16), a = int(r, 2, b - 2), h = int(r, 3, 10); if (((a + b) * h) % 2) continue; return { t: "사다리꼴의 넓이는 몇 cm²인가요?", a: ((a + b) * h) / 2, g: { t: "trap", a, b, h }, u: "cm²" }; }
  } },
  { id: "g.rhom.area", label: "그림 보고 마름모의 넓이", ex: "대각선 12cm, 8cm", gen: (r) => {
    for (;;) { const p = int(r, 4, 16), q = int(r, 4, 14); if (p === q || (p * q) % 2) continue; return { t: "마름모의 넓이는 몇 cm²인가요?", a: (p * q) / 2, g: { t: "rhom", p, q }, u: "cm²" }; }
  } },
  // ── 각도
  { id: "g.ang.tri", label: "그림 보고 삼각형의 모르는 각", ex: "65°, 50° → □", gen: (r) => {
    for (;;) { const a = int(r, 5, 20) * 5, b = int(r, 5, 20) * 5, c = 180 - a - b; if (c >= 30) return { t: "□ 안에 알맞은 각도는 몇 도인가요?", a: c, g: { t: "angt", a, b }, u: "°" }; }
  } },
  { id: "g.ang.quad", label: "그림 보고 사각형의 모르는 각", ex: "세 각을 보고 □", gen: (r) => {
    const q = quadAngles(r); return { t: "□ 안에 알맞은 각도는 몇 도인가요?", a: q.C, g: { t: "angq", ...q }, u: "°" };
  } },
  { id: "g.ang.line", label: "그림 보고 직선 위의 모르는 각", ex: "130° → □", gen: (r) => {
    const x = int(r, 4, 32) * 5; return { t: "□ 안에 알맞은 각도는 몇 도인가요?", a: 180 - x, g: { t: "angl", x }, u: "°" };
  } },
  // ── 원
  { id: "g.circ.r", label: "그림 보고 원의 반지름·지름", ex: "지름 10cm → 반지름", gen: (r) => {
    const rad = int(r, 2, 15), askR = r() < 0.5;
    return askR ? { t: "원의 반지름은 몇 cm인가요?", a: rad, g: { t: "circ", r: rad, show: "d" }, u: "cm" }
      : { t: "원의 지름은 몇 cm인가요?", a: 2 * rad, g: { t: "circ", r: rad, show: "r" }, u: "cm" };
  } },
  { id: "g.circ.c", label: "그림 보고 원주 (원주율 3.14)", ex: "지름 10cm", gen: (r) => {
    const rad = int(r, 2, 15), show = pick(r, ["r", "d"]);
    return { t: "원의 원주는 몇 cm인가요? (원주율 3.14)", a: dec2(2 * rad * 314), f: "dec", g: { t: "circ", r: rad, show }, u: "cm" };
  } },
  { id: "g.circ.a", label: "그림 보고 원의 넓이 (원주율 3.14)", ex: "반지름 5cm", gen: (r) => {
    const rad = int(r, 2, 12), show = pick(r, ["r", "d"]);
    return { t: "원의 넓이는 몇 cm²인가요? (원주율 3.14)", a: dec2(rad * rad * 314), f: "dec", g: { t: "circ", r: rad, show }, u: "cm²" };
  } },
  // ── 직육면체·쌓기나무
  { id: "g.box.vol", label: "그림 보고 직육면체의 부피", ex: "6cm, 4cm, 3cm", gen: (r) => {
    const a = int(r, 2, 10), b = int(r, 2, 10), c = int(r, 2, 10); return { t: "직육면체의 부피는 몇 cm³인가요?", a: a * b * c, g: { t: "box", a, b, c }, u: "cm³" };
  } },
  { id: "g.box.surf", label: "그림 보고 직육면체의 겉넓이", ex: "6cm, 4cm, 3cm", gen: (r) => {
    const a = int(r, 2, 10), b = int(r, 2, 10), c = int(r, 2, 10); return { t: "직육면체의 겉넓이는 몇 cm²인가요?", a: 2 * (a * b + b * c + c * a), g: { t: "box", a, b, c }, u: "cm²" };
  } },
  { id: "g.cubes.top", label: "위에서 본 모양에 수를 쓴 쌓기나무의 개수", ex: "2×3 칸에 1~4", gen: (r) => {
    for (;;) { const rows = int(r, 2, 3), cols = int(r, 2, 3), m = Array.from({ length: rows }, () => Array.from({ length: cols }, () => int(r, 0, 4)));
      if (m.flat().filter((v) => v > 0).length < 3) continue;
      return { t: "위에서 본 모양의 각 자리에 쌓은 쌓기나무의 개수를 썼어요. 쌓기나무는 모두 몇 개인가요?", a: m.flat().reduce((x, y) => x + y, 0), g: { t: "top", m }, u: "개" }; }
  } },
  // ── 합동: 두 삼각형이 합동일 때 대응변·대응각
  { id: "g.cong", label: "합동인 두 삼각형의 대응변·대응각", ex: "변 ㄴㄷ 7cm → 변 ㅁㅂ", gen: (r) => {
    const s3 = niceTri(r), flip = r() < 0.5, k = int(r, 0, 2);
    if (r() < 0.6) { const [i, j] = SIDE[k]; return { t: `두 삼각형은 서로 합동이에요. 변 ${LET2[i]}${LET2[j]}은 몇 cm인가요?`, a: s3[k], g: { t: "cong", s: s3, flip, show: "side" }, u: "cm" }; }
    // s3 = [ㄱㄴ, ㄴㄷ, ㄷㄱ]. 꼭짓점 각: ㄱ 은 ㄱㄴ·ㄷㄱ 사이, ㄷ 은 ㄴㄷ·ㄷㄱ 사이(코사인 법칙), ㄴ 은 나머지. 표시는 반올림한 자연수(합 180)
    const [a, b, c] = s3, deg = (x) => Math.round((x * 180) / Math.PI);
    const atG = deg(Math.acos((a * a + c * c - b * b) / (2 * a * c))), atD = deg(Math.acos((b * b + c * c - a * a) / (2 * b * c))), angs = [atG, 180 - atG - atD, atD];   // ㄱ, ㄴ, ㄷ
    const name = [`${LET2[2]}${LET2[0]}${LET2[1]}`, `${LET2[0]}${LET2[1]}${LET2[2]}`, `${LET2[1]}${LET2[2]}${LET2[0]}`][k];
    return { t: `두 삼각형은 서로 합동이에요. 각 ${name}은 몇 도인가요?`, a: angs[k], g: { t: "cong", s: s3, flip, show: "angle", ang: angs }, u: "°" };
  } },
  // ── 선대칭도형: 대칭축 왼쪽의 길이로 오른쪽 대응변
  { id: "g.sym", label: "선대칭도형의 대응변", ex: "집 모양 오각형, 대칭축 점선", gen: (r) => {
    const k = int(r, 1, 3), wall = int(r, 3, 12), ask = pick(r, ["roof", "wall"]);
    return { t: "선대칭도형이에요. □ 안에 알맞은 수는 몇인가요?", a: ask === "roof" ? 5 * k : wall, g: { t: "sym", k, wall, ask }, u: "cm" };
  } },
  // ── 그래프 읽기
  { id: "g.bar", label: "막대그래프 읽기", ex: "좋아하는 과일: 가장 많은 것, 두 항목의 차, 모두", gen: (r) => {
    const [title, u, cats0] = pick(r, BAR_THEMES), n = Math.min(cats0.length, int(r, 4, 5)), cats = cats0.slice(0, n);
    for (;;) {
      const { v, step } = scaled(r, n, 2, pick(r, [10, 20, 40])), max = Math.max(...v);
      if (v.filter((x) => x === max).length > 1) continue;
      const g = { t: "bar", title, u, cats, v, step };
      const i = int(r, 0, n - 1); let j = int(r, 0, n - 1); while (j === i || v[j] === v[i]) j = (j + 1) % n;
      const [hi, lo] = v[i] > v[j] ? [i, j] : [j, i], who = title.replace("좋아하는 ", "").replace("기르고 싶은 ", "");
      return pick(r, [
        () => ({ t: `${jo(title, "을", "를")} 조사한 막대그래프예요. 가장 많은 학생이 고른 ${who}의 학생 수는 몇 명인가요?`, a: max, g, u }),
        () => ({ t: `${jo(title, "을", "를")} 조사한 막대그래프예요. ${jo(cats[hi], "을", "를")} 고른 학생은 ${jo(cats[lo], "을", "를")} 고른 학생보다 몇 명 더 많나요?`, a: v[hi] - v[lo], g, u }),
        () => ({ t: `${jo(title, "을", "를")} 조사한 막대그래프예요. 조사한 학생은 모두 몇 명인가요?`, a: v.reduce((x, y) => x + y, 0), g, u }),
      ])();
    }
  } },
  { id: "g.lineg", label: "꺾은선그래프 읽기", ex: "교실 온도: 가장 높을 때, 두 때의 차", gen: (r) => {
    const [title, u, xs, [lo, hi], most] = pick(r, LINE_THEMES);
    for (;;) {
      const { v, step } = scaled(r, 5, lo, hi), max = Math.max(...v);
      if (v.filter((x) => x === max).length > 1) continue;
      const g = { t: "lineg", title, u, xs, v, step }, i = int(r, 0, 4); let j = int(r, 0, 4); while (j === i || v[j] === v[i]) j = (j + 1) % 5;
      return pick(r, [
        () => ({ t: `${jo(title, "을", "를")} 나타낸 꺾은선그래프예요. 가장 ${most} 때는 몇 ${u}인가요?`, a: max, g, u }),
        () => ({ t: `${jo(title, "을", "를")} 나타낸 꺾은선그래프예요. ${jo(xs[i], "과", "와")} ${xs[j]}의 차는 몇 ${u}인가요?`, a: Math.abs(v[i] - v[j]), g, u }),
        () => ({ t: `${jo(title, "을", "를")} 나타낸 꺾은선그래프예요. ${xs[i]}에는 몇 ${u}인가요?`, a: v[i], g, u }),
      ])();
    }
  } },
  { id: "g.view", label: "위·앞·옆에서 본 모양 고르기 (쌓기나무)", ex: "앞에서 본 모양은 가~라 중 어느 것?", gen: (r) => {
    for (;;) {
      const n = int(r, 2, 3), front = Array.from({ length: n }, () => int(r, 0, 2)), back = front.map((f) => int(r, Math.max(1, f), 3));
      if (front.every((v) => !v)) continue;
      const m = [front, back], dir = pick(r, ["앞", "옆", "위"]), right = viewOf(m, dir);
      // 틀린 보기: 다른 방향에서 본 모양, 좌우로 뒤집은 모양, 한 칸만 다른 모양
      const flip = dir === "위" ? right.map((row) => [...row].reverse()) : [...right].reverse();
      const bump = dir === "위" ? right.map((row, i) => (i ? row : row.map((v, j) => (j === 0 ? 1 - v : v)))) : right.map((v, i) => (i === right.length - 1 ? (v > 1 ? v - 1 : v + 1) : v));
      const others = (dir === "위" ? [] : ["앞", "옆"].filter((d) => d !== dir).map((d) => viewOf(m, d))).filter((v) => v.length === right.length);
      const opts = [right]; for (const o of [...others, flip, bump]) if (opts.length < 4 && !opts.some((x) => keyOf(x) === keyOf(o))) opts.push(o);
      if (opts.length < 3) continue;
      for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
      const c = LETTERS.slice(0, opts.length), a = c[opts.findIndex((x) => keyOf(x) === keyOf(right))];
      return { t: `쌓기나무로 쌓은 모양을 ${dir}에서 본 모양은 어느 것인가요?${dir === "옆" ? " (오른쪽 옆)" : ""}`, a, c, f: "choice", g: { t: "view", m, dir, opts } };
    }
  } },
  // ── 점대칭도형(평행사변형): 대칭의 중심, 대응변·대응각
  { id: "g.psym", label: "점대칭도형의 대응변·대응각", ex: "평행사변형, 대칭의 중심", gen: (r) => {
    const a = int(r, 5, 12), b = int(r, 3, 9), ang = int(r, 9, 15) * 5, side = r() < 0.7, k = int(r, 0, 1);
    return { t: "점대칭도형이에요. □ 안에 알맞은 수는 몇인가요?", a: side ? [a, b][k] : ang, g: { t: "psym", a, b, ang, ask: side ? ["a", "b"][k] : "ang" }, u: side ? "cm" : "°" };
  } },
  // ── 직육면체의 전개도: 가로 a, 세로 b, 높이 c — 한 모서리의 길이를 □
  { id: "g.net", label: "직육면체의 전개도에서 모서리 길이", ex: "전개도의 □ 의 길이", gen: (r) => {
    for (;;) { const a = int(r, 3, 9), b = int(r, 2, 7), c = int(r, 2, 6); if (a === b && b === c) continue; const ask = pick(r, ["a", "b", "c"]); return { t: "직육면체의 전개도예요. □ 안에 알맞은 수는 몇인가요?", a: { a, b, c }[ask], g: { t: "net", a, b, c, ask }, u: "cm" }; }
  } },
  // ── 띠그래프·원그래프(백분율): 빈 칸의 %, 전체 수에서 항목의 수
  { id: "g.band", label: "띠그래프 읽기", ex: "□ 의 백분율, 전체 40명 중 몇 명", gen: (r) => ratioGraph(r, "band") },
  { id: "g.pie", label: "원그래프 읽기", ex: "□ 의 백분율, 전체 40명 중 몇 명", gen: (r) => ratioGraph(r, "pie") },
  // ── 각기둥·각뿔: 구성 요소의 수(글 문제), 각기둥 전개도
  { id: "solid.count", label: "각기둥·각뿔의 꼭짓점·면·모서리 수", ex: "육각기둥의 모서리 수", gen: (r) => {
    const n = int(r, 3, 8), solid = pick(r, ["기둥", "뿔"]), part = pick(r, ["꼭짓점", "면", "모서리"]);
    const a = solid === "기둥" ? { 꼭짓점: 2 * n, 면: n + 2, 모서리: 3 * n }[part] : { 꼭짓점: n + 1, 면: n + 1, 모서리: 2 * n }[part];
    return { t: `${PRISM[n]}각${solid}의 ${jo(part, "은", "는")} 몇 개인가요?`, a, u: "개" };
  } },
  { id: "g.pnet", label: "각기둥의 전개도에서 길이", ex: "옆면을 이은 가로, 높이, 밑면의 변", gen: (r) => {
    const n = int(r, 3, 6), s2 = int(r, 2, 6), h = int(r, 3, 9), ask = pick(r, ["strip", "strip", "h", "s"]);
    const t = ask === "strip" ? `${PRISM[n]}각기둥의 전개도예요. 옆면을 이은 전체 가로(□)는 몇 cm인가요?` : `${PRISM[n]}각기둥의 전개도예요. □ 안에 알맞은 수는 몇인가요?`;
    return { t, a: ask === "strip" ? n * s2 : ask === "h" ? h : s2, g: { t: "pnet", n, s: s2, h, ask }, u: "cm" };
  } },
  // ── 원기둥의 전개도: 옆면의 가로 = 밑면의 둘레(원주율 3.14)
  { id: "g.cnet", label: "원기둥의 전개도에서 옆면의 가로, 밑면의 반지름", ex: "반지름 3cm → 옆면의 가로", gen: (r) => {
    const rad = int(r, 2, 8), h = int(r, 4, 12);
    return r() < 0.7 ? { t: "원기둥의 전개도예요. 옆면의 가로(□)는 몇 cm인가요? (원주율 3.14)", a: dec2(2 * rad * 314), f: "dec", g: { t: "cnet", r: rad, h, ask: "w" }, u: "cm" }
      : { t: "원기둥의 전개도예요. 밑면의 반지름(□)은 몇 cm인가요? (원주율 3.14)", a: rad, g: { t: "cnet", r: rad, h, ask: "r" }, u: "cm" };
  } },
  // ── 그림그래프: 큰 그림 10, 작은 그림 1
  { id: "g.pic", label: "그림그래프 읽기", ex: "큰 그림 10, 작은 그림 1", gen: (r) => {
    const [title, thing, cnt, cats] = pick(r, PIC_THEMES);
    let v; do v = cats.map(() => int(r, 11, 48)); while (new Set(v).size < 4);
    const g = { t: "pic", title, u: cnt, cats, v }, i = int(r, 0, 3), j = (i + int(r, 1, 3)) % 4;
    const [hi, lo] = v[i] > v[j] ? [i, j] : [j, i], head = `${jo(title, "을", "를")} 나타낸 그림그래프예요.`;
    return pick(r, [
      () => ({ t: `${head} ${cats[i]}의 ${jo(thing, "은", "는")} 몇 ${cnt}인가요?`, a: v[i], g, u: cnt }),
      () => ({ t: `${head} ${jo(cats[hi], "은", "는")} ${cats[lo]}보다 몇 ${cnt} 더 많나요?`, a: v[hi] - v[lo], g, u: cnt }),
      () => ({ t: `${head} 모두 몇 ${cnt}인가요?`, a: v.reduce((x, y) => x + y, 0), g, u: cnt }),
    ])();
  } },
  { id: "g.cubes", label: "그림 보고 쌓기나무의 개수 (숨은 쌓기나무 없음)", ex: "한 줄로 쌓은 모양", gen: (r) => {
    const n = int(r, 3, 6), m = Array.from({ length: n }, () => int(r, 1, 4));
    return { t: "쌓기나무는 모두 몇 개인가요? (보이지 않는 쌓기나무는 없어요)", a: m.reduce((x, y) => x + y, 0), g: { t: "cubes", m }, u: "개" };
  } },
];

/** 띠·원그래프 문제: 항목 4개(5% 단위, 10% 이상, 합 100). 빈 칸(□)의 % 또는 전체 학생 수에서 한 항목의 학생 수 */
function ratioGraph(r, t) {
  const [title, , cats0] = pick(r, BAR_THEMES), cats = cats0.slice(0, 4), kind = t === "band" ? "띠그래프" : "원그래프";
  for (;;) {
    const p = [int(r, 2, 8), int(r, 2, 8), int(r, 2, 8)].map((x) => x * 5), last = 100 - p[0] - p[1] - p[2];
    if (last < 10) continue;
    const pct = [...p, last];
    if (r() < 0.5) { const miss = int(r, 0, 3); return { t: `${jo(title, "을", "를")} 나타낸 ${kind}예요. □ 안에 알맞은 수는 몇인가요?`, a: pct[miss], g: { t, cats, pct, miss }, u: "%" }; }
    const N = pick(r, [20, 40, 60, 80, 100, 200]), i = int(r, 0, 3);
    return { t: `학생 ${N}명의 ${jo(title, "을", "를")} 조사한 ${kind}예요. ${jo(cats[i], "을", "를")} 고른 학생은 몇 명인가요?`, a: (N * pct[i]) / 100, g: { t, cats, pct, miss: -1 }, u: "명" };
  }
}
