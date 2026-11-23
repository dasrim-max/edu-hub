// 카메라·마이크와 배경 지우기(사람만 남기기).
// 배경 지우기는 MediaPipe 사람 분리 모델(selfie_segmenter)을 쓴다. 모델은 처음 한 번 인터넷에서 내려받고(약 250KB + 엔진),
// 영상은 기기 안에서만 처리한다(서버로 보내지 않음).
const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite";

export class Camera {
  constructor() {
    this.video = document.createElement("video");
    this.video.muted = true; this.video.playsInline = true; this.video.setAttribute("playsinline", "");
    this.video.className = "wc-hidden-media"; document.body.append(this.video);   // 일부 브라우저는 화면에 붙은 동영상만 그림이 잘 나온다
    this.stream = null; this.audio = null; this.facing = "user"; this.hasMic = false;
  }
  get ready() { return !!this.stream && this.video.readyState >= 2 && this.video.videoWidth > 0; }
  get mirrored() { return this.facing === "user"; }

  /** 카메라(+마이크)를 켠다. 마이크가 막혀도 카메라만으로 계속한다 */
  async open(facing = this.facing) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("no_media"), { kind: "no_media" });
    this.facing = facing;
    const video = { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    let stream;
    if (!this.audio) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: { echoCancellation: true, noiseSuppression: true } });
      } catch (e) {
        if (e?.name === "NotAllowedError" || e?.name === "NotFoundError" || e?.name === "NotReadableError" || e?.name === "OverconstrainedError") {
          stream = await navigator.mediaDevices.getUserMedia({ video }).catch((e2) => { throw tag(e2); });
        } else throw tag(e);
      }
      this.audio = stream.getAudioTracks()[0] || null;
      this.hasMic = !!this.audio;
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ video }).catch((e) => { throw tag(e); });
    }
    this.stopVideo();
    this.stream = new MediaStream(stream.getVideoTracks());
    this.video.srcObject = this.stream;
    await this.video.play().catch(() => {});
    await new Promise((ok) => { if (this.video.videoWidth) ok(); else this.video.addEventListener("loadeddata", ok, { once: true }); setTimeout(ok, 3000); });
    return this;
  }
  async flip() { return this.open(this.facing === "user" ? "environment" : "user"); }
  stopVideo() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; }
  close() { this.stopVideo(); this.audio?.stop(); this.audio = null; this.hasMic = false; }
}
// 브라우저 오류(DOMException)의 code 는 바꿀 수 없어서, 새 오류에 kind 로 종류를 담는다
const tag = (e) => {
  const n = e?.name;
  const kind = n === "NotAllowedError" || n === "SecurityError" ? "denied"
    : n === "NotFoundError" || n === "OverconstrainedError" ? "no_camera" : n === "NotReadableError" ? "busy" : "other";
  return Object.assign(new Error(e?.message || String(e)), { kind, cause: e });
};

/** 사람만 남기는 도구. person(video) 은 사람만 남은 캔버스를 돌려준다 */
export class Cutout {
  constructor() {
    this.seg = null; this.state = "off"; // off | loading | ready | error
    this.small = document.createElement("canvas");
    this.mask = document.createElement("canvas");
    this.out = document.createElement("canvas");
    this.prev = null; this.lastTs = 0; this.lastVideoTime = -1;
  }

  async load() {
    if (this.state === "ready" || this.state === "loading") return this.loading;
    this.state = "loading";
    this.loading = (async () => {
      try {
        const { FilesetResolver, ImageSegmenter } = await import(`${VISION}/vision_bundle.mjs`);
        const files = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
        const make = (delegate) => ImageSegmenter.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", outputCategoryMask: false, outputConfidenceMasks: true,
        });
        // 모델에 넣는 그림이 작아(256px) CPU 로도 충분히 빠르다. GPU 는 그래픽 카드에 따라 브라우저가 멈추는 일이 있어 쓰지 않는다
        this.seg = await make("CPU");
        this.state = "ready";
      } catch (e) {
        console.warn("cutout:", e?.message || e);
        this.state = "error";
      }
    })();
    return this.loading;
  }

  /** 사람만 남긴 그림(카메라와 같은 크기 캔버스). 준비가 안 됐으면 null */
  person(video) {
    if (this.state !== "ready" || !video.videoWidth) return null;
    const vw = video.videoWidth, vh = video.videoHeight;
    // 모델에는 작은 그림을 넣는다(빠름). 가장자리는 크게 늘릴 때 부드러워진다
    const sw = 256, sh = Math.max(64, Math.round((256 * vh) / vw));
    if (this.small.width !== sw || this.small.height !== sh) { this.small.width = sw; this.small.height = sh; this.prev = null; }
    if (video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const sc = this.small.getContext("2d", { willReadFrequently: true });
      sc.drawImage(video, 0, 0, sw, sh);
      const ts = Math.max(this.lastTs + 1, performance.now());
      this.lastTs = ts;
      try {
        this.seg.segmentForVideo(this.small, ts, (res) => {
          const m = res.confidenceMasks?.[0];
          if (!m) return;
          const data = m.getAsFloat32Array(), mw = m.width, mh = m.height;
          if (this.mask.width !== mw || this.mask.height !== mh) { this.mask.width = mw; this.mask.height = mh; this.prev = null; }
          const mc = this.mask.getContext("2d");
          const img = mc.createImageData(mw, mh), px = img.data;
          if (!this.prev || this.prev.length !== data.length) this.prev = new Float32Array(data.length);
          const prev = this.prev;
          for (let i = 0; i < data.length; i++) {
            // 가장자리를 또렷하게(0.3~0.75 사이를 부드럽게 잇기) + 앞 장면과 섞어 깜빡임을 줄인다
            let v = (data[i] - 0.3) / 0.45; v = v < 0 ? 0 : v > 1 ? 1 : v; v = v * v * (3 - 2 * v);
            v = prev[i] * 0.35 + v * 0.65; prev[i] = v;
            const j = i * 4; px[j] = px[j + 1] = px[j + 2] = 255; px[j + 3] = v * 255;
          }
          mc.putImageData(img, 0, 0);
          m.close?.();
        });
      } catch (e) { console.warn("segment:", e?.message || e); }
    }
    if (!this.mask.width) return null;
    if (this.out.width !== vw || this.out.height !== vh) { this.out.width = vw; this.out.height = vh; }
    const oc = this.out.getContext("2d");
    oc.globalCompositeOperation = "copy";
    oc.imageSmoothingEnabled = true; oc.imageSmoothingQuality = "high";
    oc.drawImage(this.mask, 0, 0, vw, vh);
    oc.globalCompositeOperation = "source-in";
    oc.drawImage(video, 0, 0, vw, vh);
    oc.globalCompositeOperation = "source-over";
    return this.out;
  }
}
