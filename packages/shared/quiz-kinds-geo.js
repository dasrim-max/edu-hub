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
  { id: "g.cubes", label: "그림 보고 쌓기나무의 개수 (숨은 쌓기나무 없음)", ex: "한 줄로 쌓은 모양", gen: (r) => {
    const n = int(r, 3, 6), m = Array.from({ length: n }, () => int(r, 1, 4));
    return { t: "쌓기나무는 모두 몇 개인가요? (보이지 않는 쌓기나무는 없어요)", a: m.reduce((x, y) => x + y, 0), g: { t: "cubes", m }, u: "개" };
  } },
];
