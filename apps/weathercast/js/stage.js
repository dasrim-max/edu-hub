// 무대: 배경 + 사람(카메라) + 방송 자막을 한 캔버스(1280×720)에 그린다. 녹화는 이 캔버스를 그대로 찍는다.
import { W, H, rr, drawStudio, drawStudioFront, drawBoard, drawStreet, drawPhoto, drawBug, drawLowerThird, drawCaption, font, fitText } from "./art.js";

const POS = { left: 0.27, center: 0.5, right: 0.73 };
const SIZE = { sm: 0.78, md: 0.95, lg: 1.12 };
// 촬영 화면·장면 녹화 크기. 그림은 1280×720 좌표로 그리고 이 크기로 줄여 그린다(패들렛 재생 창에는 충분, 태블릿 부담은 줄어듦)
export const OUT_W = 960, OUT_H = 540;

export class Stage {
  /** @param {HTMLCanvasElement} canvas  @param {() => object} getState  @param {{camera, cutout}} cam */
  constructor(canvas, getState, cam) {
    this.canvas = canvas; canvas.width = OUT_W; canvas.height = OUT_H;
    this.ctx = canvas.getContext("2d");
    this.getState = getState; this.cam = cam;
    this.scene = "studio"; this.photo = null; this.cache = new Map();
    this.t0 = performance.now(); this.raf = 0; this.onFrame = null;
  }
  start() {
    if (this.raf) return;
    const tick = () => { this.raf = requestAnimationFrame(tick); this.draw(); this.onFrame?.(); };
    this.raf = requestAnimationFrame(tick);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  /** 정적 그림(스튜디오·거리)을 다시 그리게 한다 */
  reset() { this.cache.clear(); }

  draw() {
    const st = this.getState(), ctx = this.ctx, t = (performance.now() - this.t0) / 1000;
    ctx.setTransform(OUT_W / W, 0, 0, OUT_H / H, 0, 0);
    drawScene(ctx, this.scene, st, t, this.cache, this.photo, (c) => this.drawPerson(c, st));
  }

  drawPerson(ctx, st) {
    const { camera, cutout } = this.cam;
    if (!camera.ready) return;
    const v = camera.video, a = v.videoWidth / v.videoHeight;
    const look = st.look[this.scene] || st.look.studio;
    const cx = W * (POS[look.pos] ?? 0.5);
    const person = st.cutout ? cutout.person(v) : null;
    ctx.save();
    if (person) {
      const dh = H * (SIZE[look.size] ?? 0.95), dw = dh * a;
      const x = cx - dw / 2, y = H - dh * 0.97;
      if (camera.mirrored) { ctx.translate(cx * 2, 0); ctx.scale(-1, 1); }
      ctx.drawImage(person, x, y, dw, dh);
    } else {
      // 배경 지우기를 쓰지 않을 때: 카메라 화면을 둥근 창으로
      const bw = 470 * (SIZE[look.size] ?? 0.95), bh = bw / a, x = Math.max(16, Math.min(W - bw - 16, cx - bw / 2)), y = Math.max(100, 620 - bh);
      ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 24;
      rr(ctx, x - 6, y - 6, bw + 12, bh + 12, 26); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.shadowColor = "transparent";
      rr(ctx, x, y, bw, bh, 20); ctx.clip();
      if (camera.mirrored) { ctx.translate(x * 2 + bw, 0); ctx.scale(-1, 1); }
      ctx.drawImage(v, x, y, bw, bh);
    }
    ctx.restore();
  }
}

/** 한 장면을 그린다. person(ctx) 는 사람을 그리는 함수 */
export function drawScene(ctx, scene, st, t, cache, photo, person) {
  const fc = st.forecast;
  if (scene === "studio") {
    drawStudio(ctx, st.setup.studio, fc, t, cache);
    person(ctx);
    drawStudioFront(ctx, st.setup.studio);
    drawBug(ctx, st.setup.news, fc.date);
    drawLowerThird(ctx, "기상캐스터", st.setup.caster, "#0071e3");
    drawCaption(ctx, st.captions.studio);
  } else if (scene === "board") {
    drawBoard(ctx, fc, t, cache);
    person(ctx);
    drawBug(ctx, st.setup.news, fc.date);
    drawLowerThird(ctx, "기상캐스터", st.setup.caster, "#248a3d");
    drawCaption(ctx, st.captions.board);
  } else {
    const iv = st.interview;
    if (iv.bg === "photo" && photo) drawPhoto(ctx, photo, iv.effect, t);
    else drawStreet(ctx, iv.bg === "auto" || iv.bg === "photo" ? fc.weather : iv.bg, t, cache);
    person(ctx);
    drawBug(ctx, st.setup.news, fc.date);
    if (iv.reporter) reporterTag(ctx, iv.reporter);
    drawLowerThird(ctx, "시민 인터뷰", iv.citizen, "#ff2d55");
    drawCaption(ctx, st.captions.interview);
  }
}

function reporterTag(ctx, name) {
  ctx.save();
  const text = `현장 연결 · ${name} 기자`;
  ctx.font = font(700, 24);
  const w = Math.min(520, ctx.measureText(text).width + 40);
  rr(ctx, 32, 98, w, 44, 22); ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fitText(ctx, text, 52, 121, w - 40, 24, 700);
  ctx.restore();
}
