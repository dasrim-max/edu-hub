// 무대: 배경 + 사람(카메라) + 방송 자막을 한 캔버스(화질에 따라 640×360~1920×1080)에 그린다. 녹화는 이 캔버스를 그대로 찍는다.
import { W, H, rr, drawStreet, drawPhoto, drawLowerThird, drawCaption, CAPTION_Y, font, fitText } from "./art.js";
import { drawNewsroom, drawForecast, logo, liveTag } from "./broadcast.js";

const POS = { left: 0.27, center: 0.5, right: 0.73 };
// 카메라 화면 높이 ÷ 영상 높이. 보통(1)은 카메라 화면이 영상 위아래에 꼭 맞고, 크게는 아래쪽이 화면 밖으로 나간다
const SIZE = { sm: 0.8, md: 1, lg: 1.18 };
const HEADROOM = 40;   // 머리 위 여유(카메라 화면 맨 위에 머리가 붙어 찍혀도 영상 위 끝에 닿지 않게)
// 미리 보기(날씨 자료·시민 인터뷰 화면) 크기. 촬영 화면·장면 녹화 크기는 화질(setHeight)을 따른다
export const OUT_W = 960, OUT_H = 540;

export class Stage {
  /** @param {HTMLCanvasElement} canvas  @param {() => object} getState  @param {{camera, cutout}} cam */
  constructor(canvas, getState, cam) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.getState = getState; this.cam = cam;
    this.scene = "studio"; this.photos = {}; this.cache = new Map();
    this.t0 = performance.now(); this.raf = 0; this.onFrame = null;
    this.capT0 = this.t0;   // 자막이 처음부터 흐르기 시작한 때(녹화 시작·자막 고침 때 다시 맞춘다)
    this.setHeight(540);
  }
  /** 자막을 처음부터 다시 흐르게 한다 */
  restartCaption() { this.capT0 = performance.now(); }
  /** 촬영 화면·장면 녹화 크기(세로 화소 360/720/1080, 16:9). 그림은 1280×720 좌표로 그리고 이 크기에 맞춰 그린다 */
  setHeight(h) {
    const w = Math.round((h * 16) / 9);
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w; this.canvas.height = h;
    this.cache = new Map(); this.cache.scale = h / H;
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
    const now = performance.now(), st = this.getState(), ctx = this.ctx, t = (now - this.t0) / 1000;
    ctx.setTransform(this.canvas.width / W, 0, 0, this.canvas.height / H, 0, 0);
    drawScene(ctx, this.scene, st, t, this.cache, this.photos, (c) => this.drawPerson(c, st), (now - this.capT0) / 1000, (c) => this.drawCameraBg(c));
  }

  /** 배경 미사용: 카메라로 찍는 화면을 영상 화면 가득(가운데 맞춰 자름) 뒷배경으로 */
  drawCameraBg(ctx) {
    const { camera } = this.cam, v = camera.video;
    if (!camera.ready || !v.videoWidth) { ctx.fillStyle = "#1c1c1e"; ctx.fillRect(0, 0, W, H); return; }
    const s = Math.max(W / v.videoWidth, H / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s;
    ctx.save();
    if (camera.mirrored) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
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
      // 카메라 화면의 맨 위가 영상 화면 안(0 이상)에 오게 해서 머리가 잘리지 않게 한다. 아래는 화면 밖으로 나가도 된다
      const dh = H * (SIZE[look.size] ?? 1), dw = dh * a;
      const x = cx - dw / 2, y = Math.max(HEADROOM, H - dh);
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

/** 한 장면을 그린다. photos = { studio, board, interview } 학생이 고른 배경 사진(없으면 null), person(ctx) = 사람 그리기
 *  camBg(ctx) = 카메라 화면을 뒷배경으로 그리기(촬영 화면만). 장면의 '배경 미사용'이면 꾸민 배경·사람 대신 카메라 화면이 뒷배경
 *  (스튜디오 데스크·날씨 표·이름표·자막은 그대로 위에) */
export function drawScene(ctx, scene, st, t, cache, photos, person, capT = t, camBg = null) {   // capT: 자막 시간(처음부터 흐른 초)
  const fc = st.forecast, ph = photos || {};
  const useBg = !camBg || st.look[scene]?.bg !== false;
  if (!useBg) person = () => {};
  // 자막이 아래에 있으면 이름표를 자막 띠 위로 올린다(겹치지 않게)
  const capText = st.captions[scene], capLow = !!String(capText || "").trim() && st.captionPos === "bottom";
  const ltY = capLow ? CAPTION_Y.bottom - 120 : 540;
  const caption = () => drawCaption(ctx, capText, capT, st.captionPos, st.captionMode, st.captionTag);
  if (scene === "studio") {
    drawNewsroom(ctx, st.setup.studio, st, person, cache, !useBg ? camBg : st.setup.bg === "photo" ? ph.studio : null);
    drawLowerThird(ctx, "기상캐스터", st.setup.caster, "#0071e3", ltY);
    caption();
  } else if (scene === "board") {
    drawForecast(ctx, st, t, person, cache, !useBg ? camBg : fc.bg === "photo" ? ph.board : null, capLow);
    drawLowerThird(ctx, "기상캐스터", st.setup.caster, "#0a84ff", ltY, "right");
    caption();
  } else {
    const iv = st.interview, photo = ph.interview;
    if (!useBg) camBg(ctx);
    else if (iv.bg === "photo" && photo) drawPhoto(ctx, photo, iv.effect, t);
    else drawStreet(ctx, iv.bg === "auto" || iv.bg === "photo" ? fc.weather : iv.bg, t, cache);
    person(ctx);
    liveTag(ctx, "");
    logo(ctx, st.setup.news);
    if (iv.reporter) reporterTag(ctx, iv.reporter);
    drawLowerThird(ctx, "시민 인터뷰", iv.citizen, "#ff2d55", ltY);
    caption();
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
