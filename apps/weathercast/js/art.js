// 기상캐스터 스튜디오의 그림(캔버스). 스튜디오 5가지, 날씨 정보 화면, 날씨별 거리 13가지, 날씨 아이콘, 방송 자막.
// 사진 파일 없이 모두 직접 그린다(저작권 걱정 없음, 비·눈·안개가 실제로 움직임).
// 여기 색 값은 화면 틀이 아니라 영상 속 "꾸미기"(배경 그림)다 — CLAUDE.md 의 꾸미기 전용 파일 예외.
// 모든 함수는 1280×720 좌표로 그린다(작은 화면은 호출하는 쪽에서 ctx.scale).
import { weatherLabel, dateLabel } from "./data.js";

export const W = 1280, H = 720;
const FAMILY = '"CookieRun", "Pretendard", "Noto Sans KR", system-ui, sans-serif';
export const font = (weight, size) => `${weight} ${size}px ${FAMILY}`;
const TAU = Math.PI * 2;
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function rr(ctx, x, y, w, h, r) {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.arcTo(x + w, y, x + w, y + h, q);
  ctx.arcTo(x + w, y + h, x, y + h, q);
  ctx.arcTo(x, y + h, x, y, q);
  ctx.arcTo(x, y, x + w, y, q);
  ctx.closePath();
}
const fill = (ctx, c) => { ctx.fillStyle = c; ctx.fill(); };
export const lin = (ctx, x0, y0, x1, y1, stops) => {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => g.addColorStop(Array.isArray(c) ? c[0] : i / (stops.length - 1), Array.isArray(c) ? c[1] : c));
  return g;
};

/** 글자가 maxW 안에 들어오도록 크기를 줄여 쓴다. 쓴 글자 크기를 돌려준다 */
export function fitText(ctx, text, x, y, maxW, size, weight = 700, align = "left", min = 14) {
  let s = size;
  ctx.font = font(weight, s);
  while (s > min && ctx.measureText(text).width > maxW) { s -= 2; ctx.font = font(weight, s); }
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
  return s;
}

/* ───────────────────────── 날씨 아이콘 ───────────────────────── */

function sun(ctx, x, y, r, t = 0, color = "#ffc83d") {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 0.4);
  ctx.strokeStyle = color; ctx.lineWidth = r * 0.16; ctx.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3); ctx.lineTo(Math.cos(a) * r * 1.65, Math.sin(a) * r * 1.65); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, "#fff3b0"); g.addColorStop(1, color);
  fill(ctx, g);
}
function cloud(ctx, x, y, w, color = "#ffffff", shade = "rgba(0,0,0,.08)") {
  const r = w / 4;
  ctx.beginPath();
  ctx.arc(x - r * 1.1, y + r * 0.25, r * 0.85, 0, TAU);
  ctx.arc(x - r * 0.1, y - r * 0.35, r * 1.15, 0, TAU);
  ctx.arc(x + r * 1.05, y + r * 0.1, r * 0.95, 0, TAU);
  ctx.rect(x - r * 1.1, y + r * 0.1, r * 2.2, r * 1.0);
  fill(ctx, color);
  ctx.beginPath(); rr(ctx, x - r * 1.95, y + r * 0.55, r * 3.95, r * 0.6, r * 0.3); fill(ctx, shade);
}
function drops(ctx, x, y, s, n, t, color = "#5fb4ff", slant = 0.25) {
  ctx.strokeStyle = color; ctx.lineWidth = s * 0.06; ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * s * 0.26;
    const off = ((t * 1.6 + i * 0.37) % 1) * s * 0.18;
    ctx.beginPath(); ctx.moveTo(x + dx, y + off); ctx.lineTo(x + dx - s * 0.12 * slant, y + off + s * 0.2); ctx.stroke();
  }
}
function bolt(ctx, x, y, s, color = "#ffd23f") {
  ctx.beginPath();
  ctx.moveTo(x + s * 0.05, y); ctx.lineTo(x - s * 0.14, y + s * 0.26); ctx.lineTo(x + s * 0.0, y + s * 0.26);
  ctx.lineTo(x - s * 0.1, y + s * 0.5); ctx.lineTo(x + s * 0.18, y + s * 0.18); ctx.lineTo(x + s * 0.03, y + s * 0.18); ctx.lineTo(x + s * 0.16, y);
  ctx.closePath(); fill(ctx, color);
}
function flake(ctx, x, y, r, color = "#ffffff") {
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, r * 0.22); ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke();
  }
}
function thermo(ctx, x, y, s, color) {
  ctx.beginPath(); rr(ctx, x - s * 0.07, y - s * 0.32, s * 0.14, s * 0.5, s * 0.07); fill(ctx, "#ffffff");
  ctx.beginPath(); ctx.arc(x, y + s * 0.22, s * 0.12, 0, TAU); fill(ctx, "#ffffff");
  ctx.beginPath(); ctx.arc(x, y + s * 0.22, s * 0.08, 0, TAU); fill(ctx, color);
  ctx.beginPath(); rr(ctx, x - s * 0.035, y - (color === "#e8463b" ? s * 0.22 : 0), s * 0.07, color === "#e8463b" ? s * 0.42 : s * 0.2, s * 0.03); fill(ctx, color);
}
function windLines(ctx, x, y, s, t, color = "#ffffff") {
  ctx.strokeStyle = color; ctx.lineWidth = s * 0.07; ctx.lineCap = "round";
  const sh = Math.sin(t * 3) * s * 0.04;
  [[-0.18, 0.5], [0, 0.7], [0.18, 0.45]].forEach(([dy, len], i) => {
    const yy = y + dy * s, x0 = x - s * 0.38 + sh * (i % 2 ? 1 : -1);
    ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + s * len * 0.75, yy);
    ctx.arc(x0 + s * len * 0.75, yy - s * 0.08, s * 0.08, Math.PI / 2, -Math.PI * 0.9, true);
    ctx.stroke();
  });
}

/** 날씨 아이콘. s = 아이콘 크기(px), t = 시간(초, 움직임) */
export function drawIcon(ctx, id, x, y, s, t = 0) {
  ctx.save();
  const c = s * 0.55;
  switch (id) {
    case "sunny": sun(ctx, x, y, s * 0.26, t); break;
    case "partly": sun(ctx, x + s * 0.14, y - s * 0.12, s * 0.2, t); cloud(ctx, x - s * 0.05, y + s * 0.1, c); break;
    case "cloudy": cloud(ctx, x + s * 0.12, y - s * 0.1, c * 0.8, "#c9d2dc"); cloud(ctx, x - s * 0.06, y + s * 0.08, c, "#eef2f6"); break;
    case "rain": cloud(ctx, x, y - s * 0.1, c, "#dfe6ee"); drops(ctx, x, y + s * 0.12, s, 3, t); break;
    case "heavy": cloud(ctx, x, y - s * 0.12, c, "#9aa7b5"); drops(ctx, x, y + s * 0.08, s, 5, t * 1.6, "#3d8bff", 0.5); break;
    case "storm": cloud(ctx, x, y - s * 0.14, c, "#7d8796"); bolt(ctx, x, y + s * 0.02, s); break;
    case "snow": cloud(ctx, x, y - s * 0.12, c, "#eef4fb");
      [[-0.2, 0.22], [0, 0.3], [0.2, 0.22]].forEach(([dx, dy], i) => flake(ctx, x + dx * s, y + dy * s + Math.sin(t * 2 + i) * s * 0.02, s * 0.07, "#8fc3ff")); break;
    case "fog": cloud(ctx, x, y - s * 0.14, c * 0.9, "#e9edf1");
      ctx.strokeStyle = "#d8dee5"; ctx.lineWidth = s * 0.07; ctx.lineCap = "round";
      [0.12, 0.26].forEach((dy, i) => { const o = Math.sin(t + i) * s * 0.05; ctx.beginPath(); ctx.moveTo(x - s * 0.32 + o, y + dy * s); ctx.lineTo(x + s * 0.32 + o, y + dy * s); ctx.stroke(); }); break;
    case "dust": ctx.beginPath(); ctx.arc(x, y, s * 0.3, 0, TAU); fill(ctx, "#c8a15a");
      for (let i = 0; i < 9; i++) { const a = i * 2.4 + t * 0.3, r = s * (0.08 + (i % 3) * 0.07); ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, s * 0.035, 0, TAU); fill(ctx, "#8a6a2e"); }
      break;
    case "wind": windLines(ctx, x, y, s, t, "#e8f4ff"); break;
    case "hot": sun(ctx, x - s * 0.08, y - s * 0.06, s * 0.22, t, "#ff8a2a"); thermo(ctx, x + s * 0.3, y + s * 0.05, s * 0.8, "#e8463b"); break;
    case "cold": flake(ctx, x - s * 0.08, y, s * 0.26, "#bfe2ff"); thermo(ctx, x + s * 0.3, y + s * 0.05, s * 0.8, "#2f7de1"); break;
    case "rainbow": {
      ["#ff5a5a", "#ffb03a", "#ffe14d", "#4cd07d", "#3fa2ff", "#8a63ff"].forEach((col, i) => {
        ctx.beginPath(); ctx.arc(x, y + s * 0.2, s * (0.4 - i * 0.045), Math.PI, 0); ctx.strokeStyle = col; ctx.lineWidth = s * 0.045; ctx.stroke();
      });
      cloud(ctx, x - s * 0.3, y + s * 0.2, s * 0.32); cloud(ctx, x + s * 0.3, y + s * 0.2, s * 0.32); break;
    }
    default: sun(ctx, x, y, s * 0.26, t);
  }
  ctx.restore();
}

/* ───────────────────────── 방송 자막·이름표 ───────────────────────── */

/** 아래 왼쪽 이름표: 작은 꼬리표(역할) + 이름 */
export function drawLowerThird(ctx, tag, name, color = "#0071e3", y = 540, x = 40) {
  if (!name && !tag) return;
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = font(900, 38);
  const nw = Math.min(560, ctx.measureText(name || "").width) + 56;
  ctx.font = font(700, 22);
  const tw = ctx.measureText(tag).width + 36;
  if (x === "right") x = W - 40 - Math.max(tw, name ? nw : 0);   // 오른쪽에 붙이기
  ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  rr(ctx, x, y, tw, 38, 12); fill(ctx, color);
  if (name) { rr(ctx, x, y + 44, nw, 64, 16); fill(ctx, "rgba(255,255,255,.96)"); }
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(tag, x + 18, y + 20);
  if (name) { ctx.fillStyle = "#1d1d1f"; fitText(ctx, name, x + 28, y + 77, nw - 56, 38, 900); }
  ctx.restore();
}

/** 방송 자막(학생이 입력한 글). 뉴스 헤드라인 모양: 왼쪽 파란 상자에 방송 이름 + 흰 띠 안에 검은 굵은 글씨.
 *  mode "stop"(멈추기): 글이 가만히 / "flow"(흐르기): 흰 띠 안의 글자만 오른쪽 → 왼쪽으로 지나가고, 다 지나가면 1초 쉬고 처음부터.
 *  pos = "top" | "middle" | "bottom"(세로 위치), t = 자막 시간(초), news = 방송 이름 */
export const CAPTION_SPEED = 75;     // 흐르기: 1초에 움직이는 거리(1280 기준 px)
const CAP_TOTAL = Math.round(W * 2 / 3);   // 띠 전체 가로 = 화면의 2/3, 가로 가운데
export const CAPTION_BOX = { x: Math.round((W - CAP_TOTAL) / 2), w: 170, h: 58, right: Math.round((W + CAP_TOTAL) / 2) };
export const CAPTION_TAGS = { life: { label: "생활정보", color: ["#1f6fe0", "#0a3d9e"] }, urgent: { label: "긴급뉴스", color: ["#e5322d", "#a3100c"] } };
export const CAPTION_Y = { top: 96, middle: 331, bottom: 624 };   // 띠 윗변
export function drawCaption(ctx, text, t = 0, pos = "bottom", mode = "stop", tag = "life") {
  const s = String(text || "").trim();
  if (!s) return;
  const { x: bx, w: bw, h, right } = CAPTION_BOX, y = CAPTION_Y[pos] ?? CAPTION_Y.bottom;
  const tx = bx + bw, tw = right - tx;
  ctx.save();
  // 반투명: 뒤 배경이 반쯤 보이게
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(tx, y, tw, h);
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = lin(ctx, 0, y, 0, y + h, (CAPTION_TAGS[tag] || CAPTION_TAGS.life).color); ctx.fillRect(bx, y - 4, bw, h + 8);
  ctx.globalAlpha = 1;
  // 왼쪽 칸: 생활정보(파랑) / 긴급뉴스(빨강)
  ctx.fillStyle = "#ffffff"; ctx.textBaseline = "middle";
  fitText(ctx, (CAPTION_TAGS[tag] || CAPTION_TAGS.life).label, bx + bw / 2, y + h / 2 + 2, bw - 20, 28, 900, "center", 14);
  // 흰 띠 안의 글
  ctx.beginPath(); ctx.rect(tx, y, tw, h); ctx.clip();
  ctx.fillStyle = "#111111"; ctx.font = font(900, 36); ctx.textAlign = "left";
  if (mode === "flow") {
    const w = ctx.measureText(s).width, travel = tw + w, cycle = travel / CAPTION_SPEED + 1;
    const k = (t % cycle) * CAPTION_SPEED;
    if (k <= travel) ctx.fillText(s, tx + tw - k, y + h / 2 + 2);
  } else {
    fitText(ctx, s, tx + 22, y + h / 2 + 2, tw - 44, 36, 900, "left", 20);
  }
  ctx.restore();
}

/* ───────────────────────── 날씨별 색(아이콘 단추·시작 화면) ───────────────────────── */

const BOARD_BG = {
  sunny: ["#2c8cf0", "#6fc0ff"], partly: ["#3a8fdc", "#88c6f0"], cloudy: ["#5d6f82", "#93a3b4"], rain: ["#3d5470", "#6d84a0"],
  heavy: ["#2a3a50", "#506682"], storm: ["#1d2236", "#3c4566"], snow: ["#6d8fb8", "#b4cbe6"], fog: ["#8796a5", "#c1cad3"],
  dust: ["#8f7442", "#c7a96f"], wind: ["#2f7fb8", "#7cc0e6"], hot: ["#e8632b", "#ffb15c"], cold: ["#2d6cc0", "#8cc4f2"], rainbow: ["#3592e0", "#8fd0ff"],
};
export const DUST_COLOR = { "좋음": "#2f7de1", "보통": "#2fa35a", "나쁨": "#e08a1e", "매우 나쁨": "#e0393b" };

/* ───────────────────────── 날씨별 거리 ───────────────────────── */

const STREET = {
  sunny:   { sky: ["#3f9cf0", "#bfe3ff"], tone: 1,    sun: "#ffd23f", clouds: 2, cloud: "#ffffff", tree: "green",  ground: "dry" },
  partly:  { sky: ["#4ea5e8", "#d2eafb"], tone: 1,    sun: "#ffd23f", clouds: 5, cloud: "#ffffff", tree: "green",  ground: "dry" },
  cloudy:  { sky: ["#7f8d9b", "#c9d1d8"], tone: 0.82, clouds: 9, cloud: "#d9dee3", tree: "green",  ground: "dry" },
  rain:    { sky: ["#5a6774", "#98a4ae"], tone: 0.7,  clouds: 9, cloud: "#8d99a4", tree: "green",  ground: "wet", fx: "rain" },
  heavy:   { sky: ["#38424c", "#69747e"], tone: 0.55, clouds: 10, cloud: "#5f6a74", tree: "green", ground: "wet", fx: "heavy" },
  storm:   { sky: ["#1e2330", "#454c5c"], tone: 0.45, clouds: 10, cloud: "#3d4352", tree: "green", ground: "wet", fx: "storm" },
  snow:    { sky: ["#a5b3c2", "#e3eaf1"], tone: 0.92, clouds: 8, cloud: "#eef2f6", tree: "snowy", ground: "snow", fx: "snow" },
  fog:     { sky: ["#bfc5ca", "#e1e3e5"], tone: 0.9,  clouds: 0, tree: "green",  ground: "dry", fx: "fog" },
  dust:    { sky: ["#b59c70", "#dcc8a0"], tone: 0.85, sun: "#f0d9a0", clouds: 0, tree: "dusty", ground: "dry", fx: "dust" },
  wind:    { sky: ["#5ea3d8", "#cde4f4"], tone: 1,    clouds: 6, cloud: "#ffffff", tree: "bent", ground: "dry", fx: "wind" },
  hot:     { sky: ["#ff9443", "#ffe3a1"], tone: 1,    sun: "#fff0a8", clouds: 0, tree: "green",  ground: "hot", fx: "hot", bigSun: true },
  cold:    { sky: ["#86b2de", "#e8f3fc"], tone: 0.95, sun: "#fff8e0", clouds: 2, cloud: "#ffffff", tree: "bare", ground: "ice", fx: "cold" },
  rainbow: { sky: ["#5aa9e6", "#d8eefc"], tone: 0.98, sun: "#ffd23f", clouds: 4, cloud: "#ffffff", tree: "green", ground: "wet", rainbow: true },
};
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};
// 거리 한가운데에서 길 끝을 바라보는 시점(한 점 원근). VP = 길 끝 소실점
const VP = { x: 640, y: 330 }, GROUND = 760;
const LW = -320, LC = 290, RC = 990, RW = 1600;   // 가까운 곳에서 왼쪽 벽·왼쪽 연석·오른쪽 연석·오른쪽 벽의 x
/** 길 쪽 세계 좌표(x, 높이 h, 깊이 z≥1) → 화면 좌표 */
const P = (x, h, z) => [VP.x + (x - VP.x) / z, VP.y + (GROUND - h - VP.y) / z];
function quad(ctx, a, b, c, d) { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); }
/** 벽 위의 네모(x 는 벽 위치, 높이 h0~h1, 깊이 z0~z1) */
const wallRect = (ctx, x, h0, h1, z0, z1) => quad(ctx, P(x, h0, z0), P(x, h0, z1), P(x, h1, z1), P(x, h1, z0));
/** 땅 위의 네모 */
const groundRect = (ctx, x0, x1, z0, z1) => quad(ctx, P(x0, 0, z0), P(x1, 0, z0), P(x1, 0, z1), P(x0, 0, z1));

function streetSky(ctx, p) {
  ctx.fillStyle = lin(ctx, 0, 0, 0, VP.y + 40, p.sky); ctx.fillRect(0, 0, W, H);
  if (p.sun) {
    const r = p.bigSun ? 70 : 40, x = 700, y = p.bigSun ? 110 : 90;
    const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * (p.bigSun ? 5 : 3.5));
    g.addColorStop(0, "rgba(255,240,180,.75)"); g.addColorStop(1, "rgba(255,240,180,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fill(ctx, p.sun);
  }
  if (p.rainbow) {
    ["#ff5a5a", "#ffb03a", "#ffe14d", "#4cd07d", "#3fa2ff", "#8a63ff"].forEach((c, i) => {
      ctx.beginPath(); ctx.arc(640, 360, 300 - i * 12, Math.PI, 0); ctx.strokeStyle = c; ctx.globalAlpha = 0.6; ctx.lineWidth = 12; ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }
}

const BUILD_L = [[1, 1.7, 1500, "#8c7a6a"], [1.7, 2.5, 2100, "#6f7c8a"], [2.5, 3.6, 1250, "#9a8670"], [3.6, 5, 1800, "#7a8794"], [5, 7, 1350, "#8b8078"], [7, 10, 2300, "#6e7a86"], [10, 15, 1600, "#857d74"], [15, 22, 2600, "#76818c"]];
const BUILD_R = [[1, 1.9, 1700, "#7d8792"], [1.9, 2.8, 1300, "#9b8b78"], [2.8, 4.2, 2000, "#6f7984"], [4.2, 5.6, 1200, "#a08c76"], [5.6, 8, 1900, "#7c8690"], [8, 11, 1400, "#8e8478"], [11, 16, 2400, "#717d89"], [16, 22, 1700, "#867f76"]];
const SIGNS = ["카페", "약국", "빵집", "분식", "서점", "꽃집", "문구", "안경"];
const SIGN_COLORS = ["#d9534f", "#2f7de1", "#2fa35a", "#e08a1e", "#8a63ff", "#d63f8c"];

/** 한쪽 건물 줄. side = -1(왼쪽) / 1(오른쪽) */
function buildingRow(ctx, list, side, k, lit, snowy) {
  const wx = side < 0 ? LW : RW;
  // 먼 것부터 그려야 가까운 건물이 위에 온다
  [...list].reverse().forEach(([z0, z1, h, col], bi) => {
    const i = list.length - 1 - bi;
    ctx.fillStyle = shade(col, k * (side < 0 ? 0.95 : 0.82)); wallRect(ctx, wx, 0, h, z0, z1); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = Math.max(1, 6 / z0);
    ctx.beginPath(); ctx.moveTo(...P(wx, 0, z0)); ctx.lineTo(...P(wx, h, z0)); ctx.stroke();
    // 위층 창문
    if (z0 < 14) {
      const cols = Math.max(2, Math.round((z1 - z0) * 4)), floors = Math.floor((h - 300) / 150);
      for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
        const za = z0 + ((z1 - z0) * (c + 0.18)) / cols, zb = z0 + ((z1 - z0) * (c + 0.82)) / cols, h0 = 320 + f * 150;
        ctx.fillStyle = lit && rnd(i * 131 + f * 17 + c) > 0.55 ? "#ffd98a" : shade("#4a5866", k);
        wallRect(ctx, wx, h0, h0 + 95, za, zb); ctx.fill();
      }
    }
    // 1층 가게 유리 + 차양
    ctx.fillStyle = lit ? "rgba(255,214,140,.85)" : shade("#9fb7c9", k); wallRect(ctx, wx, 20, 230, z0 + 0.05, z1 - 0.05); ctx.fill();
    ctx.fillStyle = shade(SIGN_COLORS[i % SIGN_COLORS.length], k); wallRect(ctx, wx, 236, 280, z0, z1); ctx.fill();
    if (snowy) { ctx.fillStyle = "#fff"; wallRect(ctx, wx, 280, 292, z0, z1); ctx.fill(); }
  });
  // 돌출 간판(길 쪽으로 튀어나와 우리를 바라봄)
  list.forEach(([z0, , h], i) => {
    if (z0 > 9 || i % 2) return;
    const z = z0 + 0.25, x0 = wx, x1 = wx - side * 150, [ax, ay] = P(x0, 330, z), [bx, by] = P(x1, 560, z);
    const L = Math.min(ax, bx), Tt = Math.min(ay, by), w = Math.abs(bx - ax), hh = Math.abs(by - ay);
    ctx.fillStyle = shade(SIGN_COLORS[(i + 2) % SIGN_COLORS.length], k); ctx.fillRect(L, Tt, w, hh);
    ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = Math.max(1, 4 / z); ctx.strokeRect(L, Tt, w, hh);
    if (w > 14) { ctx.fillStyle = lit ? "#fff7d6" : "#ffffff"; ctx.textBaseline = "middle"; fitText(ctx, SIGNS[(i + (side > 0 ? 3 : 0)) % SIGNS.length], L + w / 2, Tt + hh / 2, w * 0.86, Math.max(8, w * 0.42), 900, "center", 6); }
  });
}

function lamp(ctx, x, z, k, lit) {
  const [bx, by] = P(x, 0, z), [tx, ty] = P(x, 880, z), [hx, hy] = P(x + (x < VP.x ? 90 : -90), 860, z);
  ctx.strokeStyle = shade("#2c3138", k); ctx.lineWidth = Math.max(1.5, 16 / z); ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
  const r = Math.max(2, 26 / z);
  if (lit) { const g = ctx.createRadialGradient(hx, hy + r, 0, hx, hy + r, r * 6); g.addColorStop(0, "rgba(255,220,140,.55)"); g.addColorStop(1, "rgba(255,220,140,0)"); ctx.fillStyle = g; ctx.fillRect(hx - r * 6, hy - r * 5, r * 12, r * 12); }
  ctx.beginPath(); ctx.arc(hx, hy + r, r, 0, TAU); fill(ctx, lit ? "#ffe7a8" : shade("#f2efe6", k));
}

function car(ctx, x, z, col, k, lit) {
  const [l, top] = P(x, 230, z), [r, bot] = P(x + 380, 30, z), w = r - l, h = bot - top;
  ctx.fillStyle = shade(col, k); rr(ctx, l, top + h * 0.35, w, h * 0.65, h * 0.12); ctx.fill();
  ctx.fillStyle = shade("#2b3440", k); rr(ctx, l + w * 0.14, top, w * 0.72, h * 0.45, h * 0.12); ctx.fill();
  ctx.fillStyle = "rgba(170,200,230,.55)"; rr(ctx, l + w * 0.2, top + h * 0.06, w * 0.6, h * 0.3, h * 0.06); ctx.fill();
  ctx.fillStyle = lit ? "#ff4a4a" : "#c0392b"; ctx.fillRect(l + w * 0.04, top + h * 0.52, w * 0.16, h * 0.12); ctx.fillRect(r - w * 0.2, top + h * 0.52, w * 0.16, h * 0.12);
  ctx.fillStyle = "#1a1d22"; ctx.fillRect(l + w * 0.08, bot - h * 0.02, w * 0.16, h * 0.1); ctx.fillRect(r - w * 0.24, bot - h * 0.02, w * 0.16, h * 0.1);
}

function streetCity(ctx, p, id) {
  const k = p.tone, lit = p.tone < 0.75, snowy = p.ground === "snow", wet = p.ground === "wet", ice = p.ground === "ice";
  const haze = p.sky[1];
  // 길 끝 먼 건물(흐릿하게)
  ctx.fillStyle = shade("#8d9aa8", k); quad(ctx, P(LW, 0, 22), P(RW, 0, 22), P(RW, 2600, 22), P(LW, 2600, 22)); ctx.fill();
  for (let i = 0; i < 9; i++) { const x = LW + 200 + i * 190, hh = 1800 + rnd(i + 40) * 2600; ctx.fillStyle = shade(i % 2 ? "#7f8c99" : "#97a3ae", k); quad(ctx, P(x, 0, 30), P(x + 170, 0, 30), P(x + 170, hh, 30), P(x, hh, 30)); ctx.fill(); }
  // 땅: 차도·인도·연석
  ctx.fillStyle = shade(snowy ? "#c9ced4" : "#3f444b", k); groundRect(ctx, LC, RC, 1, 22); ctx.fill();
  ctx.fillStyle = shade(snowy ? "#f4f7fa" : "#b9b4ab", k); groundRect(ctx, LW, LC, 1, 22); ctx.fill(); groundRect(ctx, RC, RW, 1, 22); ctx.fill();
  ctx.fillStyle = shade(snowy ? "#ffffff" : "#d8d4cc", k); groundRect(ctx, LC - 30, LC, 1, 40); ctx.fill(); groundRect(ctx, RC, RC + 30, 1, 40); ctx.fill();
  // 보도블록 줄(멀어질수록 촘촘)
  ctx.strokeStyle = "rgba(0,0,0,.08)"; ctx.lineWidth = 1.5;
  for (let z = 1.2; z < 20; z *= 1.18) { for (const [a, b] of [[LW, LC], [RC, RW]]) { ctx.beginPath(); ctx.moveTo(...P(a, 0, z)); ctx.lineTo(...P(b, 0, z)); ctx.stroke(); } }
  // 차선(가운데 노란 두 줄) + 횡단보도
  if (!snowy) {
    ctx.fillStyle = "rgba(255,206,64,.85)";
    for (const dx of [-14, 8]) groundRect(ctx, VP.x + dx, VP.x + dx + 8, 1, 40), ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (let x = LC + 40; x < RC - 40; x += 72) { groundRect(ctx, x, x + 40, 1.08, 1.32); ctx.fill(); }
    for (let z = 2; z < 30; z += 1.6) { groundRect(ctx, (LC + VP.x) / 2 - 4, (LC + VP.x) / 2 + 4, z, z + 0.6); ctx.fill(); groundRect(ctx, (RC + VP.x) / 2 - 4, (RC + VP.x) / 2 + 4, z, z + 0.6); ctx.fill(); }
  } else {
    ctx.strokeStyle = "rgba(90,100,112,.45)"; ctx.lineWidth = 10;   // 눈길 바퀴 자국
    for (const x of [VP.x - 220, VP.x - 120, VP.x + 120, VP.x + 220]) { ctx.beginPath(); ctx.moveTo(...P(x, 0, 1)); ctx.lineTo(...P(x, 0, 40)); ctx.stroke(); }
  }
  // 건물
  buildingRow(ctx, BUILD_L, -1, k, lit, snowy);
  buildingRow(ctx, BUILD_R, 1, k, lit, snowy);
  // 주차된 차, 멀리 걷는 사람들
  car(ctx, RC - 470, 3.2, "#c8ccd2", k, lit); car(ctx, RC - 470, 5.4, "#2f6fb8", k, lit); car(ctx, LC + 70, 7.5, "#b83a3a", k, lit);
  for (let i = 0; i < 7; i++) {
    const side = i % 2 ? 1 : -1, z = 7 + rnd(i) * 9, x = side < 0 ? LW + 140 + rnd(i + 3) * 300 : RC + 120 + rnd(i + 3) * 300;
    const [px, py] = P(x, 0, z), s = 170 / z;
    ctx.fillStyle = shade(["#2c3e50", "#5a3d2b", "#3b4a6b", "#6b2f3a"][i % 4], k);
    ctx.beginPath(); ctx.ellipse(px, py - s * 0.45, s * 0.16, s * 0.42, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(px, py - s * 0.98, s * 0.11, 0, TAU); ctx.fill();
  }
  // 가로등·나무(먼 것부터)
  for (const z of [16, 11, 7.5, 5, 3.4, 2.2, 1.45]) { lamp(ctx, LC - 70, z, k, lit); lamp(ctx, RC + 70, z, k, lit); }
  for (const [z, i] of [[9, 0], [4.4, 1], [2.6, 2]]) {
    const [tx, ty] = P((LW + LC) / 2 + 120, 0, z);
    ctx.save(); ctx.translate(tx, ty); ctx.scale(2.2 / z, 2.2 / z); tree(ctx, 0, 0, p.tree, k, i); ctx.restore();
  }
  // 젖은 길: 불빛이 길에 비침
  if (wet || ice) {
    ctx.fillStyle = lin(ctx, 0, VP.y, 0, H, ["rgba(255,255,255,.28)", "rgba(255,255,255,.04)"]); groundRect(ctx, LC, RC, 1, 40); ctx.fill();
    for (const z of [11, 7.5, 5, 3.4, 2.2]) for (const x of [LC - 70, RC + 70]) {
      const [hx, hy] = P(x + (x < VP.x ? 90 : -90), 0, z), w = Math.max(2, 30 / z);
      ctx.fillStyle = lin(ctx, 0, hy, 0, hy + 900 / z, [lit ? "rgba(255,220,140,.5)" : "rgba(255,255,255,.3)", "rgba(255,255,255,0)"]);
      ctx.fillRect(hx - w / 2, hy, w, 900 / z);
    }
    if (ice) { ctx.fillStyle = "rgba(210,235,255,.18)"; ctx.fillRect(0, VP.y, W, H); }
  }
  // 공기 원근: 길 끝일수록 뿌옇게
  const hz = { fog: 0.95, dust: 0.85, snow: 0.7, heavy: 0.65, storm: 0.55, rain: 0.55, cloudy: 0.5, cold: 0.45 }[id] ?? 0.32;
  const g = ctx.createRadialGradient(VP.x, VP.y, 0, VP.x, VP.y, 520);
  const [r0, g0, b0] = [1, 3, 5].map((o) => parseInt(haze.slice(o, o + 2), 16));
  g.addColorStop(0, `rgba(${r0},${g0},${b0},${hz})`); g.addColorStop(1, `rgba(${r0},${g0},${b0},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (p.ground === "hot") { ctx.fillStyle = "rgba(255,140,60,.12)"; ctx.fillRect(0, 0, W, H); }
}

function tree(ctx, x, y, mode, k, i) {
  const bend = mode === "bent" ? 26 : 0;
  ctx.strokeStyle = shade("#6b4a32", k); ctx.lineWidth = 14; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + bend * 0.3, y - 80, x + bend, y - 150); ctx.stroke();
  if (mode === "bare" || mode === "snowy") {
    ctx.lineWidth = 6;
    [[-50, -230], [40, -240], [-30, -270], [60, -200], [-70, -180]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.moveTo(x, y - 140); ctx.lineTo(x + dx, y + dy); ctx.stroke(); });
    if (mode === "snowy") { ctx.fillStyle = "#fff"; [[-50, -230], [40, -240], [-30, -270], [60, -200], [-70, -180]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.ellipse(x + dx, y + dy, 18, 8, 0, 0, TAU); ctx.fill(); }); }
    return;
  }
  const col = mode === "dusty" ? "#8fa060" : ["#3f9a4f", "#4caf5c", "#36894a", "#5bb86a"][i % 4];
  [[0, -200, 70], [-50, -170, 52], [50, -165, 55], [bend * 0.8, -240, 48]].forEach(([dx, dy, r]) => {
    ctx.beginPath(); ctx.arc(x + dx + bend * 0.7, y + dy, r, 0, TAU); fill(ctx, shade(col, k));
  });
  ctx.beginPath(); ctx.arc(x - 20 + bend * 0.7, y - 220, 22, 0, TAU); fill(ctx, "rgba(255,255,255,.12)");
}

function cloudsLayer(ctx, p, t) {
  for (let i = 0; i < (p.clouds || 0); i++) {
    const speed = 6 + rnd(i + 2) * 10, w = 160 + rnd(i + 4) * 180;
    const x = ((rnd(i) * (W + 400) + t * speed) % (W + 400)) - 200, y = 50 + rnd(i + 6) * 220;
    ctx.globalAlpha = 0.9; cloud(ctx, x, y, w, p.cloud, "rgba(0,0,0,.06)");
  }
  ctx.globalAlpha = 1;
}

/** 날씨 효과(비·눈·안개 등). 거리 배경과 "내 사진" 배경 위에 함께 쓴다 */
export function drawEffect(ctx, fx, t) {
  if (!fx || fx === "none") return;
  ctx.save();
  if (fx === "rain" || fx === "heavy" || fx === "storm") {
    const n = fx === "rain" ? 160 : 320, len = fx === "rain" ? 26 : 40, vx = fx === "rain" ? -120 : -260, vy = fx === "rain" ? 1100 : 1500;
    ctx.strokeStyle = fx === "rain" ? "rgba(220,235,255,.55)" : "rgba(210,225,245,.6)"; ctx.lineWidth = fx === "rain" ? 2 : 2.5; ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = ((rnd(i) * (W + 300) + t * vx) % (W + 300) + W + 300) % (W + 300) - 150;
      const y = ((rnd(i + 999) * H + t * vy * (0.8 + rnd(i + 5) * 0.4)) % (H + 60)) - 30;
      ctx.moveTo(x, y); ctx.lineTo(x + (vx / vy) * len, y + len);
    }
    ctx.stroke();
    // 땅에 튀는 물방울
    ctx.strokeStyle = "rgba(230,240,255,.45)"; ctx.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) {
      const ph = (t * 2 + rnd(i + 70)) % 1, x = rnd(i + 30) * W, y = 600 + rnd(i + 31) * 110;
      ctx.beginPath(); ctx.ellipse(x, y, 4 + ph * 16, 1.5 + ph * 4, 0, 0, TAU); ctx.globalAlpha = 1 - ph; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (fx === "storm") {
      const cyc = t % 5.2;
      if (cyc < 0.12 || (cyc > 0.22 && cyc < 0.3)) {
        ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "#fffbe0"; ctx.lineWidth = 5; ctx.beginPath();
        let x = 760 + rnd(Math.floor(t / 5.2)) * 300, y = 0; ctx.moveTo(x, y);
        for (let s = 0; s < 7; s++) { x += (rnd(s + Math.floor(t)) - 0.5) * 80; y += 60; ctx.lineTo(x, y); }
        ctx.stroke();
      } else { ctx.fillStyle = "rgba(10,15,30,.18)"; ctx.fillRect(0, 0, W, H); }
    }
  } else if (fx === "snow" || fx === "cold") {
    const n = fx === "snow" ? 170 : 45;
    ctx.fillStyle = "rgba(255,255,255,.92)";
    for (let i = 0; i < n; i++) {
      const r = 2 + rnd(i + 3) * 4.5, sp = 40 + r * 14;
      const x = ((rnd(i) * W + Math.sin(t * 0.8 + i) * 30 + t * -15) % W + W) % W;
      const y = ((rnd(i + 500) * H + t * sp) % (H + 20)) - 10;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    if (fx === "cold") {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.7);
      g.addColorStop(0, "rgba(200,230,255,0)"); g.addColorStop(1, "rgba(200,230,255,.55)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  } else if (fx === "fog") {
    ctx.fillStyle = "rgba(235,238,240,.42)"; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) {
      const y = 180 + i * 90, x = ((t * (12 + i * 5) + rnd(i) * W) % (W * 2)) - W;
      ctx.fillStyle = lin(ctx, x, 0, x + W * 1.4, 0, ["rgba(255,255,255,0)", "rgba(255,255,255,.4)", "rgba(255,255,255,0)"]);
      ctx.fillRect(x, y, W * 1.4, 110);
    }
  } else if (fx === "dust") {
    ctx.fillStyle = "rgba(190,150,80,.32)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(120,90,40,.45)";
    for (let i = 0; i < 150; i++) {
      const x = ((rnd(i) * W + t * (20 + rnd(i + 1) * 30)) % W), y = ((rnd(i + 300) * H + Math.sin(t + i) * 12) % H);
      ctx.beginPath(); ctx.arc(x, y, 1 + rnd(i + 7) * 2.2, 0, TAU); ctx.fill();
    }
  } else if (fx === "wind") {
    ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let i = 0; i < 14; i++) {
      const x = ((rnd(i) * W + t * 900) % (W + 400)) - 200, y = 80 + rnd(i + 4) * 560;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 80, y - 10, x + 160 + rnd(i) * 80, y); ctx.stroke();
    }
    for (let i = 0; i < 34; i++) {
      const x = ((rnd(i + 40) * W + t * (500 + rnd(i) * 300)) % (W + 100)) - 50;
      const y = ((rnd(i + 80) * H + t * 120 + Math.sin(t * 3 + i) * 40) % H);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 5 + i);
      ctx.beginPath(); ctx.ellipse(0, 0, 10, 5, 0, 0, TAU); fill(ctx, ["#e08a1e", "#d9534f", "#5bb86a", "#c9a227"][i % 4]); ctx.restore();
    }
  } else if (fx === "hot") {
    ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 3;
    for (let i = 0; i < 10; i++) {
      const y = 520 + i * 20;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, y + Math.sin(x * 0.03 + t * 4 + i) * 4);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255,170,80,${0.08 + Math.sin(t * 1.5) * 0.04})`; ctx.fillRect(0, 0, W, H);
  } else if (fx === "rainbow") {
    ctx.fillStyle = "rgba(255,255,255,.8)";
    for (let i = 0; i < 18; i++) {
      const ph = (t * 0.5 + rnd(i)) % 1, x = rnd(i + 9) * W, y = rnd(i + 19) * 420;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.8; flake(ctx, x, y, 5, "#fff");
    }
    ctx.globalAlpha = 1;
  } else if (fx === "partly" || fx === "cloudy" || fx === "sunny") {
    // 사진 위에서만 쓰는 약한 빛/그늘
    ctx.fillStyle = fx === "cloudy" ? "rgba(90,100,115,.18)" : "rgba(255,230,160,.10)"; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/** 날씨별 거리 배경(장면 3) */
export function drawStreet(ctx, id, t, cache) {
  const p = STREET[id] || STREET.sunny;
  layer(ctx, cache, `sky:${id}`, (c) => streetSky(c, p));
  cloudsLayer(ctx, p, t);
  layer(ctx, cache, `city:${id}`, (c) => streetCity(c, p, id));
  drawEffect(ctx, p.fx, t);
}

/** 학생이 고른 사진(거리 모습)을 화면에 꽉 차게 */
export function drawPhoto(ctx, img, effect, t) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (iw && ih) {
    const s = Math.max(W / iw, H / ih), dw = iw * s, dh = ih * s;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else { ctx.fillStyle = "#555"; ctx.fillRect(0, 0, W, H); }
  drawEffect(ctx, effect, t);
}

/** 영상 맨 앞(시작 화면)과 맨 끝(끝 화면) */
export function drawTitleCard(ctx, st, k, t) {
  const fc = st.forecast;
  ctx.fillStyle = lin(ctx, 0, 0, W, H, ["#0a2f6b", "#0071e3", "#45a9ff"]); ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 8; i++) {
    ctx.beginPath(); ctx.arc(((rnd(i) * W + t * (20 + i * 6)) % (W + 300)) - 150, rnd(i + 3) * H, 80 + rnd(i + 5) * 160, 0, TAU);
    fill(ctx, "rgba(255,255,255,.07)");
  }
  const e = 1 - Math.pow(1 - Math.min(1, k * 2.2), 3);
  ctx.save();
  ctx.globalAlpha = e;
  ctx.translate(0, (1 - e) * 40);
  drawIcon(ctx, fc.weather, W / 2, 220, 200, t);
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fitText(ctx, st.setup.news || "우리 반 뉴스", W / 2, 390, 1000, 92, 900, "center");
  ctx.fillStyle = "#ffe68a";
  fitText(ctx, "날씨 예보", W / 2, 480, 600, 52, 900, "center");
  ctx.fillStyle = "rgba(255,255,255,.85)";
  fitText(ctx, [fc.region, dateLabel(fc.date)].filter(Boolean).join(" · "), W / 2, 556, 900, 32, 700, "center");
  ctx.restore();
}

export function drawEndCard(ctx, st, k, t) {
  ctx.fillStyle = lin(ctx, 0, 0, W, H, ["#1d1d1f", "#0a2f6b"]); ctx.fillRect(0, 0, W, H);
  const e = Math.min(1, k * 2);
  ctx.save();
  ctx.globalAlpha = e;
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fitText(ctx, "함께한 사람들", W / 2, 110, 900, 56, 900, "center");
  // 다섯 역할(이름을 적은 사람만). 기자·시민은 인터뷰를 넣었을 때만
  const rows = [["기상캐스터", st.setup.caster]];
  if (st.interview.on) rows.push(["기자", st.interview.reporter], ["시민", st.interview.citizen]);
  rows.push(["카메라 감독", st.setup.camera], ["프롬프터", st.setup.prompter]);
  const shown = rows.filter(([, v]) => v);
  const gap = shown.length > 4 ? 72 : 84, y0 = 340 - ((shown.length - 1) * gap) / 2;
  shown.forEach(([role, name], i) => {
    const y = y0 + i * gap;
    ctx.fillStyle = "rgba(255,255,255,.6)"; fitText(ctx, role, W / 2 - 30, y, 300, 34, 700, "right");
    ctx.fillStyle = "#fff"; fitText(ctx, name, W / 2 + 10, y, 400, 44, 900, "left");
  });
  ctx.fillStyle = "#ffe68a";
  fitText(ctx, `${st.setup.news || "우리 반 뉴스"} 날씨 예보였습니다`, W / 2, 630, 1000, 36, 700, "center");
  ctx.restore();
  drawIcon(ctx, st.forecast.tweather || "sunny", 1180, 100, 90, t);
}

/** 고르기 단추에 넣을 작은 날씨 그림(하늘색 바탕 + 아이콘) */
export function drawIconTile(ctx, id, size) {
  const c = BOARD_BG[id] || BOARD_BG.sunny;
  ctx.clearRect(0, 0, size, size);
  rr(ctx, 0, 0, size, size, size * 0.22); ctx.fillStyle = lin(ctx, 0, 0, size, size, c); ctx.fill();
  drawIcon(ctx, id, size / 2, size / 2, size * 0.82, 0);
}

/** 정적인 그림: cache 가 있으면 한 번만 그려 두고 다시 쓰고, 없으면(작은 미리 보기) 바로 그린다(큰 그림판을 만들지 않음) */
export function layer(ctx, cache, key, paint) {
  if (!cache) { ctx.save(); paint(ctx); ctx.restore(); return; }
  ctx.drawImage(cached(cache, key, paint), 0, 0, W, H);
}

/** 정적인 그림은 한 번만 그려 둔다(태블릿 메모리를 아끼려고 최근 8장만 둔다) */
function cached(cache, key, paint) {
  let c = cache.get(key);
  if (c) { cache.delete(key); cache.set(key, c); }
  if (!c) {
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    // cache.scale: 화질에 맞춘 그림 크기(1080p 는 1.5배, 360p 는 0.5배). 크게 늘려 그려 흐려지지 않게
    const s = cache.scale || 1;
    c = document.createElement("canvas");
    c.width = Math.round(W * s); c.height = Math.round(H * s);
    const cx = c.getContext("2d");
    cx.scale(s, s);
    paint(cx);
    cache.set(key, c);
  }
  return c;
}
