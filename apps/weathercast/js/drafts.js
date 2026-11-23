// 시안: 실제 방송처럼 보이는 뉴스룸(장면 1)과 날씨 예보 화면(장면 2) 3가지.
// 교사가 고르면 고른 시안을 art.js 의 스튜디오·날씨 정보 화면으로 옮기고, 나머지는 지운다(시안 확인용).
// 여기 색 값은 영상 속 꾸미기(배경 그림)다 — CLAUDE.md 의 꾸미기 전용 파일 예외.
import { W, H, rr, font, fitText, lin, drawIcon, DUST_COLOR } from "./art.js";
import { weatherLabel } from "./data.js";

const TAU = Math.PI * 2;
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const fill = (ctx, c) => { ctx.fillStyle = c; ctx.fill(); };

/* ───────── 세계 지도(점) ───────── */
const LAND = [
  [[-168, 66], [-160, 71], [-140, 70], [-120, 74], [-95, 72], [-80, 73], [-62, 60], [-55, 52], [-66, 45], [-75, 38], [-81, 30], [-80, 25], [-90, 29], [-97, 26], [-97, 20], [-88, 15], [-83, 9], [-78, 8], [-92, 15], [-105, 20], [-112, 28], [-117, 32], [-124, 40], [-125, 48], [-135, 58], [-150, 60], [-165, 60]],
  [[-55, 60], [-45, 60], [-20, 70], [-20, 80], [-60, 82], [-70, 77], [-55, 70]],
  [[-78, 8], [-60, 10], [-50, 0], [-35, -6], [-40, -22], [-48, -28], [-58, -38], [-65, -42], [-68, -55], [-75, -50], [-72, -30], [-70, -18], [-80, -5], [-80, 2]],
  [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [10, 58], [5, 62], [15, 69], [28, 71], [40, 68], [45, 60], [40, 45], [30, 41], [27, 36], [20, 40], [15, 38], [12, 44], [5, 43], [0, 38]],
  [[-6, 50], [2, 51], [0, 55], [-3, 59], [-6, 56]],
  [[-17, 21], [-16, 14], [-12, 7], [-5, 5], [5, 4], [9, 4], [10, -2], [13, -12], [12, -18], [18, -34], [25, -34], [32, -28], [35, -20], [40, -15], [40, -5], [43, 0], [51, 11], [43, 12], [35, 28], [32, 31], [20, 32], [10, 37], [0, 36], [-9, 32], [-13, 27]],
  [[44, -13], [50, -15], [47, -25], [44, -22]],
  [[40, 45], [36, 36], [34, 28], [43, 13], [52, 16], [57, 23], [62, 25], [67, 25], [72, 20], [77, 8], [80, 15], [88, 22], [92, 21], [98, 16], [100, 13], [103, 1], [105, 10], [109, 12], [108, 21], [117, 23], [122, 30], [121, 40], [127, 36], [129, 35], [129, 42], [140, 46], [142, 53], [137, 55], [156, 58], [163, 60], [178, 65], [180, 70], [140, 73], [110, 77], [80, 73], [68, 69], [55, 68], [45, 60]],
  [[130, 31], [136, 34], [140, 36], [142, 40], [141, 45], [139, 42], [135, 35]],
  [[95, 5], [105, -6], [115, -8], [125, -9], [140, -3], [150, -6], [140, -9], [120, -10], [105, -7], [97, 2]],
  [[114, -22], [122, -17], [130, -12], [137, -12], [142, -11], [146, -19], [153, -27], [150, -37], [141, -38], [135, -34], [129, -32], [115, -34]],
  [[172, -34], [178, -38], [174, -41], [168, -46], [166, -45]],
];
const inPoly = (x, y, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
let DOTS = null;
function landDots(step = 3) {
  if (DOTS) return DOTS;
  DOTS = [];
  for (let lat = 80; lat >= -58; lat -= step) for (let lon = -180; lon < 180; lon += step) if (LAND.some((p) => inPoly(lon, lat, p))) DOTS.push([lon, lat]);
  return DOTS;
}
/** 점으로 찍은 세계 지도. (x,y,w,h) 안에 경도 -180~180, 위도 80~-58 */
function worldMap(ctx, x, y, w, h, color, r) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [lon, lat] of landDots()) {
    const px = x + ((lon + 180) / 360) * w, py = y + ((80 - lat) / 138) * h;
    ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, TAU);
  }
  ctx.fill();
}

/* ───────── 공통: 오른쪽 위 방송 로고, 왼쪽 위 LIVE ───────── */
export function logo(ctx, name, dark = false) {
  const text = name || "우리 반 뉴스";
  ctx.save();
  ctx.font = font(900, 40);
  const tw = Math.min(380, ctx.measureText(text).width);
  const x1 = W - 40, x0 = x1 - tw - 58, y = 58;
  // 마크: 겹친 원 두 개
  ctx.beginPath(); ctx.arc(x0 + 18, y, 18, 0, TAU); fill(ctx, "#ff8a00");
  ctx.beginPath(); ctx.arc(x0 + 34, y, 18, 0, TAU); ctx.globalAlpha = 0.9; fill(ctx, "#0a84ff"); ctx.globalAlpha = 1;
  ctx.shadowColor = dark ? "rgba(255,255,255,.4)" : "rgba(0,0,0,.55)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2;
  ctx.fillStyle = dark ? "#10243f" : "#ffffff"; ctx.textBaseline = "middle";
  fitText(ctx, text, x1, y + 2, 380, 40, 900, "right");
  ctx.restore();
}
function liveTag(ctx, dateText) {
  ctx.save();
  rr(ctx, 36, 34, 92, 40, 8); fill(ctx, "#e0193b");
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.font = font(900, 22); ctx.textAlign = "left";
  ctx.beginPath(); ctx.arc(56, 54, 6, 0, TAU); ctx.fill(); ctx.fillText("LIVE", 68, 55);
  if (dateText) { ctx.font = font(700, 22); ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 8; ctx.fillText(dateText, 140, 55); }
  ctx.restore();
}

/* ───────── 넓은 앵커 데스크(앞에 그림: 사람의 허리 아래를 가림) ───────── */
function desk(ctx, kind) {
  const x0 = 70, x1 = W - 70, top = 560;
  const pal = {
    blue:  { top: ["#f4f8ff", "#b9cbe6"], front: ["#e9f0fb", "#9fb6d8", "#e9f0fb"], line: "#3aa0ff", word: "#4db1ff" },
    night: { top: ["#3b4f78", "#15203a"], front: ["#1c2b4c", "#0b1226", "#1c2b4c"], line: "#5ad1ff", word: "#7fdcff" },
    white: { top: ["#e8d6bd", "#c7a983"], front: ["#ffffff", "#dfe5ec", "#ffffff"], line: "#0071e3", word: "#0071e3" },
  }[kind];
  ctx.save();
  // 윗판(타원처럼 둥글게)
  ctx.beginPath();
  ctx.moveTo(x0, top + 20); ctx.quadraticCurveTo(W / 2, top - 34, x1, top + 20);
  ctx.lineTo(x1 - 6, top + 40); ctx.quadraticCurveTo(W / 2, top - 8, x0 + 6, top + 40); ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, top - 30, 0, top + 40, pal.top); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 24; ctx.fill();
  ctx.shadowColor = "transparent";
  // 앞판
  ctx.beginPath();
  ctx.moveTo(x0 + 6, top + 40); ctx.quadraticCurveTo(W / 2, top - 8, x1 - 6, top + 40);
  ctx.lineTo(x1 - 40, H); ctx.lineTo(x0 + 40, H); ctx.closePath();
  ctx.fillStyle = lin(ctx, x0, 0, x1, 0, pal.front); ctx.fill();
  // 빛 줄
  ctx.strokeStyle = pal.line; ctx.lineWidth = 5; ctx.shadowColor = pal.line; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.moveTo(x0 + 24, top + 72); ctx.quadraticCurveTo(W / 2, top + 24, x1 - 24, top + 72); ctx.stroke();
  ctx.shadowColor = "transparent";
  // 앞판 글자
  ctx.save(); ctx.translate(W / 2 + 330, top + 112); ctx.transform(1, 0, -0.18, 1, 0, 0);
  ctx.fillStyle = pal.word; ctx.font = font(900, 46); ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.shadowColor = pal.line; ctx.shadowBlur = 12; ctx.fillText("NEWS", 0, 0); ctx.restore();
  ctx.restore();
}

/* ───────── 장면 1: 뉴스룸 3가지(뒤 배경) ───────── */
function newsroomA(ctx) {   // 블루 월드맵(참고 사진 1)
  const g = ctx.createRadialGradient(W / 2, 300, 60, W / 2, 360, 900);
  g.addColorStop(0, "#1f6fe0"); g.addColorStop(0.55, "#0b3f9e"); g.addColorStop(1, "#041a4f");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // 격자
  ctx.strokeStyle = "rgba(140,200,255,.13)"; ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 70); ctx.lineTo(x, 600); ctx.stroke(); }
  for (let y = 70; y <= 600; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.save(); ctx.shadowColor = "#7cc4ff"; ctx.shadowBlur = 10;
  worldMap(ctx, 40, 90, W - 80, 470, "rgba(120,190,255,.75)", 3.2);
  ctx.restore();
  // 천장 빛 띠
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 10; ctx.shadowColor = "#bfe3ff"; ctx.shadowBlur = 40;
  ctx.beginPath(); ctx.ellipse(W / 2, -120, 760, 190, 0, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(W / 2, -90, 700, 150, 0, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 7; i++) {
    const x = 140 + i * 166, gg = ctx.createRadialGradient(x, 70, 0, x, 70, 70);
    gg.addColorStop(0, "rgba(255,255,255,.55)"); gg.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = gg; ctx.fillRect(x - 70, 0, 140, 140);
  }
  // 바닥
  ctx.fillStyle = lin(ctx, 0, 600, 0, H, ["#0e5cc8", "#06266b"]); ctx.fillRect(0, 600, W, H - 600);
  ctx.fillStyle = "rgba(160,215,255,.25)"; ctx.fillRect(0, 600, W, 3);
}
function newsroomB(ctx) {   // 밤 도시 + 지구본 LED 벽
  ctx.fillStyle = lin(ctx, 0, 0, 0, H, ["#030817", "#0a1734", "#030817"]); ctx.fillRect(0, 0, W, H);
  // 곡면 LED 벽
  ctx.save();
  ctx.beginPath(); ctx.moveTo(30, 80); ctx.quadraticCurveTo(W / 2, 40, W - 30, 80); ctx.lineTo(W - 30, 560); ctx.quadraticCurveTo(W / 2, 600, 30, 560); ctx.closePath();
  ctx.clip();
  ctx.fillStyle = lin(ctx, 0, 60, 0, 600, ["#0b2a66", "#123f8f", "#0a2252"]); ctx.fillRect(0, 0, W, H);
  // 도시 불빛
  for (let i = 0; i < 46; i++) {
    const bw = 18 + rnd(i) * 34, bh = 60 + rnd(i + 9) * 190, bx = i * 28;
    ctx.fillStyle = "rgba(3,10,30,.85)"; ctx.fillRect(bx, 560 - bh, bw, bh);
    ctx.fillStyle = "rgba(255,210,120,.6)";
    for (let k = 0; k < bh / 16; k++) if (rnd(i * 13 + k) > 0.55) ctx.fillRect(bx + 4 + (k % 2) * (bw / 2), 560 - bh + 8 + k * 16, 4, 6);
  }
  // 지구본
  ctx.translate(W / 2, 290);
  const gg = ctx.createRadialGradient(-60, -70, 20, 0, 0, 220); gg.addColorStop(0, "#4fa0ff"); gg.addColorStop(1, "#0a2a7a");
  ctx.beginPath(); ctx.arc(0, 0, 210, 0, TAU); ctx.fillStyle = gg; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1;
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 210, 0, TAU); ctx.clip();
  worldMap(ctx, -330, -200, 660, 400, "rgba(170,225,255,.8)", 2.6);
  ctx.restore();
  ctx.strokeStyle = "rgba(160,220,255,.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, 300, 70, -0.2, 0, TAU); ctx.stroke();
  ctx.restore();
  // 벽 테두리 빛
  ctx.save(); ctx.strokeStyle = "#5ad1ff"; ctx.lineWidth = 4; ctx.shadowColor = "#5ad1ff"; ctx.shadowBlur = 24;
  ctx.beginPath(); ctx.moveTo(30, 80); ctx.quadraticCurveTo(W / 2, 40, W - 30, 80); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(30, 560); ctx.quadraticCurveTo(W / 2, 600, W - 30, 560); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = lin(ctx, 0, 590, 0, H, ["#0a1a3c", "#02060f"]); ctx.fillRect(0, 590, W, H - 590);
}
function newsroomC(ctx) {   // 밝은 모던 스튜디오
  ctx.fillStyle = lin(ctx, 0, 0, 0, H, ["#e9eef4", "#f8fafc", "#dfe5ec"]); ctx.fillRect(0, 0, W, H);
  // 세로 판 + 나무 결
  for (let i = 0; i < 10; i++) { ctx.fillStyle = i % 2 ? "rgba(15,40,80,.04)" : "rgba(255,255,255,.6)"; ctx.fillRect(i * 128, 0, 128, 600); }
  ctx.fillStyle = lin(ctx, 0, 0, 0, 60, ["#c9a77c", "#a8865c"]); ctx.fillRect(0, 0, W, 54);
  // 대형 화면 + 밝은 세계 지도
  ctx.save(); ctx.shadowColor = "rgba(0,40,100,.3)"; ctx.shadowBlur = 30;
  rr(ctx, 150, 100, 980, 420, 16); fill(ctx, "#0f3f86"); ctx.restore();
  ctx.save(); rr(ctx, 160, 110, 960, 400, 10); ctx.clip();
  ctx.fillStyle = lin(ctx, 160, 110, 1120, 510, ["#1b6fd8", "#0a3d8f"]); ctx.fillRect(160, 110, 960, 400);
  worldMap(ctx, 170, 130, 940, 360, "rgba(255,255,255,.55)", 2.8);
  ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(160, 110, 960, 120);
  ctx.restore();
  // 천장 조명
  for (let i = 0; i < 6; i++) { const x = 160 + i * 192; ctx.fillStyle = "rgba(255,255,255,.95)"; rr(ctx, x - 40, 58, 80, 8, 4); ctx.fill(); }
  ctx.fillStyle = lin(ctx, 0, 600, 0, H, ["#cfd8e2", "#aab6c4"]); ctx.fillRect(0, 600, W, H - 600);
}
const ROOMS = { A: [newsroomA, "blue"], B: [newsroomB, "night"], C: [newsroomC, "white"] };

/** 시안 장면 1. person(ctx): 사람 그리기 */
export function drawNewsroom(ctx, v, st, person, cache) {
  const [back, deskKind] = ROOMS[v];
  ctx.drawImage(cached(cache, `room${v}`, back), 0, 0, W, H);
  person(ctx);
  desk(ctx, deskKind);
  liveTag(ctx, "");
  logo(ctx, st.setup.news, v === "C");
}

/* ───────── 장면 2 배경: 흐릿한 사진 느낌(날씨별) ───────── */
function backdrop(out, weather) {
  // 흐림 효과는 다 그린 뒤 한 번만 건다(선마다 걸면 아주 느림)
  const layer = document.createElement("canvas"); layer.width = W; layer.height = H;
  let ctx = layer.getContext("2d");
  const kind = ["snow", "cold"].includes(weather) ? "frost" : ["rain", "heavy", "storm"].includes(weather) ? "rain"
    : ["cloudy", "fog", "dust", "wind"].includes(weather) ? "gray" : "sun";
  const sky = { frost: ["#c9dcef", "#f2f7fc"], rain: ["#5b6f86", "#9fb0c2"], gray: ["#8e9aa8", "#cfd6de"], sun: ["#3d8fe6", "#bfe0ff"] }[kind];
  ctx.fillStyle = lin(ctx, 0, 0, 0, H, sky); ctx.fillRect(0, 0, W, H);
  if (kind === "frost") {
    // 서리 내린 나뭇가지
    const branch = (x, y, a, len, w, d) => {
      if (d > 5 || len < 8) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      ctx.strokeStyle = d < 2 ? "rgba(90,105,125,.8)" : "rgba(235,245,255,.95)"; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
      branch(x2, y2, a - 0.45 - rnd(d * 7 + len) * 0.3, len * 0.72, w * 0.7, d + 1);
      branch(x2, y2, a + 0.4 + rnd(d * 3 + len) * 0.3, len * 0.68, w * 0.7, d + 1);
    };
    for (let i = 0; i < 18; i++) branch(rnd(i) * W, H + 20, -Math.PI / 2 + (rnd(i + 3) - 0.5) * 0.9, 130 + rnd(i + 5) * 150, 12, 0);
    for (let i = 0; i < 10; i++) branch(i % 2 ? -10 : W + 10, rnd(i + 30) * H, i % 2 ? -0.3 + rnd(i) * 0.4 : Math.PI + 0.3 - rnd(i) * 0.4, 160, 9, 1);
  } else if (kind === "rain") {
    for (let i = 0; i < 24; i++) { ctx.fillStyle = "rgba(40,52,68,.6)"; const h = 120 + rnd(i) * 260; ctx.fillRect(i * 56, H - h, 46, h); }
    for (let i = 0; i < 60; i++) { ctx.beginPath(); ctx.arc(rnd(i) * W, 380 + rnd(i + 2) * 340, 10 + rnd(i + 4) * 30, 0, TAU); fill(ctx, `rgba(255,${190 + rnd(i) * 60 | 0},120,${0.2 + rnd(i + 8) * 0.35})`); }
  } else if (kind === "gray") {
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.ellipse(rnd(i) * W, 100 + rnd(i + 1) * 300, 220, 80, 0, 0, TAU); fill(ctx, "rgba(255,255,255,.25)"); }
    for (let i = 0; i < 20; i++) { ctx.fillStyle = "rgba(70,80,95,.5)"; const h = 80 + rnd(i) * 200; ctx.fillRect(i * 66, H - h, 54, h); }
  } else {
    const g = ctx.createRadialGradient(1000, 90, 10, 1000, 90, 420); g.addColorStop(0, "rgba(255,250,220,.95)"); g.addColorStop(1, "rgba(255,250,220,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) { ctx.beginPath(); ctx.arc(rnd(i) < 0.5 ? rnd(i + 1) * 260 : W - rnd(i + 1) * 300, 380 + rnd(i + 2) * 360, 26 + rnd(i + 3) * 40, 0, TAU); fill(ctx, `rgba(${60 + rnd(i) * 50 | 0},${150 + rnd(i + 5) * 60 | 0},${70 + rnd(i) * 40 | 0},.75)`); }
  }
  out.fillStyle = lin(out, 0, 0, 0, H, sky); out.fillRect(0, 0, W, H);   // 가장자리가 흐려져 비지 않게 바탕을 먼저
  if ("filter" in out) out.filter = "blur(6px)";
  out.drawImage(layer, 0, 0);
  out.filter = "none";
  layer.width = 0;
  ctx = out;
  // 왼쪽 어둡게(글자가 잘 보이게)
  ctx.fillStyle = lin(ctx, 0, 0, W * 0.6, 0, ["rgba(0,10,30,.35)", "rgba(0,10,30,0)"]); ctx.fillRect(0, 0, W * 0.6, H);
  if (kind === "rain") {   // 유리창에 맺힌 빗방울(또렷하게)
    for (let i = 0; i < 140; i++) {
      const x = rnd(i + 50) * W, y = rnd(i + 90) * H, r = 2 + rnd(i + 7) * 7;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fill(ctx, "rgba(220,235,255,.28)");
      ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, TAU); fill(ctx, "rgba(255,255,255,.6)");
      if (rnd(i + 3) > 0.8) { ctx.fillStyle = "rgba(220,235,255,.22)"; ctx.fillRect(x - 1, y, 2, 30 + rnd(i) * 60); }
    }
  }
  if (kind === "frost") {   // 반짝이는 서리
    for (let i = 0; i < 90; i++) { ctx.beginPath(); ctx.arc(rnd(i + 11) * W, rnd(i + 13) * H, 1 + rnd(i) * 2.5, 0, TAU); fill(ctx, "rgba(255,255,255,.85)"); }
  }
}

const DAY = "일월화수목금토";
/** 시안 데이터: 날씨 자료(입력값) + 시안 확인용 예시(주간·지역) */
function weekRows(st) {
  const f = st.forecast, d0 = new Date(f.date || Date.now());
  const extra = [["cloudy", "rain", 4, 9, "보통"], ["rain", "cloudy", 3, 7, "좋음"], ["partly", "sunny", 1, 8, "보통"]];
  const rows = [
    { w: f.weather, w2: f.weather, a: f.tmin, b: f.tmax, note: f.dust },
    { w: f.tweather, w2: f.tweather, a: f.ttmin, b: f.ttmax, note: "" },
    ...extra.map(([w, w2, a, b, note]) => ({ w, w2, a, b, note })),
  ];
  return rows.map((r, i) => { const d = new Date(d0); d.setDate(d0.getDate() + i); return { ...r, day: `${DAY[d.getDay()]}요일`, date: String(d.getDate()) }; });
}

function tempPair(ctx, x, y, a, b, size = 48) {
  ctx.save(); ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.font = font(900, size);
  ctx.fillStyle = "#7cc8ff"; ctx.fillText(a === "" ? "-" : String(a), x, y);
  ctx.fillStyle = "#ffd94a"; ctx.fillText(b === "" ? "-" : String(b), x + size * 2.1, y);
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.font = font(700, size * 0.5); ctx.fillText("/", x + size * 1.05, y);
  ctx.restore();
}

/* 시안 A: 주간 예보 표(참고 사진 2) */
function boardA(ctx, st, t) {
  const rows = weekRows(st), x = 36, y0 = 130, rh = 98, w = 640;
  rows.forEach((r, i) => {
    const y = y0 + i * (rh + 6);
    ctx.save();
    ctx.fillStyle = i % 2 ? "rgba(8,30,70,.78)" : "rgba(12,40,90,.82)";
    ctx.fillRect(x, y, w, rh);
    ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(x + 120, y + 12, 2, rh - 24); ctx.fillRect(x + 360, y + 12, 2, rh - 24);
    ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
    fitText(ctx, r.date, x + 60, y + 38, 100, 40, 900, "center");
    fitText(ctx, r.day, x + 60, y + 76, 100, 22, 700, "center");
    drawIcon(ctx, r.w, x + 180, y + rh / 2, 86, t);
    drawIcon(ctx, r.w2, x + 290, y + rh / 2, 86, t);
    tempPair(ctx, x + 430, y + rh / 2, r.a, r.b, 46);
    if (r.note) { ctx.fillStyle = "rgba(255,255,255,.75)"; fitText(ctx, "미세먼지", x + 600, y + 36, 70, 17, 700, "center"); ctx.fillStyle = DUST_COLOR[r.note] || "#fff"; fitText(ctx, r.note, x + 600, y + 64, 70, 22, 900, "center"); }
    ctx.restore();
  });
  // 위 제목 띠
  ctx.save(); ctx.fillStyle = "#0a84ff"; ctx.fillRect(x, y0 - 90, 300, 50);
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; fitText(ctx, `${st.forecast.region || "우리 지역"} 주간 날씨`, x + 18, y0 - 64, 270, 28, 900);
  ctx.fillStyle = "rgba(8,30,70,.7)"; ctx.fillRect(x + 122, y0 - 40, w - 122, 34);
  ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.font = font(700, 18); ctx.textAlign = "center";
  ctx.fillText("오전", x + 180, y0 - 22 + 0); ctx.fillText("오후", x + 290, y0 - 22); ctx.fillText("최저 / 최고", x + 478, y0 - 22);
  ctx.restore();
}
/* 시안 B: 오늘의 날씨 자세히(지금 입력값만으로) */
function boardB(ctx, st, t) {
  const f = st.forecast, x = 36, y = 96, w = 600;
  ctx.save();
  ctx.fillStyle = "#0a84ff"; ctx.fillRect(x, y, w, 64);
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fitText(ctx, `${f.region || "우리 지역"} 오늘 날씨`, x + 20, y + 33, 380, 32, 900);
  ctx.fillStyle = "rgba(255,255,255,.9)"; fitText(ctx, st.forecast.date ? `${new Date(f.date).getMonth() + 1}월 ${new Date(f.date).getDate()}일` : "", x + w - 20, y + 33, 180, 24, 700, "right");
  ctx.fillStyle = "rgba(8,30,70,.82)"; ctx.fillRect(x, y + 64, w, 210);
  drawIcon(ctx, f.weather, x + 120, y + 170, 170, t);
  ctx.fillStyle = "#fff"; fitText(ctx, weatherLabel(f.weather), x + 400, y + 120, 300, 46, 900, "center");
  tempPair(ctx, x + 330, y + 205, f.tmin, f.tmax, 60);
  const items = [["비 올 확률", f.rain !== "" ? `${f.rain}%` : "-", "#fff"], ["미세먼지", f.dust, DUST_COLOR[f.dust] || "#fff"], ["바람", f.wind, "#fff"], ["습도", f.humid !== "" ? `${f.humid}%` : "-", "#fff"]];
  items.forEach(([k, v, c], i) => {
    const yy = y + 280 + i * 54;
    ctx.fillStyle = i % 2 ? "rgba(8,30,70,.72)" : "rgba(12,40,90,.8)"; ctx.fillRect(x, yy, w, 50);
    ctx.fillStyle = "rgba(255,255,255,.8)"; fitText(ctx, k, x + 24, yy + 26, 200, 24, 700);
    ctx.fillStyle = c; fitText(ctx, v, x + w - 24, yy + 26, 240, 28, 900, "right");
  });
  const ty = y + 500;
  ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fillRect(x, ty, w, 64);
  ctx.fillStyle = "#0a3d8f"; fitText(ctx, "내일", x + 24, ty + 33, 80, 26, 900);
  drawIcon(ctx, f.tweather, x + 150, ty + 32, 56, t);
  ctx.fillStyle = "#1d1d1f"; fitText(ctx, weatherLabel(f.tweather), x + 200, ty + 33, 160, 26, 900);
  const t2 = f.ttmin !== "" || f.ttmax !== "" ? `${f.ttmin || "-"}° / ${f.ttmax || "-"}°` : "";
  fitText(ctx, t2, x + w - 24, ty + 33, 200, 28, 900, "right");
  ctx.restore();
}
/* 시안 C: 지역별 날씨 */
const REGIONS = [["서울", "partly", 3, 11], ["강릉", "sunny", 5, 13], ["대전", "cloudy", 4, 12], ["대구", "sunny", 6, 15], ["광주", "rain", 7, 13], ["부산", "partly", 9, 16], ["제주", "rain", 11, 16]];
function boardC(ctx, st, t) {
  const x = 36, y = 96, w = 620, rh = 70;
  ctx.save();
  ctx.fillStyle = "#0a84ff"; ctx.fillRect(x, y, w, 56);
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; fitText(ctx, "지역별 날씨", x + 20, y + 29, 300, 30, 900);
  ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.font = font(700, 18); ctx.textAlign = "center";
  ctx.fillText("날씨", x + 250, y + 30); ctx.fillText("최저 / 최고", x + 470, y + 30);
  const rows = REGIONS.map((r) => (r[0] === (st.forecast.region || "서울") ? [r[0], st.forecast.weather, st.forecast.tmin, st.forecast.tmax] : r));
  rows.forEach(([name, wid, a, b], i) => {
    const yy = y + 60 + i * (rh + 4);
    ctx.fillStyle = i % 2 ? "rgba(8,30,70,.76)" : "rgba(12,40,90,.84)"; ctx.fillRect(x, yy, w, rh);
    ctx.fillStyle = "#fff"; fitText(ctx, name, x + 28, yy + rh / 2, 120, 32, 900);
    drawIcon(ctx, wid, x + 250, yy + rh / 2, 64, t);
    ctx.fillStyle = "rgba(255,255,255,.85)"; fitText(ctx, weatherLabel(wid), x + 300, yy + rh / 2, 110, 22, 700);
    tempPair(ctx, x + 430, yy + rh / 2, a, b, 36);
  });
  ctx.restore();
}
const BOARDS = { A: boardA, B: boardB, C: boardC };

/** 시안 장면 2 */
export function drawForecast(ctx, v, st, t, person, cache) {
  ctx.drawImage(cached(cache, `bd:${st.forecast.weather}`, (c) => backdrop(c, st.forecast.weather)), 0, 0, W, H);
  person(ctx);
  BOARDS[v](ctx, st, t);
  logo(ctx, st.setup.news);
}

function cached(cache, key, paint) {
  let c = cache.get(key);
  if (!c) { c = document.createElement("canvas"); c.width = W; c.height = H; paint(c.getContext("2d")); cache.set(key, c); }
  return c;
}

/** 시안 확인용 사람 그림(실제 앱에서는 카메라 속 학생이 들어간다) */
export function demoPerson(ctx, cx, scale = 1) {
  ctx.save();
  ctx.translate(cx, H); ctx.scale(scale, scale);
  ctx.fillStyle = "#f3d2b8"; ctx.beginPath(); ctx.ellipse(0, -520, 62, 78, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#3a2a22"; ctx.beginPath(); ctx.ellipse(0, -560, 70, 52, 0, Math.PI, 0); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-56, -500, 22, 70, 0.1, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(56, -500, 22, 70, -0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = "#f3d2b8"; ctx.fillRect(-22, -460, 44, 40);
  ctx.fillStyle = "#ff7a8a"; ctx.beginPath(); ctx.moveTo(-150, 0); ctx.quadraticCurveTo(-170, -400, -40, -430); ctx.lineTo(40, -430); ctx.quadraticCurveTo(170, -400, 150, 0); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(-40, -430); ctx.lineTo(0, -380); ctx.lineTo(40, -430); ctx.fill();
  ctx.restore();
}
