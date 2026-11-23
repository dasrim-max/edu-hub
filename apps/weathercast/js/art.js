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

/** 왼쪽 위 방송 이름 + 오른쪽 위 LIVE·날짜 */
export function drawBug(ctx, news, date) {
  const name = news || "우리 반 뉴스";
  ctx.save();
  ctx.font = font(900, 30);
  const w = Math.min(420, ctx.measureText(name).width) + 140;
  ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 4;
  rr(ctx, 32, 28, w, 58, 29); fill(ctx, "rgba(255,255,255,.94)");
  ctx.shadowColor = "transparent";
  rr(ctx, 38, 34, 92, 46, 23); fill(ctx, "#0071e3");
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fitText(ctx, "날씨", 84, 58, 80, 24, 900, "center");
  ctx.fillStyle = "#1d1d1f";
  fitText(ctx, name, 146, 59, w - 130, 30, 900, "left");
  // LIVE + 날짜
  const d = dateLabel(date);
  ctx.font = font(700, 22);
  const dw = d ? ctx.measureText(d).width + 32 : 0;
  const x2 = W - 32 - dw - 96;
  ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 4;
  rr(ctx, x2, 34, 88, 46, 23); fill(ctx, "#ff2d55");
  if (d) { rr(ctx, x2 + 96, 34, dw, 46, 23); fill(ctx, "rgba(0,0,0,.55)"); }
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(x2 + 20, 57, 6, 0, TAU); fill(ctx, "#fff");
  ctx.font = font(900, 22); ctx.textAlign = "left"; ctx.fillText("LIVE", x2 + 32, 58);
  if (d) { ctx.font = font(700, 22); ctx.textAlign = "center"; ctx.fillText(d, x2 + 96 + dw / 2, 58); }
  ctx.restore();
}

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

/** 화면 아래 가운데 자막(학생이 입력한 글) */
export function drawCaption(ctx, text) {
  const s = String(text || "").trim();
  if (!s) return;
  ctx.save();
  ctx.font = font(700, 34);
  const w = Math.min(W - 80, ctx.measureText(s).width + 64);
  rr(ctx, (W - w) / 2, 652, w, 56, 14); fill(ctx, "rgba(0,0,0,.72)");
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fitText(ctx, s, W / 2, 681, w - 40, 34, 700, "center", 18);
  ctx.restore();
}

/* ───────────────────────── 스튜디오 5가지 ───────────────────────── */

const STUDIO = {
  1: { wall: ["#0b2a5b", "#16509e", "#0b2a5b"], floor: ["#0b1f42", "#04101f"], glow: "#3fa2ff", desk: "#0e3a7a", deskTop: "#d9e6f5", screen: "#082246" },
  2: { wall: ["#ff9a6b", "#ffc18a", "#f7b2a6"], floor: ["#8a5a3c", "#5d3a25"], glow: "#ffd9a0", desk: null, screen: "#3b2430" },
  3: { wall: ["#2f8a68", "#59b98c", "#2f8a68"], floor: ["#e6efe6", "#bcd0bf"], glow: "#c7f5d6", desk: null, screen: "#103a2c" },
  4: { wall: ["#120c33", "#2a1d6b", "#120c33"], floor: ["#0f0a2a", "#05030f"], glow: "#b28dff", desk: "#2a1d6b", deskTop: "#e8e2ff", screen: "#0b0828" },
  5: { wall: ["#eef1f5", "#ffffff", "#e6eaf0"], floor: ["#dfe4ea", "#c4ccd6"], glow: "#0071e3", desk: null, screen: "#0f1c2e" },
};
const SCREEN = { x: 720, y: 120, w: 500, h: 300 };

function studioBack(ctx, id) {
  const p = STUDIO[id] || STUDIO[1];
  ctx.fillStyle = lin(ctx, 0, 0, W, 0, p.wall); ctx.fillRect(0, 0, W, H);
  const floorY = 540;
  if (id === 1) {
    // 도시 야경 창문 + 세로 조명
    ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.fillRect(60, 90, 1160, 360);
    for (let i = 0; i < 26; i++) {
      const bw = 30 + rnd(i) * 40, bh = 80 + rnd(i + 40) * 220, bx = 60 + i * 45;
      ctx.fillStyle = "rgba(4,16,40,.75)"; ctx.fillRect(bx, 450 - bh, bw, bh);
      ctx.fillStyle = "rgba(255,214,120,.55)";
      for (let k = 0; k < bh / 22; k++) for (let j = 0; j < 2; j++) if (rnd(i * 31 + k * 7 + j) > 0.55) ctx.fillRect(bx + 6 + j * (bw / 2), 450 - bh + 10 + k * 22, 6, 9);
    }
    for (let i = 0; i < 6; i++) { ctx.fillStyle = lin(ctx, 0, 60, 0, 540, ["rgba(63,162,255,0)", "rgba(63,162,255,.45)", "rgba(63,162,255,0)"]); ctx.fillRect(30 + i * 240, 60, 10, 480); }
  } else if (id === 2) {
    // 큰 둥근 창 + 노을 언덕 + 화분
    ctx.save(); ctx.beginPath(); ctx.arc(340, 300, 210, 0, TAU); ctx.clip();
    ctx.fillStyle = lin(ctx, 0, 90, 0, 510, ["#ff7a59", "#ffb36b", "#ffe1a1"]); ctx.fillRect(120, 80, 440, 440);
    ctx.beginPath(); ctx.arc(340, 360, 60, 0, TAU); fill(ctx, "#fff1c4");
    ctx.fillStyle = "#c2566b"; ctx.beginPath(); ctx.ellipse(250, 470, 260, 110, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#8e3b5e"; ctx.beginPath(); ctx.ellipse(470, 500, 260, 110, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.lineWidth = 18; ctx.strokeStyle = "#fff4ea"; ctx.beginPath(); ctx.arc(340, 300, 210, 0, TAU); ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = "rgba(255,255,255,.18)"; rr(ctx, 600 + i * 30, 80 + i * 10, 8, 440, 4); ctx.fill(); }
  } else if (id === 3) {
    // 육각 무늬 + 잎사귀
    ctx.strokeStyle = "rgba(255,255,255,.14)"; ctx.lineWidth = 3;
    for (let r = 0; r < 7; r++) for (let c = 0; c < 18; c++) {
      const x = c * 78 + (r % 2) * 39, y = 40 + r * 68;
      ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx.lineTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40); } ctx.closePath(); ctx.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const x = i < 7 ? 20 + rnd(i) * 160 : 1100 + rnd(i) * 170, y = 60 + rnd(i + 9) * 460;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rnd(i + 3) * TAU);
      ctx.beginPath(); ctx.ellipse(0, 0, 46, 18, 0, 0, TAU); fill(ctx, i % 2 ? "#1f6e4f" : "#86d39f"); ctx.restore();
    }
  } else if (id === 4) {
    // 별 + 지구본
    for (let i = 0; i < 140; i++) { ctx.beginPath(); ctx.arc(rnd(i) * W, rnd(i + 200) * 520, 0.8 + rnd(i + 400) * 2, 0, TAU); fill(ctx, `rgba(255,255,255,${0.3 + rnd(i + 600) * 0.6})`); }
    ctx.save(); ctx.translate(320, 300); ctx.beginPath(); ctx.arc(0, 0, 190, 0, TAU);
    const g = ctx.createRadialGradient(-60, -60, 20, 0, 0, 190); g.addColorStop(0, "#5a8bff"); g.addColorStop(1, "#1a2f86"); fill(ctx, g);
    ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 2;
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.ellipse(0, k * 60, Math.sqrt(190 * 190 - (k * 60) ** 2), 14, 0, 0, TAU); ctx.stroke(); }
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(0, 0, 190 * Math.cos(k * Math.PI / 8 + 0.2), 190, 0, 0, TAU); ctx.stroke(); }
    ctx.restore();
  } else if (id === 5) {
    // 하얀 벽 + 파란 선 + 비디오 월 격자
    ctx.fillStyle = "#0071e3"; ctx.fillRect(0, 470, W, 8);
    ctx.fillStyle = "rgba(0,113,227,.25)"; ctx.fillRect(0, 486, W, 4);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { rr(ctx, 70 + c * 150, 110 + r * 112, 138, 100, 10); fill(ctx, `rgba(15,28,46,${0.08 + ((r + c) % 3) * 0.04})`); }
  }
  // 바닥 + 반사
  ctx.fillStyle = lin(ctx, 0, floorY, 0, H, (STUDIO[id] || STUDIO[1]).floor); ctx.fillRect(0, floorY, W, H - floorY);
  ctx.fillStyle = lin(ctx, 0, floorY, 0, floorY + 40, ["rgba(255,255,255,.18)", "rgba(255,255,255,0)"]); ctx.fillRect(0, floorY, W, 40);
  ctx.strokeStyle = "rgba(255,255,255,.08)"; ctx.lineWidth = 2;
  for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 40, floorY); ctx.lineTo(W / 2 + i * 160, H); ctx.stroke(); }
  // 화면 틀
  const s = SCREEN;
  ctx.save(); ctx.shadowColor = (STUDIO[id] || STUDIO[1]).glow; ctx.shadowBlur = 40;
  rr(ctx, s.x - 10, s.y - 10, s.w + 20, s.h + 20, 22); fill(ctx, "#111");
  ctx.restore();
  ctx.fillStyle = "#222"; ctx.fillRect(s.x + s.w / 2 - 8, s.y + s.h + 10, 16, floorY - s.y - s.h - 10);
}

/** 스튜디오 화면 속 내용: 지역·날씨 아이콘·기온 */
function studioScreen(ctx, id, fc, t) {
  const s = SCREEN, p = STUDIO[id] || STUDIO[1];
  ctx.save();
  rr(ctx, s.x, s.y, s.w, s.h, 14); ctx.clip();
  ctx.fillStyle = lin(ctx, s.x, s.y, s.x, s.y + s.h, [p.screen, "#1b3a6b"]); ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.fillStyle = "rgba(255,255,255,.06)";
  for (let i = 0; i < 6; i++) ctx.fillRect(s.x, s.y + i * 52 + ((t * 20) % 52), s.w, 2);
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fitText(ctx, fc.region ? `${fc.region} 오늘의 날씨` : "오늘의 날씨", s.x + s.w / 2, s.y + 46, s.w - 60, 32, 900, "center");
  drawIcon(ctx, fc.weather, s.x + 140, s.y + 180, 170, t);
  const tt = tempText(fc.tmin, fc.tmax);
  fitText(ctx, weatherLabel(fc.weather), s.x + 360, s.y + (tt ? 150 : 180), 230, 50, 900, "center");
  if (tt) fitText(ctx, tt, s.x + 360, s.y + 220, 230, 40, 700, "center");
  ctx.restore();
}
function studioFront(ctx, id) {
  const p = STUDIO[id] || STUDIO[1];
  if (!p.desk) return;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 30;
  rr(ctx, 120, 600, 620, 140, 20); fill(ctx, p.desk);
  ctx.restore();
  rr(ctx, 110, 590, 640, 24, 12); fill(ctx, p.deskTop);
  ctx.fillStyle = lin(ctx, 120, 0, 740, 0, ["rgba(255,255,255,0)", "rgba(255,255,255,.22)", "rgba(255,255,255,0)"]); ctx.fillRect(140, 640, 580, 6);
}
const tempText = (a, b) => (a !== "" && b !== "" ? `${a}° / ${b}°` : a !== "" ? `최저 ${a}°` : b !== "" ? `최고 ${b}°` : "");

/* ───────────────────────── 날씨 정보 화면 ───────────────────────── */

const BOARD_BG = {
  sunny: ["#2c8cf0", "#6fc0ff"], partly: ["#3a8fdc", "#88c6f0"], cloudy: ["#5d6f82", "#93a3b4"], rain: ["#3d5470", "#6d84a0"],
  heavy: ["#2a3a50", "#506682"], storm: ["#1d2236", "#3c4566"], snow: ["#6d8fb8", "#b4cbe6"], fog: ["#8796a5", "#c1cad3"],
  dust: ["#8f7442", "#c7a96f"], wind: ["#2f7fb8", "#7cc0e6"], hot: ["#e8632b", "#ffb15c"], cold: ["#2d6cc0", "#8cc4f2"], rainbow: ["#3592e0", "#8fd0ff"],
};
export const DUST_COLOR = { "좋음": "#2f7de1", "보통": "#2fa35a", "나쁨": "#e08a1e", "매우 나쁨": "#e0393b" };

function glassCard(ctx, x, y, w, h, r = 22) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.18)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  rr(ctx, x, y, w, h, r); fill(ctx, "rgba(255,255,255,.2)");
  ctx.restore();
  rr(ctx, x, y, w, h, r); ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1.5; ctx.stroke();
}
function smallCard(ctx, x, y, w, h, title, value, color, draw) {
  glassCard(ctx, x, y, w, h, 20);
  ctx.fillStyle = "rgba(255,255,255,.88)"; ctx.textBaseline = "middle";
  fitText(ctx, title, x + w / 2, y + 28, w - 20, 22, 700, "center");
  draw(x + w / 2, y + h / 2 + 4);
  ctx.fillStyle = color || "#fff";
  fitText(ctx, value, x + w / 2, y + h - 30, w - 20, 32, 900, "center");
}

function boardBack(ctx, fc) {
  const c = BOARD_BG[fc.weather] || BOARD_BG.sunny;
  ctx.fillStyle = lin(ctx, 0, 0, W, H, c); ctx.fillRect(0, 0, W, H);
  // 부드러운 큰 원 무늬
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(rnd(i) * W, rnd(i + 7) * H, 120 + rnd(i + 3) * 220, 0, TAU); fill(ctx, `rgba(255,255,255,${0.04 + rnd(i + 11) * 0.05})`); }
  // 바닥 빛
  ctx.fillStyle = lin(ctx, 0, 560, 0, H, ["rgba(0,0,0,0)", "rgba(0,0,0,.25)"]); ctx.fillRect(0, 560, W, 160);
}

/** 날씨 정보 화면(장면 2). 사람은 왼쪽, 자료는 오른쪽 */
export function drawBoard(ctx, fc, t, cache) {
  const key = `board:${fc.weather}`;
  layer(ctx, cache, key, (c) => boardBack(c, fc));
  const X = 500, Y = 106;
  ctx.save();
  ctx.textBaseline = "middle";
  // 제목 줄
  glassCard(ctx, X, Y, 740, 72, 36);
  ctx.fillStyle = "#fff";
  fitText(ctx, `${fc.region || "우리 동네"} 오늘의 날씨`, X + 32, Y + 37, 440, 34, 900);
  ctx.fillStyle = "rgba(255,255,255,.9)";
  fitText(ctx, dateLabel(fc.date), X + 708, Y + 37, 220, 26, 700, "right");
  // 큰 카드: 아이콘 + 날씨 + 기온
  const by = Y + 92;
  glassCard(ctx, X, by, 360, 300, 26);
  drawIcon(ctx, fc.weather, X + 180, by + 92, 150, t);
  ctx.fillStyle = "#fff";
  fitText(ctx, weatherLabel(fc.weather), X + 180, by + 200, 320, 44, 900, "center");
  const hasT = fc.tmin !== "" || fc.tmax !== "";
  if (hasT) {
    ctx.font = font(900, 40);
    const a = fc.tmin !== "" ? `${fc.tmin}°` : "-", b = fc.tmax !== "" ? `${fc.tmax}°` : "-";
    const wa = ctx.measureText(a).width, wb = ctx.measureText(b).width, gap = 34;
    const x0 = X + 180 - (wa + wb + gap) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = "#bfe0ff"; ctx.fillText(a, x0, by + 262);
    ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = font(700, 32); ctx.fillText("/", x0 + wa + 8, by + 262);
    ctx.fillStyle = "#ffd0c4"; ctx.font = font(900, 40); ctx.fillText(b, x0 + wa + gap, by + 262);
  }
  // 작은 카드 4개
  const sx = X + 380, sw = 170, sh = 140;
  smallCard(ctx, sx, by, sw, sh, "비 올 확률", fc.rain !== "" ? `${fc.rain}%` : "-", "#fff", (x, y) => drops(ctx, x, y - 22, 90, 3, t, "#d6ecff"));
  smallCard(ctx, sx + sw + 20, by, sw, sh, "미세먼지", fc.dust, "#fff", (x, y) => {
    ctx.beginPath(); ctx.arc(x, y - 6, 22, 0, TAU); fill(ctx, DUST_COLOR[fc.dust] || "#2fa35a");
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 6, 22, 0, TAU); ctx.stroke();
  });
  smallCard(ctx, sx, by + sh + 20, sw, sh, "바람", fc.wind, "#fff", (x, y) => windLines(ctx, x, y - 6, 70, fc.wind === "강함" ? t * 3 : t));
  smallCard(ctx, sx + sw + 20, by + sh + 20, sw, sh, "습도", fc.humid !== "" ? `${fc.humid}%` : "-", "#fff", (x, y) => {
    ctx.beginPath(); ctx.moveTo(x, y - 34); ctx.bezierCurveTo(x + 24, y - 4, x + 20, y + 16, x, y + 16); ctx.bezierCurveTo(x - 20, y + 16, x - 24, y - 4, x, y - 34); fill(ctx, "#d6ecff");
  });
  // 아래 줄: 내일 + 생활 정보
  const ty = by + 320;
  glassCard(ctx, X, ty, 360, 100, 24);
  ctx.fillStyle = "rgba(255,255,255,.9)"; fitText(ctx, "내일", X + 28, ty + 50, 80, 28, 900);
  drawIcon(ctx, fc.tweather, X + 140, ty + 50, 78, t);
  ctx.fillStyle = "#fff"; fitText(ctx, weatherLabel(fc.tweather), X + 254, ty + 34, 180, 26, 900, "center");
  const t2 = tempText(fc.ttmin, fc.ttmax);
  if (t2) { ctx.fillStyle = "rgba(255,255,255,.9)"; fitText(ctx, t2, X + 254, ty + 70, 180, 24, 700, "center"); }
  glassCard(ctx, X + 380, ty, 360, 100, 24);
  ctx.fillStyle = "#ffe68a"; fitText(ctx, "생활 정보", X + 404, ty + 24, 200, 20, 900);
  ctx.fillStyle = "#fff"; wrapText(ctx, fc.tip || "날씨에 맞게 옷차림을 준비해요", X + 404, ty + 64, 316, 22, 2);
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxW, size, lines) {
  ctx.font = font(700, size); ctx.textAlign = "left";
  const chars = [...String(text)];
  const out = []; let cur = "";
  for (const ch of chars) {
    if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch.trimStart(); if (out.length === lines) break; }
    else cur += ch;
  }
  if (out.length < lines && cur) out.push(cur);
  if (out.length === lines && chars.join("") !== out.join("")) {
    let last = out[lines - 1];
    while (last && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
    out[lines - 1] = last + (out.join("").length < chars.length ? "…" : "");
  }
  const lh = size * 1.3, y0 = y - ((out.length - 1) * lh) / 2;
  out.forEach((l, i) => ctx.fillText(l, x, y0 + i * lh));
}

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
const HORIZON = 470;

function streetSky(ctx, p) {
  ctx.fillStyle = lin(ctx, 0, 0, 0, HORIZON, p.sky); ctx.fillRect(0, 0, W, HORIZON + 10);
  if (p.sun) {
    const r = p.bigSun ? 90 : 52, x = p.bigSun ? 980 : 1040, y = p.bigSun ? 130 : 110;
    const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * (p.bigSun ? 3.4 : 2.4));
    g.addColorStop(0, "rgba(255,240,180,.7)"); g.addColorStop(1, "rgba(255,240,180,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, HORIZON);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fill(ctx, p.sun);
  }
  if (p.rainbow) {
    ["#ff5a5a", "#ffb03a", "#ffe14d", "#4cd07d", "#3fa2ff", "#8a63ff"].forEach((c, i) => {
      ctx.beginPath(); ctx.arc(640, 520, 430 - i * 16, Math.PI, 0); ctx.strokeStyle = c; ctx.globalAlpha = 0.55; ctx.lineWidth = 16; ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }
}

function building(ctx, x, y, w, h, color, win, i, lit) {
  ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(x, y, 6, h);
  const cols = Math.max(2, Math.floor(w / 34)), rows = Math.floor((h - 30) / 40);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const wx = x + 12 + c * ((w - 24) / cols), wy = y + 18 + r * 40;
    ctx.fillStyle = lit && rnd(i * 97 + r * 13 + c) > 0.6 ? "#ffe08a" : win;
    ctx.fillRect(wx, wy, (w - 24) / cols - 10, 24);
  }
}

function streetCity(ctx, p, id) {
  const k = p.tone, lit = p.tone < 0.75;
  // 먼 건물(흐릿하게)
  for (let i = 0; i < 22; i++) {
    const bw = 50 + rnd(i + 3) * 70, bh = 90 + rnd(i + 50) * 170, bx = i * 60 - 20;
    ctx.fillStyle = shade("#9fb2c6", k * 0.95); ctx.globalAlpha = 0.65; ctx.fillRect(bx, HORIZON - bh - 20, bw, bh + 20); ctx.globalAlpha = 1;
  }
  // 가게 줄
  const shops = [["#e9d5b9", "#d9534f"], ["#cfe0e8", "#2f7de1"], ["#f1e6d0", "#2fa35a"], ["#e3d3e8", "#8a63ff"], ["#f3dccb", "#e08a1e"], ["#d6e4d4", "#d9534f"], ["#e8e1d2", "#2f7de1"]];
  for (let i = 0; i < 7; i++) {
    const [wall, awn] = shops[i], x = 200 + i * 128, h = 170 + rnd(i + 70) * 120, y = HORIZON - h;
    building(ctx, x, y, 128, h, shade(wall, k), shade("#7d93a8", k), i + 20, lit);
    ctx.fillStyle = shade(awn, k); ctx.fillRect(x + 6, HORIZON - 70, 116, 22);
    ctx.fillStyle = "rgba(255,255,255,.55)"; for (let s = 0; s < 6; s++) ctx.fillRect(x + 10 + s * 20, HORIZON - 70, 10, 22);
    ctx.fillStyle = shade("#3c4a57", k); ctx.fillRect(x + 18, HORIZON - 46, 92, 46);
    ctx.fillStyle = lit ? "rgba(255,220,140,.55)" : "rgba(180,215,240,.5)"; ctx.fillRect(x + 22, HORIZON - 42, 84, 38);
  }
  // 양쪽 큰 건물
  building(ctx, -10, 40, 220, HORIZON - 40, shade("#b9a38c", k), shade("#5d7186", k), 1, lit);
  building(ctx, 1090, 70, 210, HORIZON - 70, shade("#a9b8c8", k), shade("#566a80", k), 2, lit);
  // 인도 + 차도 + 횡단보도
  ctx.fillStyle = shade("#c9c4bb", k); ctx.fillRect(0, HORIZON, W, 90);
  ctx.strokeStyle = "rgba(0,0,0,.08)"; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.moveTo(i * 52, HORIZON); ctx.lineTo(i * 52 - 20, HORIZON + 90); ctx.stroke(); }
  ctx.fillStyle = shade("#8d8a85", k); ctx.fillRect(0, HORIZON + 86, W, 8);
  ctx.fillStyle = shade("#4a4e55", k); ctx.fillRect(0, HORIZON + 94, W, H - HORIZON - 94);
  ctx.fillStyle = "rgba(255,255,255,.8)";
  for (let i = 0; i < 9; i++) ctx.fillRect(380 + i * 60, HORIZON + 110, 34, 120);
  // 나무·가로등
  [120, 520, 900, 1210].forEach((x, i) => tree(ctx, x, HORIZON + 40, p.tree, k, i));
  [330, 1030].forEach((x) => {
    ctx.fillStyle = shade("#3a3f46", k); ctx.fillRect(x - 5, HORIZON - 190, 10, 240);
    ctx.fillRect(x - 5, HORIZON - 190, 50, 9);
    ctx.beginPath(); ctx.arc(x + 46, HORIZON - 176, 13, 0, TAU); fill(ctx, lit ? "#ffe08a" : shade("#f3f0e6", k));
  });
  // 땅 상태
  if (p.ground === "wet" || p.ground === "ice") {
    ctx.fillStyle = p.ground === "ice" ? "rgba(220,240,255,.35)" : "rgba(160,190,220,.22)";
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(100 + rnd(i + 5) * 1080, HORIZON + 140 + rnd(i + 8) * 90, 60 + rnd(i) * 80, 10 + rnd(i + 1) * 8, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = lin(ctx, 0, HORIZON + 94, 0, H, ["rgba(255,255,255,.15)", "rgba(255,255,255,0)"]); ctx.fillRect(0, HORIZON + 94, W, H);
  }
  if (p.ground === "snow") {
    ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fillRect(0, HORIZON, W, 92);
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(0, HORIZON + 94, W, H);
    for (let i = 0; i < 7; i++) { rr(ctx, 200 + i * 128, HORIZON - 76, 128, 10, 5); fill(ctx, "#ffffff"); }
    rr(ctx, -10, 34, 220, 14, 7); fill(ctx, "#fff"); rr(ctx, 1090, 64, 210, 14, 7); fill(ctx, "#fff");
  }
  if (p.ground === "hot") {
    ctx.fillStyle = "rgba(255,140,60,.12)"; ctx.fillRect(0, 0, W, H);
  }
  if (id === "cold") { ctx.fillStyle = "rgba(200,230,255,.18)"; ctx.fillRect(0, 0, W, H); }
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

/* ───────────────────────── 스튜디오 그리기(겉) ───────────────────────── */

export function drawStudio(ctx, id, fc, t, cache) {
  layer(ctx, cache, `studio:${id}`, (c) => studioBack(c, id));
  studioScreen(ctx, id, fc, t);
}
export const drawStudioFront = studioFront;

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
  fitText(ctx, "함께한 사람들", W / 2, 150, 900, 56, 900, "center");
  const rows = [["기상캐스터", st.setup.caster]];
  if (st.interview.on) rows.push(["기자", st.interview.reporter], ["시민", st.interview.citizen]);
  rows.filter(([, v]) => v).forEach(([role, name], i) => {
    const y = 270 + i * 90;
    ctx.fillStyle = "rgba(255,255,255,.6)"; fitText(ctx, role, W / 2 - 30, y, 300, 34, 700, "right");
    ctx.fillStyle = "#fff"; fitText(ctx, name, W / 2 + 10, y, 400, 44, 900, "left");
  });
  ctx.fillStyle = "#ffe68a";
  fitText(ctx, `${st.setup.news || "우리 반 뉴스"} 날씨 예보였습니다`, W / 2, 600, 1000, 36, 700, "center");
  ctx.restore();
  drawIcon(ctx, st.forecast.tweather || "sunny", 1180, 620, 90, t);
}

/** 고르기 단추에 넣을 작은 날씨 그림(하늘색 바탕 + 아이콘) */
export function drawIconTile(ctx, id, size) {
  const c = BOARD_BG[id] || BOARD_BG.sunny;
  ctx.clearRect(0, 0, size, size);
  rr(ctx, 0, 0, size, size, size * 0.22); ctx.fillStyle = lin(ctx, 0, 0, size, size, c); ctx.fill();
  drawIcon(ctx, id, size / 2, size / 2, size * 0.82, 0);
}

/** 정적인 그림: cache 가 있으면 한 번만 그려 두고 다시 쓰고, 없으면(작은 미리 보기) 바로 그린다(큰 그림판을 만들지 않음) */
function layer(ctx, cache, key, paint) {
  if (!cache) { ctx.save(); paint(ctx); ctx.restore(); return; }
  ctx.drawImage(cached(cache, key, paint), 0, 0, W, H);
}

/** 정적인 그림은 한 번만 그려 둔다(태블릿 메모리를 아끼려고 최근 8장만 둔다) */
function cached(cache, key, paint) {
  let c = cache.get(key);
  if (c) { cache.delete(key); cache.set(key, c); }
  if (!c) {
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    c = document.createElement("canvas");
    c.width = W; c.height = H;
    paint(c.getContext("2d"));
    cache.set(key, c);
  }
  return c;
}
