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
  top(g, add) {   // 위에서 본 모양 + 각 자리의 수
    const rows = g.m.length, cols = g.m[0].length, c = Math.min(80, 300 / cols, 240 / rows), x0 = (W - cols * c) / 2, y0 = (H - rows * c) / 2;
    g.m.forEach((row, i) => row.forEach((v, j) => { if (v > 0) add(el("rect", { x: x0 + j * c, y: y0 + i * c, width: c, height: c, class: "ss-fig__shape" }), label(x0 + j * c + c / 2, y0 + i * c + c / 2 + 2, String(v))); }));
    return `위에서 본 모양, 각 자리의 수 ${g.m.map((r) => r.join(" ")).join(" / ")}`;
  },
  cong(g, add) {   // 합동인 두 삼각형: 왼쪽 ㄱㄴㄷ 에 길이(각), 오른쪽 ㄹㅁㅂ 은 돌리거나 뒤집은 모양
    const [ab, bc, ca] = g.s, angB = Math.acos((ab * ab + bc * bc - ca * ca) / (2 * ab * bc));
    // 꼭짓점 ㄴ(0,0), ㄷ(ㄴㄷ,0), ㄱ 은 ㄴ 에서 각 ㄴ 만큼 위로 ㄱㄴ 길이 → 순서 [ㄱ, ㄴ, ㄷ]
    const base = [[ab * Math.cos(angB), -ab * Math.sin(angB)], [0, 0], [bc, 0]];
    const xs = base.map((p) => p[0]), ys = base.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    const k = Math.min(170 / w, 190 / h), x0 = Math.min(...xs), y0 = Math.min(...ys);
    const T1 = base.map(([x, y]) => [40 + (x - x0) * k, (H - h * k) / 2 + (y - y0) * k]);
    // 오른쪽 삼각형: 왼쪽 삼각형의 무게중심을 기준으로 뒤집거나(flip, 좌우) 180° 돌려 오른쪽 절반 가운데로
    const c1 = [T1.reduce((s2, p) => s2 + p[0], 0) / 3, T1.reduce((s2, p) => s2 + p[1], 0) / 3], c2 = [W * 0.74, H / 2];
    const T2 = T1.map(([x, y]) => (g.flip ? [c2[0] - (x - c1[0]), c2[1] + (y - c1[1])] : [c2[0] - (x - c1[0]), c2[1] - (y - c1[1])]));
    add(poly(T1), poly(T2));
    const L1 = ["ㄱ", "ㄴ", "ㄷ"], L2 = ["ㄹ", "ㅁ", "ㅂ"], cen = (T) => [T.reduce((a, p) => a + p[0], 0) / 3, T.reduce((a, p) => a + p[1], 0) / 3];
    const out = (T, i, d = 22) => { const c = cen(T), dx = T[i][0] - c[0], dy = T[i][1] - c[1], n = Math.hypot(dx, dy) || 1; return [T[i][0] + (dx / n) * d, T[i][1] + (dy / n) * d]; };
    T1.forEach((_, i) => { const q = out(T1, i); add(el("text", { x: q[0].toFixed(1), y: q[1].toFixed(1), class: "ss-fig__text ss-fig__text--sm" }, L1[i])); });
    T2.forEach((_, i) => { const q = out(T2, i); add(el("text", { x: q[0].toFixed(1), y: q[1].toFixed(1), class: "ss-fig__text ss-fig__text--sm" }, L2[i])); });
    if (g.show === "side") [[0, 1, ab], [1, 2, bc], [2, 0, ca]].forEach(([i, j, v]) => { const m = [(T1[i][0] + T1[j][0]) / 2, (T1[i][1] + T1[j][1]) / 2], c = cen(T1), dx = m[0] - c[0], dy = m[1] - c[1], n = Math.hypot(dx, dy) || 1; add(label(m[0] + (dx / n) * 26, m[1] + (dy / n) * 26, `${v}`)); });
    else g.ang.forEach((v, i) => { const c = cen(T1), q = [T1[i][0] + (c[0] - T1[i][0]) * 0.42, T1[i][1] + (c[1] - T1[i][1]) * 0.42]; add(el("text", { x: q[0].toFixed(1), y: q[1].toFixed(1), class: "ss-fig__text ss-fig__text--sm" }, `${v}°`)); });
    return g.show === "side" ? `합동인 삼각형 ㄱㄴㄷ(변 ㄱㄴ ${ab}cm, ㄴㄷ ${bc}cm, ㄷㄱ ${ca}cm)과 삼각형 ㄹㅁㅂ` : `합동인 삼각형 ㄱㄴㄷ(각 ${g.ang.join("°, ")}°)과 삼각형 ㄹㅁㅂ`;
  },
  sym(g, add) {   // 집 모양 선대칭 오각형: 지붕 5k(가로 4k, 높이 3k), 벽 wall, 대칭축 점선
    const unit = Math.min(240 / (8 * g.k), 230 / (3 * g.k + g.wall)), cx = W / 2, top = (H - (3 * g.k + g.wall) * unit) / 2;
    const ap = [cx, top], sl = [cx - 4 * g.k * unit, top + 3 * g.k * unit], bl = [sl[0], sl[1] + g.wall * unit], sr = [cx + 4 * g.k * unit, sl[1]], br = [sr[0], bl[1]];
    add(poly([ap, sr, br, bl, sl]), line([cx, top - 18], [cx, bl[1] + 18], "ss-fig__dash"));
    const mid = (p, q, dx, dy) => [(p[0] + q[0]) / 2 + dx, (p[1] + q[1]) / 2 + dy];
    const lr = mid(ap, sl, -30, -16), lw = mid(sl, bl, -40, 0), rr = mid(ap, sr, 30, -16), rw = mid(sr, br, 40, 0);
    add(label(lr[0], lr[1], `${5 * g.k}`), label(lw[0], lw[1], `${g.wall}`));
    add(label(rr[0], rr[1], g.ask === "roof" ? "□" : `${5 * g.k}`, g.ask === "roof"), label(rw[0], rw[1], g.ask === "wall" ? "□" : `${g.wall}`, g.ask === "wall"));
    return `대칭축이 세로인 집 모양 선대칭도형, 왼쪽 변 ${5 * g.k}cm와 ${g.wall}cm`;
  },
  view(g, add) {   // 왼쪽: 두 줄로 쌓은 쌓기나무(빗각 그림), 오른쪽: 보기 가~라(본 모양)
    const s2 = 40, d = 0.5, [front, back] = g.m, n = front.length, ox = 24, oy = 262;
    const cube = (i, j, k) => { const x = ox + i * s2 + j * s2 * d, y = oy - k * s2 - j * s2 * d;   // 앞면 왼쪽 아래 꼭짓점
      add(poly([[x, y - s2], [x + s2 * d, y - s2 - s2 * d], [x + s2 + s2 * d, y - s2 - s2 * d], [x + s2, y - s2]], "ss-fig__shape ss-fig__shape--top"),
        poly([[x + s2, y], [x + s2, y - s2], [x + s2 + s2 * d, y - s2 - s2 * d], [x + s2 + s2 * d, y - s2 * d]], "ss-fig__shape ss-fig__shape--side"),
        el("rect", { x, y: y - s2, width: s2, height: s2, class: "ss-fig__shape" })); };
    for (const [j, row] of [[1, back], [0, front]]) row.forEach((h, i) => { for (let k = 0; k < h; k++) cube(i, j, k); });
    add(el("text", { x: ox + (n * s2) / 2, y: oy + 26, class: "ss-fig__text ss-fig__text--sm" }, "앞"));
    // 보기: 2×2 칸으로 나눠 그리기
    const cell = 15, slots = [[270, 30], [390, 30], [270, 176], [390, 176]];   // 오른쪽 절반 2×2
    g.opts.forEach((v, idx) => {
      const [sx, sy] = slots[idx];
      add(el("text", { x: sx - 22, y: sy + 14, class: "ss-fig__text ss-fig__text--sm" }, ["가", "나", "다", "라"][idx]));
      if (g.dir === "위") v.forEach((row, rr) => row.forEach((on, cc) => { if (on) add(el("rect", { x: sx + cc * cell * 1.6, y: sy + (1 - rr) * cell * 1.6, width: cell * 1.6, height: cell * 1.6, class: "ss-fig__shape" })); }));
      else v.forEach((h, cc) => { for (let k = 0; k < h; k++) add(el("rect", { x: sx + cc * cell * 1.6, y: sy + (3 - 1 - k) * cell * 1.6 + 8, width: cell * 1.6, height: cell * 1.6, class: "ss-fig__shape" })); });
    });
    return `두 줄로 쌓은 쌓기나무(앞줄 ${front.join(",")}층, 뒷줄 ${back.join(",")}층)와 보기 ${g.opts.length}개`;
  },
  psym(g, add) {   // 점대칭 평행사변형: 대칭의 중심(점), 대각선 점선, 한쪽 변·각에 수, 맞은편에 □
    const k = Math.min(300 / (g.a + g.b * Math.cos((g.ang * Math.PI) / 180)), 200 / (g.b * Math.sin((g.ang * Math.PI) / 180)));
    const a = g.a * k, h = g.b * k * Math.sin((g.ang * Math.PI) / 180), sx = g.b * k * Math.cos((g.ang * Math.PI) / 180);
    const x0 = (W - a - sx) / 2, y0 = (H + h) / 2, A = [x0, y0], B = [x0 + a, y0], C = [x0 + a + sx, y0 - h], D = [x0 + sx, y0 - h], O = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
    add(poly([A, B, C, D]), line(A, C, "ss-fig__dash"), line(B, D, "ss-fig__dash"), el("circle", { cx: O[0], cy: O[1], r: 5, class: "ss-fig__dot" }), arc(A, 0, (g.ang * Math.PI) / 180, 30), arc(C, Math.PI, Math.PI + (g.ang * Math.PI) / 180, 30));
    const ask = (key, text) => (g.ask === key ? ["□", true] : [text, false]);
    const [ta, qa] = ask("a", `${g.a}`), [tb, qb] = ask("b", `${g.b}`), [tg, qg] = ask("ang", `${g.ang}°`);
    add(label((A[0] + B[0]) / 2, A[1] + 28, `${g.a}`), label((A[0] + D[0]) / 2 - 30, (A[1] + D[1]) / 2, `${g.b}`), label(A[0] + 58, A[1] - 18, `${g.ang}°`));
    add(label((C[0] + D[0]) / 2, C[1] - 24, ta, qa), label((B[0] + C[0]) / 2 + 30, (B[1] + C[1]) / 2, tb, qb), label(C[0] - 58, C[1] + 20, tg, qg));
    return `대칭의 중심이 표시된 평행사변형(변 ${g.a}cm, ${g.b}cm, 각 ${g.ang}도), 맞은편에 □`;
  },
  net(g, add) {   // 직육면체 전개도(십자형): 가운데 세로로 윗면·앞면·밑면·뒷면, 앞면 양옆에 옆면
    const tot = 2 * g.b + 2 * g.c, k = Math.min(250 / tot, 280 / (g.a + 2 * g.b)), A = g.a * k, Bv = g.b * k, Cv = g.c * k;
    const x0 = (W - (A + 2 * Bv)) / 2 + Bv, y0 = (H - tot * k) / 2;
    const ys = [y0, y0 + Bv, y0 + Bv + Cv, y0 + 2 * Bv + Cv];   // 윗면(b) 앞면(c) 밑면(b) 뒷면(c)
    add(el("rect", { x: x0, y: ys[0], width: A, height: Bv, class: "ss-fig__shape" }), el("rect", { x: x0, y: ys[1], width: A, height: Cv, class: "ss-fig__shape ss-fig__shape--top" }),
      el("rect", { x: x0, y: ys[2], width: A, height: Bv, class: "ss-fig__shape" }), el("rect", { x: x0, y: ys[3], width: A, height: Cv, class: "ss-fig__shape ss-fig__shape--top" }),
      el("rect", { x: x0 - Bv, y: ys[1], width: Bv, height: Cv, class: "ss-fig__shape ss-fig__shape--side" }), el("rect", { x: x0 + A, y: ys[1], width: Bv, height: Cv, class: "ss-fig__shape ss-fig__shape--side" }));
    // 세 길이는 늘 보이게(뒷면 아래 가로 a, 왼쪽 옆면 위 가로 b, 왼쪽 옆면 왼쪽 세로 c), □ 는 같은 길이인 다른 모서리에
    add(label(x0 + A / 2, ys[3] + Cv + 22, `${g.a}`), label(x0 - Bv / 2, ys[1] - 18, `${g.b}`), label(x0 - Bv - 26, ys[1] + Cv / 2, `${g.c}`));
    const ask = { a: [x0 + A / 2, ys[0] - 20], b: [x0 + A + Bv / 2, ys[1] - 18], c: [x0 + A + 24, ys[3] + Cv / 2] }[g.ask];   // 윗면 위 가로, 오른쪽 옆면 위 가로, 뒷면 오른쪽 세로
    add(label(ask[0], ask[1], "□", true));
    return `가로 ${g.a}, 세로 ${g.b}, 높이 ${g.c}인 직육면체의 전개도, 한 모서리가 □`;
  },
  pnet(g, add) {   // 각기둥 전개도: 옆면 n개를 가로로 잇고, 두 번째 옆면 위아래에 밑면(정다각형)
    const n = g.n, t = Math.PI / n, ap = 1 / (2 * Math.tan(t)), ph = ap + (n % 2 ? 1 / (2 * Math.sin(t)) : ap);   // 밑면 높이(한 변 1 기준)
    const extra = g.ask === "strip" ? 56 : 0, k = Math.min(400 / (n * g.s), (H - 104 - extra) / (g.h + 2 * ph * g.s)), S = g.s * k, Hh = g.h * k, Wd = n * S;
    const x0 = (W - Wd) / 2, y0 = (H - Hh - extra) / 2;   // 위아래 밑면까지 가운데
    for (let i = 0; i < n; i++) add(el("rect", { x: (x0 + i * S).toFixed(1), y: y0.toFixed(1), width: S.toFixed(1), height: Hh.toFixed(1), class: "ss-fig__shape ss-fig__shape--side" }));
    const base = (y, dir) => { const v = [[x0 + S, y]]; for (let i = 0; i < n - 1; i++) { const a = (dir * i * 2 * Math.PI) / n, p = v[v.length - 1]; v.push([p[0] + S * Math.cos(a), p[1] + S * Math.sin(a)]); } return v; };
    const top = base(y0, -1), bot = base(y0 + Hh, 1);
    add(poly(top, "ss-fig__shape ss-fig__shape--top"), poly(bot, "ss-fig__shape ss-fig__shape--top"));
    add(label(x0 + Wd - S / 2, y0 - 20, `${g.s}`), label(x0 - 26, y0 + Hh / 2, `${g.h}`));   // 변 길이는 밑면과 먼 마지막 옆면 위에
    if (g.ask === "strip") {   // 아래 밑면보다 아래에 전체 가로 치수선
      const y = y0 + Hh + ph * S + 18;
      add(line([x0, y], [x0 + Wd, y], "ss-fig__dash"), line([x0, y - 10], [x0, y + 10], "ss-fig__mark"), line([x0 + Wd, y - 10], [x0 + Wd, y + 10], "ss-fig__mark"), label(x0 + Wd / 2, y + 26, "□", true));
    }
    if (g.ask === "h") add(label(x0 + Wd + 26, y0 + Hh / 2, "□", true));
    if (g.ask === "s") {   // 위 밑면의 맨 위(먼) 변
      const e = n === 3 ? 2 : Math.floor(n / 2), P = top[e], Q = top[(e + 1) % n], c = top.reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n], [0, 0]);
      const m = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], d = Math.hypot(m[0] - c[0], m[1] - c[1]) || 1;
      add(label(m[0] + ((m[0] - c[0]) / d) * 24, m[1] + ((m[1] - c[1]) / d) * 24, "□", true));
    }
    return `밑면의 한 변이 ${g.s}cm, 높이가 ${g.h}cm인 ${n}각기둥의 전개도, ${{ strip: "옆면을 이은 전체 가로", h: "옆면의 오른쪽 세로", s: "밑면의 한 변" }[g.ask]}가 □`;
  },
  cnet(g, add) {   // 원기둥 전개도: 옆면(직사각형) 위아래 왼쪽에 밑면(원)
    const k = Math.min(380 / (2 * Math.PI * g.r), (H - 50) / (g.h + 4 * g.r)), R = g.r * k, Wd = 2 * Math.PI * R, Hh = g.h * k;
    const x0 = (W - Wd) / 2 + 10, y0 = (H - Hh) / 2, cx = x0 + R, cy = y0 + Hh + R;
    add(el("rect", { x: x0.toFixed(1), y: y0.toFixed(1), width: Wd.toFixed(1), height: Hh.toFixed(1), class: "ss-fig__shape ss-fig__shape--side" }),
      el("circle", { cx: cx.toFixed(1), cy: (y0 - R).toFixed(1), r: R.toFixed(1), class: "ss-fig__shape ss-fig__shape--top" }),
      el("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: R.toFixed(1), class: "ss-fig__shape ss-fig__shape--top" }),
      line([cx, cy], [cx + R, cy], "ss-fig__dash"), el("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: 4, class: "ss-fig__dot" }));
    const w = (2 * g.r * 314) / 100, wTxt = String(Math.round(w * 100) / 100);
    // 높이는 왼쪽, 반지름은 아래 원 오른쪽, 옆면의 가로는 직사각형 위 오른쪽(위 원과 겹치지 않게)
    add(label(x0 - 26, y0 + Hh / 2, `${g.h}`), label(cx + R + 26, cy, g.ask === "r" ? "□" : `${g.r}`, g.ask === "r"));
    add(el("text", { x: (x0 + 2 * R + (Wd - 2 * R) / 2).toFixed(1), y: (y0 - 22).toFixed(1), class: `ss-fig__text${g.ask === "w" ? " ss-fig__text--ask" : ""}` }, g.ask === "w" ? "□" : wTxt));
    return `밑면의 반지름이 ${g.ask === "r" ? "□" : g.r}cm, 높이가 ${g.h}cm인 원기둥의 전개도, 옆면의 가로 ${g.ask === "w" ? "□" : wTxt}cm`;
  },
  pic(g, add) {   // 그림그래프: 큰 그림 10, 작은 그림 1
    const L = 140, T = 44, B = 272, rh = (B - T) / g.cats.length;
    add(el("text", { x: W / 2, y: 20, class: "ss-fig__text ss-fig__text--sm" }, g.title));
    add(line([8, T], [W - 8, T], "ss-fig__line"), line([8, B], [W - 8, B], "ss-fig__line"), line([L - 8, T], [L - 8, B], "ss-fig__grid"));
    g.cats.forEach((c, i) => {
      const y = T + rh * i + rh / 2; let x = L + 8;
      if (i) add(line([8, T + rh * i], [W - 8, T + rh * i], "ss-fig__grid"));
      add(el("text", { x: (L - 8) / 2 + 4, y: y.toFixed(1), class: "ss-fig__text ss-fig__text--sm" }, c));
      for (let j = 0; j < Math.floor(g.v[i] / 10); j++, x += 34) add(el("circle", { cx: (x + 15).toFixed(1), cy: y.toFixed(1), r: 15, class: "ss-fig__shape ss-fig__shape--side" }));
      for (let j = 0; j < g.v[i] % 10; j++, x += 20) add(el("circle", { cx: (x + 8).toFixed(1), cy: y.toFixed(1), r: 8, class: "ss-fig__shape ss-fig__shape--side" }));
    });
    add(el("circle", { cx: 200, cy: 298, r: 15, class: "ss-fig__shape ss-fig__shape--side" }), el("text", { x: 222, y: 298, class: "ss-fig__text ss-fig__text--sm ss-fig__text--start" }, `10${g.u}`),
      el("circle", { cx: 330, cy: 298, r: 8, class: "ss-fig__shape ss-fig__shape--side" }), el("text", { x: 344, y: 298, class: "ss-fig__text ss-fig__text--sm ss-fig__text--start" }, `1${g.u}`));
    return `${g.title} 그림그래프(큰 그림 10${g.u}, 작은 그림 1${g.u}): ${g.cats.map((c, i) => `${c} ${g.v[i]}${g.u}`).join(", ")}`;
  },
  band(g, add) {   // 띠그래프: 가로 띠를 백분율만큼 나누고 칸마다 항목과 %
    const L = 20, R = W - 20, T = 110, Hh = 110; let x = L;
    g.pct.forEach((p, i) => { const w = ((R - L) * p) / 100;
      add(el("rect", { x: x.toFixed(1), y: T, width: w.toFixed(1), height: Hh, class: `ss-fig__shape${i % 2 ? " ss-fig__shape--top" : ""}` }),
        el("text", { x: (x + w / 2).toFixed(1), y: T + Hh / 2 - 18, class: "ss-fig__text ss-fig__text--sm" }, g.cats[i]),
        label(x + w / 2, T + Hh / 2 + 20, i === g.miss ? "□" : `${p}`, i === g.miss)); x += w; });
    add(el("text", { x: R, y: T - 18, class: "ss-fig__text ss-fig__text--sm ss-fig__text--end" }, "(%)"));
    return `띠그래프: ${g.cats.map((c, i) => `${c} ${i === g.miss ? "□" : g.pct[i]}%`).join(", ")}`;
  },
  pie(g, add) {   // 원그래프: 위쪽부터 시계 방향
    const cx = W / 2, cy = H / 2, r = 140; let a0 = -Math.PI / 2;
    g.pct.forEach((p, i) => { const a1 = a0 + (2 * Math.PI * p) / 100, large = p > 50 ? 1 : 0;
      const P0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], P1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)], m = (a0 + a1) / 2;
      add(el("path", { d: `M${cx},${cy} L${pts([P0])} A${r},${r} 0 ${large} 1 ${pts([P1])} Z`, class: `ss-fig__shape${i % 2 ? " ss-fig__shape--top" : ""}` }),
        el("text", { x: (cx + r * 0.62 * Math.cos(m)).toFixed(1), y: (cy + r * 0.62 * Math.sin(m) - 14).toFixed(1), class: "ss-fig__text ss-fig__text--sm" }, g.cats[i]),
        label(cx + r * 0.62 * Math.cos(m), cy + r * 0.62 * Math.sin(m) + 16, i === g.miss ? "□" : `${p}`, i === g.miss));
      a0 = a1; });
    add(el("text", { x: W - 12, y: 20, class: "ss-fig__text ss-fig__text--sm ss-fig__text--end" }, "(%)"));
    return `원그래프: ${g.cats.map((c, i) => `${c} ${i === g.miss ? "□" : g.pct[i]}%`).join(", ")}`;
  },
  bar(g, add) { return chart(g, add, "bar"); },
  lineg(g, add) { return chart(g, add, "line"); },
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

/** 막대그래프·꺾은선그래프: 세로 눈금(한 칸 g.step), 가로 항목, 단위는 왼쪽 위 */
function chart(g, add, kind) {
  const n = g.v.length, top = Math.ceil(Math.max(...g.v) / g.step) * g.step + g.step, ticks = top / g.step;
  const L = 70, R = W - 16, T = 52, B = H - 46, cw = (R - L) / n, yOf = (v) => B - ((B - T) * v) / top;
  const every = ticks > 8 ? 2 : 1;   // 눈금 글자가 겹치지 않게
  for (let i = 0; i <= ticks; i++) {
    const y = yOf(i * g.step);
    add(line([L, y], [R, y], i ? "ss-fig__grid" : "ss-fig__line"));
    if (i % every === 0) add(el("text", { x: L - 10, y: y.toFixed(1), class: "ss-fig__text ss-fig__text--sm ss-fig__text--end" }, String(i * g.step)));
  }
  add(line([L, T - 6], [L, B]), el("text", { x: 8, y: 18, class: "ss-fig__text ss-fig__text--sm ss-fig__text--start" }, `(${g.u})`));
  const xs = g.cats || g.xs;
  xs.forEach((c, i) => add(el("text", { x: (L + cw * i + cw / 2).toFixed(1), y: B + 24, class: "ss-fig__text ss-fig__text--sm" }, c)));
  if (kind === "bar") g.v.forEach((v, i) => add(el("rect", { x: (L + cw * i + cw * 0.22).toFixed(1), y: yOf(v).toFixed(1), width: (cw * 0.56).toFixed(1), height: (B - yOf(v)).toFixed(1), class: "ss-fig__shape ss-fig__shape--side" })));
  else {
    const pts = g.v.map((v, i) => [L + cw * i + cw / 2, yOf(v)]);
    add(el("polyline", { points: pts.map((p) => p.map((x) => x.toFixed(1)).join(",")).join(" "), class: "ss-fig__line" }));
    pts.forEach((p) => add(el("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 6, class: "ss-fig__dot" })));
  }
  return `${g.title} ${kind === "bar" ? "막대" : "꺾은선"}그래프: ${xs.map((c, i) => `${c} ${g.v[i]}${g.u}`).join(", ")}`;
}

/** q.g → <svg class="ss-fig">. 모르는 모양이면 null */
export function drawFigure(g) {
  const fn = g && DRAW[g.t];
  if (!fn) return null;
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "ss-fig", role: "img" });
  const desc = fn(g, (...nodes) => nodes.forEach((n) => svg.appendChild(n)));
  svg.setAttribute("aria-label", desc);
  return svg;
}
