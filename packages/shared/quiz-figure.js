// 쌤허브 문제 만들기: 도형 그림 그리기(학생 화면). q.g(quiz-kinds-geo.js 의 그림 설명)를 SVG 로 그린다.
//   import { drawFigure } from "/shared/quiz-figure.js";  el.append(drawFigure(q.g));
//   보통은 앱이 부르지 않는다 — quiz-answer.js 의 renderQuestion 이 q.g 가 있으면 문제 글 위에 그림을 넣는다.
// 그림은 길이·각에 맞춘 비율로 그린다. 색은 CSS(.ss-fig, --as-*)가 정한다. 글자는 textContent 로만.
// 화면 전용(DOM) — 서버에는 사본을 두지 않는다.

const NS = "http://www.w3.org/2000/svg";
const W = 480, H = 320;   // 그림 글자 30(화면에서 줄어도 20px 이상)

function el(name, attrs = {}, text) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text != null) e.textContent = String(text);
  return e;
}
const pts = (list) => list.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
const poly = (list, cls = "ss-fig__shape") => el("polygon", { points: pts(list), class: cls });
const line = (a, b, cls = "ss-fig__line") => el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: cls });
const label = (x, y, s, ask = false) => el("text", { x: x.toFixed(1), y: y.toFixed(1), class: ask ? "ss-fig__text ss-fig__text--ask" : "ss-fig__text" }, s);
/** 직각 표시: 꼭짓점 (x,y)에서 dx, dy 방향 */
const right = (x, y, dx, dy, s = 14) => el("polyline", { points: `${x + dx * s},${y} ${x + dx * s},${y + dy * s} ${x},${y + dy * s}`, class: "ss-fig__mark" });
const rad = (d) => (d * Math.PI) / 180;
/** 꼭짓점 P 에서 각 a0→a1(라디안, 수학 방향: 위가 +)으로 호 */
function arc(P, a0, a1, r = 32) {
  const p1 = [P[0] + r * Math.cos(a0), P[1] - r * Math.sin(a0)], p2 = [P[0] + r * Math.cos(a1), P[1] - r * Math.sin(a1)];
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  return el("path", { d: `M${pts([p1])} A${r},${r} 0 ${large} 0 ${pts([p2])}`, class: "ss-fig__arc" });
}
/** 꼭짓점 P 의 각 안쪽(두 변 방향의 가운데)으로 d 만큼 떨어진 곳 */
function inside(P, a0, a1, d = 58) { const m = (a0 + a1) / 2; return [P[0] + d * Math.cos(m), P[1] - d * Math.sin(m)]; }
const angOf = (P, Q) => Math.atan2(-(Q[1] - P[1]), Q[0] - P[0]);   // 화면 좌표 → 수학 각

const DRAW = {
  rect(g, add) {
    const k = Math.min(300 / g.w, 190 / g.h), w = g.w * k, h = g.h * k, x = (W - w) / 2, y = (H - h) / 2 - 8;
    add(el("rect", { x, y, width: w, height: h, class: "ss-fig__shape" }), right(x, y + h, 1, -1), right(x + w, y, -1, 1),
      label(W / 2, y + h + 30, `${g.w} cm`), label(x + w + 46, y + h / 2, `${g.h} cm`));
    return `가로 ${g.w}cm, 세로 ${g.h}cm인 ${g.w === g.h ? "정사각형" : "직사각형"}`;
  },
  reg(g, add) {
    const R = 115, cx = W / 2, cy = H / 2 + (g.n === 3 ? 18 : 0), start = Math.PI / 2 + (g.n % 2 ? 0 : Math.PI / g.n);
    const P = Array.from({ length: g.n }, (_, i) => [cx + R * Math.cos(start + (2 * Math.PI * i) / g.n), cy - R * Math.sin(start + (2 * Math.PI * i) / g.n)]);
    const lo = P.reduce((a, b) => (b[1] > a[1] ? b : a)), i = P.indexOf(lo), j = P.findIndex((p, k) => k !== i && Math.abs(p[1] - lo[1]) < 1) >= 0
      ? P.findIndex((p, k) => k !== i && Math.abs(p[1] - lo[1]) < 1) : (i + 1) % g.n;
    add(poly(P), label((P[i][0] + P[j][0]) / 2, Math.max(P[i][1], P[j][1]) + 26, `${g.s} cm`));
    return `한 변이 ${g.s}cm인 정${g.n}각형`;
  },
  para(g, add) {
    const k = Math.min(300 / (g.b + g.s), 190 / g.h), b = g.b * k, h = g.h * k, s = g.s * k, x = (W - b - s) / 2, y = (H - h) / 2 - 8;
    add(poly([[x + s, y], [x + s + b, y], [x + b, y + h], [x, y + h]]), line([x + s, y], [x + s, y + h], "ss-fig__dash"), right(x + s, y + h, 1, -1),
      label(x + b / 2, y + h + 28, `${g.b} cm`), label(x + s + 48, y + h / 2, `${g.h} cm`));
    return `밑변 ${g.b}cm, 높이 ${g.h}cm인 평행사변형`;
  },
  tri(g, add) {
    const k = Math.min(300 / g.b, 190 / g.h), b = g.b * k, h = g.h * k, p = g.p * k, x = (W - b) / 2, y = (H - h) / 2 - 8;
    add(poly([[x, y + h], [x + b, y + h], [x + p, y]]), line([x + p, y], [x + p, y + h], "ss-fig__dash"), right(x + p, y + h, 1, -1),
      label(x + b / 2, y + h + 28, `${g.b} cm`), label(x + p + 48, y + h / 2, `${g.h} cm`));
    return `밑변 ${g.b}cm, 높이 ${g.h}cm인 삼각형`;
  },
  trap(g, add) {
    const k = Math.min(300 / g.b, 180 / g.h), a = g.a * k, b = g.b * k, h = g.h * k, x = (W - b) / 2, y = (H - h) / 2 + 4, o = (b - a) / 2;
    add(poly([[x + o, y], [x + o + a, y], [x + b, y + h], [x, y + h]]), line([x + o, y], [x + o, y + h], "ss-fig__dash"), right(x + o, y + h, 1, -1),
      label(x + o + a / 2, y - 24, `${g.a} cm`), label(x + b / 2, y + h + 28, `${g.b} cm`), label(x + o + 48, y + h / 2, `${g.h} cm`));
    return `윗변 ${g.a}cm, 아랫변 ${g.b}cm, 높이 ${g.h}cm인 사다리꼴`;
  },
  rhom(g, add) {
    // 대각선 길이는 끝 바깥에: 가로 대각선은 왼쪽 끝 옆, 세로 대각선은 위 끝 위
    const k = Math.min(280 / g.p, 230 / g.q), p = g.p * k, q = g.q * k, cx = W / 2 + 20, cy = H / 2 + 16;
    add(poly([[cx - p / 2, cy], [cx, cy - q / 2], [cx + p / 2, cy], [cx, cy + q / 2]]), line([cx - p / 2, cy], [cx + p / 2, cy], "ss-fig__dash"),
      line([cx, cy - q / 2], [cx, cy + q / 2], "ss-fig__dash"), right(cx, cy, 1, -1, 12), label(cx - p / 2 - 48, cy, `${g.p} cm`), label(cx, cy - q / 2 - 22, `${g.q} cm`));
    return `두 대각선이 ${g.p}cm, ${g.q}cm인 마름모`;
  },
  angt(g, add) {
    const A = [60, 250], B = [380, 250], ra = rad(g.a), rb = rad(g.b), t = (B[0] - A[0]) / (1 / Math.tan(ra) + 1 / Math.tan(rb)), C = [A[0] + t / Math.tan(ra), 250 - t];
    const k = Math.min(1, 220 / t), C2 = [A[0] + (C[0] - A[0]) * k, 250 - t * k], B2 = [A[0] + (B[0] - A[0]) * k, 250];
    const off = (W - (B2[0] - A[0])) / 2 - A[0], sh = (p) => [p[0] + off, p[1]], a = sh(A), b = sh(B2), c = sh(C2);
    add(poly([a, b, c]), arc(a, 0, ra), arc(b, Math.PI - rb, Math.PI), arc(c, Math.PI + ra, 2 * Math.PI - rb, 28));
    const la = inside(a, 0, ra), lb = inside(b, Math.PI - rb, Math.PI), lc = inside(c, Math.PI + ra, 2 * Math.PI - rb, 52);
    add(label(la[0], la[1], `${g.a}°`), label(lb[0], lb[1], `${g.b}°`), label(lc[0], lc[1], "□", true));
    return `두 각이 ${g.a}도, ${g.b}도인 삼각형, 나머지 한 각은 □`;
  },
  angq(g, add) {
    const P0 = [0, 0], P1 = [1, 0], Dp = [0.75 * Math.cos(rad(g.A)), 0.75 * Math.sin(rad(g.A))];
    const u1 = [Math.cos(rad(180 - g.B)), Math.sin(rad(180 - g.B))], u2 = [Math.cos(rad(g.A + g.D - 180)), Math.sin(rad(g.A + g.D - 180))];
    const det = u1[0] * -u2[1] - u1[1] * -u2[0], dx = Dp[0] - P1[0], dy = Dp[1] - P1[1], t = (dx * -u2[1] - dy * -u2[0]) / det;
    const Cp = [P1[0] + t * u1[0], P1[1] + t * u1[1]], all = [P0, P1, Cp, Dp];
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), sw = Math.max(...xs) - Math.min(...xs), shh = Math.max(...ys) - Math.min(...ys);
    const k = Math.min(300 / sw, 200 / shh), ox = (W - sw * k) / 2 - Math.min(...xs) * k, oy = (H + shh * k) / 2 + Math.min(...ys) * k;
    const S = (p) => [ox + p[0] * k, oy - p[1] * k], [A, B, C, D] = all.map(S);
    add(poly([A, B, C, D]));
    const corner = (P, Q1, Q2, text, ask) => {
      let a0 = angOf(P, Q1), a1 = angOf(P, Q2); if (a1 < a0) a1 += 2 * Math.PI; if (a1 - a0 > Math.PI) [a0, a1] = [a1, a0 + 2 * Math.PI];
      const L = inside(P, a0, a1, 54); add(arc(P, a0, a1, 28), label(L[0], L[1], text, ask));
    };
    corner(A, B, D, `${g.A}°`); corner(B, C, A, `${g.B}°`); corner(D, A, C, `${g.D}°`); corner(C, D, B, "□", true);
    return `세 각이 ${g.A}도, ${g.B}도, ${g.D}도인 사각형, 나머지 한 각은 □`;
  },
  angl(g, add) {
    const O = [W / 2, 220], x = rad(g.x), R = 150, Q = [O[0] + R * Math.cos(x), O[1] - R * Math.sin(x)];
    add(line([40, 220], [W - 40, 220]), line(O, Q), el("circle", { cx: O[0], cy: O[1], r: 4, class: "ss-fig__dot" }),
      arc(O, 0, x, 34), arc(O, x, Math.PI, 46));
    const l1 = inside(O, 0, x, 66), l2 = inside(O, x, Math.PI, 76);
    add(label(l1[0], l1[1], `${g.x}°`), label(l2[0], l2[1], "□", true));
    return `직선 위에 ${g.x}도인 각과 □`;
  },
  circ(g, add) {
    const r = 100, cx = W / 2, cy = H / 2 - 4;
    add(el("circle", { cx, cy, r, class: "ss-fig__shape" }), el("circle", { cx, cy, r: 4, class: "ss-fig__dot" }));
    if (g.show === "d") add(line([cx - r, cy], [cx + r, cy], "ss-fig__dash"), label(cx, cy - 22, `${2 * g.r} cm`));
    else add(line([cx, cy], [cx + r, cy], "ss-fig__dash"), label(cx + r / 2, cy - 22, `${g.r} cm`));
    return g.show === "d" ? `지름이 ${2 * g.r}cm인 원` : `반지름이 ${g.r}cm인 원`;
  },
  box(g, add) {
    const k = Math.min(230 / (g.a + g.c * 0.6), 170 / (g.b + g.c * 0.5)), a = g.a * k, b = g.b * k, dx = g.c * k * 0.6, dy = g.c * k * 0.5;
    const x = (W - a - dx) / 2, y = (H - b - dy) / 2 + dy;
    add(poly([[x, y], [x + a, y], [x + a + dx, y - dy], [x + dx, y - dy]], "ss-fig__shape ss-fig__shape--top"),
      poly([[x + a, y], [x + a + dx, y - dy], [x + a + dx, y + b - dy], [x + a, y + b]], "ss-fig__shape ss-fig__shape--side"),
      el("rect", { x, y, width: a, height: b, class: "ss-fig__shape" }),
      label(x + a / 2, y + b + 28, `${g.a} cm`), label(x - 44, y + b / 2, `${g.b} cm`), label(x + a + dx / 2 + 40, y + b - dy / 2 + 18, `${g.c} cm`));
    return `가로 ${g.a}cm, 세로 ${g.b}cm, 높이 ${g.c}cm인 직육면체`;
  },
  cubes(g, add) {
    const n = g.m.length, top = Math.max(...g.m), s = Math.min(52, 300 / (n * 0.87 + 1.2), 220 / (top + n * 0.5 + 0.6)), w = s * 0.87, h = s * 0.5;
    const width = (n + 1) * w, ox = (W - width) / 2 + w, oy = (H + top * s + n * h) / 2 - h;
    const iso = (i, k) => [ox + i * w, oy - i * h - k * s];
    for (let i = n - 1; i >= 0; i--) for (let k = 0; k < g.m[i]; k++) {   // 먼 칸부터, 아래부터
      const [x, y] = iso(i, k);
      add(poly([[x, y], [x + w, y - h], [x, y - 2 * h], [x - w, y - h]], "ss-fig__shape ss-fig__shape--top"),
        poly([[x - w, y - h], [x, y], [x, y + s], [x - w, y - h + s]], "ss-fig__shape"),
        poly([[x, y], [x + w, y - h], [x + w, y - h + s], [x, y + s]], "ss-fig__shape ss-fig__shape--side"));
    }
    return `쌓기나무를 한 줄로 쌓은 모양(${g.m.join(", ")}층)`;
  },
};

/** q.g → <svg class="ss-fig">. 모르는 모양이면 null */
export function drawFigure(g) {
  const fn = g && DRAW[g.t];
  if (!fn) return null;
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "ss-fig", role: "img" });
  const desc = fn(g, (...nodes) => nodes.forEach((n) => svg.appendChild(n)));
  svg.setAttribute("aria-label", desc);
  return svg;
}
