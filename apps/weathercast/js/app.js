// 기상캐스터 스튜디오 화면 흐름: 1 방송 준비 → 2 날씨 자료 → 3 시민 인터뷰 → 4 촬영 → 5 완성(합치기·저장).
// 학생·교사가 입력한 글은 캔버스 그림과 textContent 로만 쓴다(innerHTML 사용 안 함).
import { WEATHERS, STUDIOS, SCENES, MAX_CLIP_SEC, defaultState, cleanState, weatherLabel, fileName, baseName, cleanFileName, qualityOf } from "./data.js";
import { W, H, drawStreet, drawIconTile, drawTitleCard } from "./art.js";
import { drawNewsroom } from "./broadcast.js";
import { Camera, Cutout } from "./camera.js";
import { Stage, drawScene, OUT_W, OUT_H } from "./stage.js";
import { ClipRecorder, mergeClips, canRecord, extOf, codecText, canShareFile, shareFile, downloadFile, sizeText, timeText } from "./record.js";
import { loadDraft, saveDraft, clearDraft, putFile, getFile, clearFiles } from "./store.js";
import { begin, end, leftovers, avoid, addAvoid, clearAvoid, clearAvoidCutout } from "./guard.js";
import { ask, openModal } from "/shared/dialog.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const toast = (msg) => window.SSUI?.toast?.(msg, { timeout: 3500 });
const VIEWS = ["setup", "forecast", "interview", "shoot", "finish"];
const EFFECTS = ["none", "rain", "heavy", "storm", "snow", "fog", "dust", "wind", "hot", "cold"];
const SCENE_KEYS = ["studio", "board", "interview"];

const getPath = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
const setPath = (o, p, v) => { const ks = p.split("."); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

/**
 * @param {object} ctx
 * @param {"teacher"|"student"} ctx.role
 * @param {() => void} [ctx.invite]     교사: 학생 초대 창
 * @param {() => void} [ctx.keepAlive]  녹화·합치기 중 자동 로그아웃 미루기
 * @param {string} [ctx.studentName]
 */
export async function startApp(ctx = {}) {
  const keepAlive = () => { try { ctx.keepAlive?.(); } catch { /* 무시 */ } };
  const draft = loadDraft();
  let st = cleanState(draft || defaultState());
  if (!st.setup.caster && ctx.studentName) st.setup.caster = String(ctx.studentName).slice(0, 12);
  const clips = { studio: null, board: null, interview: null };
  // 학생이 고른 배경 사진(장면마다): 이 기기 IndexedDB 에 줄인 사진으로 저장
  const photos = { studio: null, board: null, interview: null };
  const PHOTO_KEY = { studio: "photo:studio", board: "photo:board", interview: "photo" };
  let finalBlob = null, finalUrl = null, view = "setup", scene = "studio", quality = null;   // quality: 완성 영상 화질(처음에는 촬영 화질과 같게)
  let recorder = null, recTimer = 0, counting = 0, merging = null;

  // 이 기기에 남아 있던 장면·사진 불러오기
  await Promise.all(SCENE_KEYS.map(async (k) => { const c = await getFile(`clip:${k}`); if (c?.blob) clips[k] = c; }));
  await Promise.all(Object.entries(PHOTO_KEY).map(async ([k, key]) => {
    const b = await getFile(key);
    if (b instanceof Blob) photos[k] = await loadImage(b).catch(() => null);
  }));

  try { await Promise.race([Promise.all([document.fonts.load('900 40px "CookieRun"'), document.fonts.load('700 30px "CookieRun"')]), new Promise((ok) => setTimeout(ok, 2500))]); } catch { /* 글꼴이 없어도 그린다 */ }

  const camera = new Camera(), cutout = new Cutout();
  // 지난번에 브라우저가 탭을 강제로 끈 단계가 있으면 알려 주고, 그 단계를 피한다(guard.js)
  const left = leftovers();
  const crash = [];
  if (left.rec || left.merge) {
    const f = left.rec || left.merge;
    addAvoid({ format: f });
    crash.push(`지난번에 ${left.rec ? "녹화" : "영상 합치기"} 중 브라우저가 멈췄어요(${f} 형식). 이번에는 다른 영상 형식으로 녹화해요.`);
  }
  // 배경 지우기는 앱을 열 때마다 켜진 채로 시작한다. 바로 전에 배경 지우기 중 브라우저가 멈췄을 때만 이번 한 번 꺼 둔다
  st.cutout = true;
  if (left.cutout) { st.cutout = false; crash.push("지난번에 배경 지우기 중 브라우저가 멈췄어요. 이번에는 배경 지우기를 꺼 두었어요. 촬영 화면에서 '배경 사용'을 누르면 다시 켜져요."); }
  if (left.camera && !left.cutout) crash.push("지난번에 카메라를 켜다가 브라우저가 멈췄어요. 카메라를 쓰는 다른 프로그램을 닫고 다시 해 주세요.");
  if (left.shoot && !left.cutout && !left.camera && !left.rec) crash.push("지난번에 촬영 화면에서 브라우저가 멈췄어요.");
  if (avoid().cutout) clearAvoidCutout();   // 예전 판에서 계속 꺼 두라고 남긴 기록은 지운다
  if (crash.length) {
    const box = $("[data-wc-crash]");
    $("[data-wc-crash-text]").textContent = crash.join(" ");
    box.hidden = false;
  }
  $("[data-wc-crash-close]").addEventListener("click", () => { $("[data-wc-crash]").hidden = true; });
  $("[data-wc-crash-reset]").addEventListener("click", () => { clearAvoid(); st.cutout = true; save(); $("[data-wc-crash]").hidden = true; toast("처음 설정으로 되돌렸어요."); paintShoot(); });
  let okTimer = 0;
  function startCutout() {
    begin("cutout");
    cutout.load().then(() => {
      paintShoot();
      if (cutout.state !== "ready") { end("cutout"); return; }
      clearTimeout(okTimer);
      okTimer = setTimeout(() => end("cutout"), 10000);   // 10초 동안 잘 돌면 안전한 기기로 본다
    });
  }
  const stageCanvas = $("[data-wc-stage]");
  const stage = new Stage(stageCanvas, () => st, { camera, cutout });
  stage.photos = photos;   // 촬영 화면·녹화에도 학생이 고른 배경 사진이 들어가게(같은 객체를 함께 씀)
  const applyQuality = () => { const h = qualityOf(st.quality).h; stage.setHeight(h); cutout.maxH = h; };
  applyQuality();
  const previewCache = new Map();
  let saveTimer = 0;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => saveDraft(st), 300); };

  // 학생 초대(QR): 학생 화면에는 넣지 않는다
  if (ctx.role !== "student") {
    const b = $("[data-wc-qr]"); b.hidden = false;
    // 쌤허브 교사 창: 공통 학생 초대 창(QR·참여 코드). 단독 실행: 이 앱 주소 QR
    b.addEventListener("click", () => { if (ctx.invite) ctx.invite(); else openQr(); });
  }
  $("[data-wc-resume]").hidden = !(draft || Object.values(clips).some(Boolean));

  /* ───── 입력 칸 ───── */
  function fillInputs() {
    $$("[data-f]").forEach((inp) => { inp.value = getPath(st, inp.dataset.f) ?? ""; });
    paintChoices();
  }
  $$("[data-f]").forEach((inp) => {
    inp.addEventListener("input", () => { setPath(st, inp.dataset.f, inp.value); save(); });
    inp.addEventListener("change", () => {
      st = cleanState(st);
      inp.value = getPath(st, inp.dataset.f) ?? "";
      if (inp.dataset.f === "forecast.weather") paintChoices();
      save();
    });
  });

  // 날씨 고르기(그림 단추)
  const weatherBox = $("[data-wc-weather]");
  for (const w of WEATHERS) {
    const b = el("button", "wc-chip wc-chip--icon"); b.type = "button"; b.dataset.v = w.id;
    b.append(iconCanvas(w.id), el("span", null, w.label));
    b.addEventListener("click", () => { st.forecast.weather = w.id; paintChoices(); save(); });
    weatherBox.append(b);
  }
  const tsel = $("[data-wc-weather-select]");
  for (const w of WEATHERS) { const o = el("option", null, w.label); o.value = w.id; tsel.append(o); }

  // 글자 고르기(미세먼지·바람)
  $$("[data-wc-choice]").forEach((box) => {
    for (const v of box.dataset.list.split(",")) {
      const b = el("button", "wc-chip", v); b.type = "button"; b.dataset.v = v;
      b.addEventListener("click", () => { setPath(st, box.dataset.wcChoice, v); paintChoices(); save(); });
      box.append(b);
    }
  });

  // 스튜디오 5가지
  const studioBox = $("[data-wc-studios]");
  for (const s of STUDIOS) {
    const b = el("button", "wc-card"); b.type = "button"; b.dataset.v = String(s.id);
    const c = el("canvas", "wc-card__shot"); c.width = 384; c.height = 216;
    const cx = c.getContext("2d"); cx.scale(384 / W, 216 / H); drawNewsroom(cx, s.id, st, () => {}, null);
    b.append(c, el("span", "wc-card__name", s.label));
    b.addEventListener("click", () => { st.setup.studio = s.id; st.setup.bg = "theme"; paintChoices(); save(); });
    studioBox.append(b);
  }

  // 거리 배경: 오늘 날씨대로 + 13가지
  let autoThumb = null, autoFor = "";
  const paintStreetThumb = (c, id) => { const cx = c.getContext("2d"); cx.setTransform(192 / W, 0, 0, 108 / H, 0, 0); drawStreet(cx, id, 0, null); };
  const streetBox = $("[data-wc-street]");
  for (const id of ["auto", ...WEATHERS.map((w) => w.id)]) {
    const b = el("button", "wc-card wc-card--sm"); b.type = "button"; b.dataset.v = id;
    const c = el("canvas", "wc-card__shot"); c.width = 192; c.height = 108;
    if (id !== "auto") paintStreetThumb(c, id);
    else autoThumb = c;
    b.append(c, el("span", "wc-card__name", id === "auto" ? "오늘 날씨대로" : weatherLabel(id)));
    b.addEventListener("click", () => { st.interview.bg = id; paintChoices(); save(); });
    streetBox.append(b);
  }

  // 사진 위 효과
  const effBox = $("[data-wc-effect]");
  for (const id of EFFECTS) {
    const b = el("button", "wc-chip", id === "none" ? "없음" : weatherLabel(id)); b.type = "button"; b.dataset.v = id;
    b.addEventListener("click", () => { st.interview.effect = id; paintChoices(); save(); });
    effBox.append(b);
  }

  // 내 사진(스튜디오·날씨 안내·시민 인터뷰 배경)
  $$("[data-wc-photo]").forEach((inp) => inp.addEventListener("change", async (e) => {
    const kind = inp.dataset.wcPhoto, f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/^image\//.test(f.type)) { toast("사진 파일만 고를 수 있어요."); return; }
    try {
      const small = await shrinkImage(f);
      photos[kind] = await loadImage(small);
      await putFile(PHOTO_KEY[kind], small);
      if (kind === "studio") st.setup.bg = "photo";
      else if (kind === "board") st.forecast.bg = "photo";
      else st.interview.bg = "photo";
      paintChoices(); save();
      toast("사진을 배경으로 넣었어요.");
    } catch { toast("사진을 열지 못했어요. 다른 사진을 골라 주세요."); }
  }));
  $("[data-wc-board-bg]").addEventListener("click", () => { st.forecast.bg = "auto"; paintChoices(); save(); });

  function paintChoices() {
    const press = (box, v) => $$("[data-v]", box).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
    press(weatherBox, st.forecast.weather);
    $$("[data-wc-choice]").forEach((box) => press(box, getPath(st, box.dataset.wcChoice)));
    press(studioBox, st.setup.bg === "photo" && photos.studio ? "" : st.setup.studio);
    $("[data-wc-board-bg]").setAttribute("aria-pressed", String(!(st.forecast.bg === "photo" && photos.board)));
    press(streetBox, st.interview.bg === "photo" ? "" : st.interview.bg);
    press(effBox, st.interview.effect);
    if (autoThumb && autoFor !== st.forecast.weather) { autoFor = st.forecast.weather; paintStreetThumb(autoThumb, autoFor); }
    tsel.value = st.forecast.tweather;
    const using = { studio: st.setup.bg === "photo" && !!photos.studio, board: st.forecast.bg === "photo" && !!photos.board, interview: st.interview.bg === "photo" && !!photos.interview };
    $("[data-wc-effect-set]").hidden = !using.interview;
    const NOTE = {
      studio: ["태블릿에 저장한 사진을 뉴스룸 배경으로 쓸 수 있어요. 앵커 데스크와 방송 이름은 그대로 나와요.", "내 사진을 뉴스룸 배경으로 쓰는 중이에요. 위의 뉴스룸을 누르면 다시 뉴스룸 그림으로 바뀌어요."],
      board: ["태블릿에 저장한 사진을 날씨 안내 배경으로 쓸 수 있어요.", "내 사진을 날씨 안내 배경으로 쓰는 중이에요. '날씨에 따라'를 누르면 원래대로 바뀌어요."],
      interview: ["태블릿에 저장한 거리 사진을 배경으로 쓸 수 있어요.", "내 사진을 배경으로 쓰는 중이에요. 다른 사진을 고르거나 위에서 거리 배경을 눌러 바꿀 수 있어요."],
    };
    $$("[data-wc-photo-name]").forEach((n) => { const k = n.dataset.wcPhotoName; n.textContent = NOTE[k][using[k] ? 1 : 0]; });
    paintShoot();
  }

  /* ───── 화면 이동 ───── */
  $$("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
  function go(v) {
    if (recorder || counting || merging) return;
    if (!VIEWS.includes(v)) return;
    view = v;
    $$(".wc-view").forEach((s) => { s.hidden = s.dataset.view !== v; });
    $("[data-wc-steps]").hidden = false;
    $$(".wc-step").forEach((b) => { if (b.dataset.go === v) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
    if (v === "shoot") enterShoot(); else leaveShoot();
    if (v === "finish") paintFinish();
    $(".wc-main").scrollTo({ top: 0 });   // 위쪽 메뉴는 고정, 내용 칸만 맨 위로
    $(`[data-view="${v}"] .wc-title`)?.focus?.();
  }

  /* ───── 미리 보기·무대 그리기(한 번에 한 화면만) ───── */
  const t0 = performance.now();
  const noPerson = () => {};
  // 성능이 낮은 태블릿을 위해 촬영 화면은 초당 30장(녹화와 같음), 미리 보기는 초당 20장만 그린다
  let lastPaint = 0;
  function loop() {
    requestAnimationFrame(loop);
    if (document.hidden && !recorder) return;
    const now = performance.now();
    if (now - lastPaint < (view === "shoot" ? 31 : 48)) return;
    lastPaint = now;
    const t = (now - t0) / 1000;
    if (view === "forecast") paintPreview($('[data-wc-preview="board"]'), "board", t);
    else if (view === "interview" && st.interview.on) paintPreview($('[data-wc-preview="interview"]'), "interview", t);
    else if (view === "shoot") { stage.scene = scene; stage.draw(); paintMic(); }
  }
  function paintPreview(c, sc, t) {
    if (c.width !== OUT_W) { c.width = OUT_W; c.height = OUT_H; }
    const cx = c.getContext("2d");
    cx.setTransform(OUT_W / W, 0, 0, OUT_H / H, 0, 0);
    drawScene(cx, sc, st, t, previewCache, photos, noPerson);
  }
  requestAnimationFrame(loop);

  /* ───── 촬영 ───── */
  const sceneList = () => SCENES.filter((s) => s.id !== "interview" || st.interview.on);
  const sceneBox = $("[data-wc-scenes]");
  let shootTimer = 0;
  async function enterShoot() {
    if (!sceneList().some((s) => s.id === scene)) scene = "studio";
    paintShoot();
    begin("shoot"); clearTimeout(shootTimer); shootTimer = setTimeout(() => end("shoot"), 15000);
    if (st.cutout && cutout.state === "off") startCutout();
    if (!camera.stream) await openCamera();
  }
  // 카메라 고르기: 뒤 카메라(조별 촬영, 카메라 담당 학생이 찍기) / 앞 카메라(셀카)
  $$("[data-wc-facing]").forEach((b) => b.addEventListener("click", async () => {
    if (recorder || counting || (b.dataset.wcFacing === st.facing && camera.stream)) return;
    st.facing = b.dataset.wcFacing; save(); paintShoot();
    await openCamera();
  }));
  function leaveShoot() {
    if (cutout.state === "loading") end("cutout");
    clearTimeout(shootTimer); end("shoot");
    if (camera.stream && !recorder) camera.close();
  }
  // 마이크 소리 막대: 카메라와 함께 켠 마이크 소리 크기를 보여 준다(녹음되는지 바로 확인)
  let micCtx = null, micAn = null, micBuf = null, micTrack = null, micLevel = 0;
  function startMicMeter() {
    const box = $("[data-wc-mic]");
    if (!camera.audio || camera.audio.readyState !== "live") { box.hidden = true; micAn = null; return; }
    box.hidden = false;
    if (micTrack === camera.audio && micAn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      micCtx = micCtx || new AC();
      micCtx.resume?.().catch(() => {});
      const src = micCtx.createMediaStreamSource(new MediaStream([camera.audio]));
      micAn = micCtx.createAnalyser(); micAn.fftSize = 512; src.connect(micAn);
      micBuf = new Float32Array(micAn.fftSize); micTrack = camera.audio;
    } catch { box.hidden = true; micAn = null; }
  }
  function paintMic() {
    if (!micAn) return;
    if (micCtx.state === "suspended") micCtx.resume?.().catch(() => {});
    micAn.getFloatTimeDomainData(micBuf);
    let sum = 0; for (let i = 0; i < micBuf.length; i++) sum += micBuf[i] * micBuf[i];
    const level = Math.min(1, Math.sqrt(sum / micBuf.length) * 5);
    micLevel = Math.max(level, micLevel * 0.85);   // 천천히 내려가게
    $("[data-wc-mic-level]").value = micLevel;
  }
  async function openCamera() {
    const msg = $("[data-wc-cam-msg]");
    msg.hidden = true;
    begin("camera");
    try {
      await camera.open(st.facing, scene === "interview", qualityOf(st.quality).h);
      $("[data-wc-mic-note]").hidden = camera.hasMic;
      startMicMeter();
      // 카메라가 하나뿐인 기기(컴퓨터 웹캠)는 고르기 칸을 숨긴다
      $("[data-wc-facing-set]").hidden = camera.cameraCount === 1;
    } catch (e) {
      $("[data-wc-cam-text]").textContent = CAM_ERR[e.kind] || CAM_ERR.other;
      msg.hidden = false;
    }
    end("camera");
    paintShoot();
  }
  $("[data-wc-cam-retry]").addEventListener("click", () => openCamera());
  // 브라우저 설정에서 카메라를 '허용'으로 바꾸면 촬영 화면에서 바로 다시 켠다
  navigator.permissions?.query?.({ name: "camera" }).then((p) => {
    p.onchange = () => { if (p.state === "granted" && view === "shoot" && !camera.stream) openCamera(); };
  }).catch(() => {});
  // 배경 사용(꾸민 배경 + 배경 지운 사람) / 배경 미사용(카메라 화면이 뒷배경). 배경 지우기는 늘 켜 두고, 배경 사용일 때만 돌린다.
  // 배경 지우기를 불러오지 못했으면 '배경 사용'을 다시 누를 때 다시 시도한다
  $$("[data-wc-usebg]").forEach((b) => b.addEventListener("click", () => {
    const on = b.dataset.wcUsebg === "on";
    st.look[scene].bg = on;
    if (on) {
      if (cutout.state === "error") cutout.state = "off";
      st.cutout = true;   // 지난번에 멈춰서 꺼 두었어도 '배경 사용'을 누르면 다시 켠다
      if (cutout.state === "off") startCutout();
    }
    save(); paintShoot();
  }));
  $$("[data-wc-pos]").forEach((b) => b.addEventListener("click", () => { st.look[scene].pos = b.dataset.wcPos; save(); paintShoot(); }));
  $$("[data-wc-size]").forEach((b) => b.addEventListener("click", () => { st.look[scene].size = b.dataset.wcSize; save(); paintShoot(); }));
  $$("[data-wc-cappos]").forEach((b) => b.addEventListener("click", () => { st.captionPos = b.dataset.wcCappos; save(); paintShoot(); }));
  $$("[data-wc-capmode]").forEach((b) => b.addEventListener("click", () => { st.captionMode = b.dataset.wcCapmode; stage.restartCaption(); save(); paintShoot(); }));
  $$("[data-wc-captag]").forEach((b) => b.addEventListener("click", () => { st.captionTag = b.dataset.wcCaptag; save(); paintShoot(); }));
  const capInput = $("[data-wc-caption]");
  capInput.addEventListener("input", () => { st.captions[scene] = capInput.value.slice(0, 40); stage.restartCaption(); save(); });

  function paintShoot() {
    sceneBox.replaceChildren(...sceneList().map((s) => {
      const b = el("button", "wc-scene"); b.type = "button"; b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(s.id === scene));
      // 한 줄: "장면 1 스튜디오" + 찍은 상태(높이를 줄여 촬영 화면이 스크롤 없이 보이게)
      b.append(el("b", null, `장면 ${s.no}`), el("span", null, ` ${s.label}`),
        el("small", clips[s.id] ? "wc-done" : null, clips[s.id] ? `찍었어요${clips[s.id].duration ? " " + timeText(clips[s.id].duration) : ""}` : "아직 안 찍었어요"));
      b.disabled = !!(recorder || counting);
      b.addEventListener("click", () => {
        scene = s.id; paintShoot();
        // 시민 인터뷰(두 사람)는 16:9, 나머지(기상캐스터 한 명)는 4:3 카메라로 다시 켠다
        if (camera.stream && camera.wide !== (scene === "interview")) openCamera();
      });
      return b;
    }));
    const sc = SCENES.find((s) => s.id === scene);
    $("[data-wc-scene-hint]").textContent = sc.hint;
    // 세로로 든 기기는 카메라 영상도 세로라 16:9 가 안 된다: 시민 인터뷰에서는 가로로 돌리라고 알려 준다
    const v = camera.video;
    // (세로 영상이거나, 기기가 세로인데 영상이 16:9 보다 좁게(정사각형 등) 잘려 들어올 때)
    const portrait = matchMedia("(orientation: portrait)").matches, ratio = v.videoWidth / (v.videoHeight || 1);
    $("[data-wc-rotate]").hidden = !(scene === "interview" && camera.ready && (ratio < 1 || (portrait && ratio < 1.5)));
    if (document.activeElement !== capInput) capInput.value = st.captions[scene] || "";
    $$("[data-wc-pos]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wcPos === st.look[scene].pos)));
    $$("[data-wc-size]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wcSize === st.look[scene].size)));
    $$("[data-wc-cappos]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wcCappos === st.captionPos)));
    $$("[data-wc-capmode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wcCapmode === st.captionMode)));
    $$("[data-wc-captag]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wcCaptag === st.captionTag)));
    const useBg = st.look[scene].bg !== false;
    $$("[data-wc-usebg]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.wcUsebg === "on") === useBg)));
    const badge = $("[data-wc-cut-state]");
    const cs = st.cutout && useBg ? cutout.state : "off";
    badge.hidden = !(cs === "loading" || cs === "error");
    badge.textContent = cs === "loading" ? "배경 지우기 준비 중…" : "배경 지우기를 불러오지 못했어요 · '배경 사용'을 다시 누르면 다시 시도";
    badge.className = cs === "error" ? "ss-badge ss-badge--off" : "ss-badge";
    const rec = $("[data-wc-record]");
    const ok = canRecord() && camera.ready;
    rec.disabled = !ok && !recorder;
    rec.textContent = recorder ? "녹화 멈추기" : counting ? "그만하기" : clips[scene] ? "다시 찍기" : "녹화 시작";
    rec.classList.toggle("is-rec", !!recorder);
    $("[data-wc-play]").hidden = !clips[scene] || !!recorder || !!counting;
    $("[data-wc-play]").textContent = `▶ 장면 ${sc.no} 보기`;
    $("[data-wc-save-clip]").hidden = !clips[scene] || !!recorder || !!counting;
    $$("[data-wc-facing]").forEach((b) => { b.disabled = !!(recorder || counting); b.setAttribute("aria-pressed", String(b.dataset.wcFacing === st.facing)); });
    $$("[data-wc-quality]").forEach((b) => { b.disabled = !!(recorder || counting); b.setAttribute("aria-pressed", String(b.dataset.wcQuality === st.quality)); });
    $("[data-wc-quality-note]").hidden = st.quality !== "high";
    $$(".wc-step, .wc-foot button").forEach((b) => { b.disabled = !!(recorder || counting || merging); });
    if (!canRecord()) $("[data-wc-mic-note]").hidden = true;
  }

  $("[data-wc-record]").addEventListener("click", () => {
    if (recorder) return stopRec();
    if (counting) { clearInterval(counting); counting = 0; $("[data-wc-count]").hidden = true; paintShoot(); return; }
    countdown();
  });
  function countdown() {
    if (!canRecord()) { toast("이 브라우저는 녹화를 할 수 없어요. 크롬이나 삼성 인터넷 최신 버전으로 열어 주세요."); return; }
    const box = $("[data-wc-count]");
    // 녹화하는 동안 촬영 화면과 멈추기 단추가 한 화면에 보이게 촬영 화면을 맨 위로
    try { $(".wc-stage").scrollIntoView({ block: "start", behavior: "smooth" }); } catch { /* 오래된 브라우저 */ }
    let n = 3;
    box.textContent = String(n); box.hidden = false;
    counting = setInterval(() => {
      n -= 1;
      if (n > 0) { box.textContent = String(n); return; }
      clearInterval(counting); counting = 0; box.hidden = true;
      startRec();
    }, 1000);
    paintShoot();
  }
  function startRec() {
    try {
      recorder = new ClipRecorder(stageCanvas, camera.audio, qualityOf(st.quality).clip);
      stage.restartCaption();   // 녹화가 시작될 때 자막도 처음부터
      recorder.start();
    } catch (e) {
      console.warn(e); recorder = null; toast("녹화를 시작하지 못했어요. 다시 눌러 주세요."); paintShoot(); return;
    }
    const badge = $("[data-wc-rec]"), time = $("[data-wc-rec-time]");
    badge.hidden = false; time.textContent = "0:00";
    let lastAlive = 0;
    recTimer = setInterval(() => {
      const s = recorder?.seconds || 0;
      time.textContent = `${timeText(s)} / ${timeText(MAX_CLIP_SEC)}`;
      if (s - lastAlive > 20) { lastAlive = s; keepAlive(); }
      if (s >= MAX_CLIP_SEC) stopRec();
    }, 250);
    paintShoot();
  }
  async function stopRec() {
    const r = recorder;
    if (!r) return;
    clearInterval(recTimer);
    $("[data-wc-rec]").hidden = true;
    const which = scene;
    let clip = null;
    try { clip = await r.stop(); } catch (e) { console.warn(e); }
    recorder = null;
    if (clip?.blob?.size) {
      clips[which] = clip;
      putFile(`clip:${which}`, clip);
      finalBlob = null;
      const next = sceneList().find((s) => !clips[s.id]);
      toast(next ? `장면을 찍었어요. 다음은 장면 ${next.no} ${next.label}!` : "모든 장면을 찍었어요. '다음: 영상 완성'을 눌러요.");
    } else toast("녹화가 저장되지 않았어요. 다시 찍어 주세요.");
    paintShoot();
  }

  // 팝업은 공통 창(/shared/dialog.js). 학생 화면이면 글자·단추를 크게
  const large = ctx.role === "student";
  // 팝업 부품은 처음에 한 번 잡아 둔다(팝업을 닫으면 문서에서 빠지므로 다시 찾을 수 없다)
  const part = Object.fromEntries(["qrbox", "qr-copy", "retake", "modal-save", "savebox", "save-ok"].map((k) => [k, $(`[data-wc-${k}]`)]));
  /** 공통 팝업 단추 줄에 넣는 취소 단추 */
  const closeBtn = (text) => { const b = el("button", "ss-btn", text); b.type = "button"; return b; };

  // 학생 초대(단독 실행): 이 앱 주소 QR 창
  function openQr() {
    openModal({ title: "학생 초대", body: part["qrbox"], foot: [part["qr-copy"]], large });   // 닫기는 공통 창 위쪽 단추
    showQr();
  }

  // 찍은 장면 보기
  const clipVideo = $("[data-wc-clipvideo]");
  let clipUrl = null, clipId = "studio", clipModal = null;
  /** 장면 하나의 녹화 영상을 보기 창에서 튼다(촬영·완성 화면 어디서든) */
  function openClip(id) {
    const c = clips[id];
    if (!c) return;
    clipId = id;
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    clipUrl = URL.createObjectURL(c.blob);
    clipVideo.src = clipUrl;
    const s = SCENES.find((x) => x.id === id);
    clipModal = openModal({ title: `장면 ${s.no} ${s.label}${c.loaded ? " (불러온 영상)" : ""}`, body: clipVideo,
      foot: [part["retake"], part["modal-save"]], wide: true, large, onClose: () => { clipVideo.pause(); clipModal = null; } });
    clipVideo.play?.().catch(() => {});
  }
  $("[data-wc-play]").addEventListener("click", () => openClip(scene));
  // 다시 찍기: 그 장면의 촬영으로 가서 바로 3초 세기
  part["retake"].addEventListener("click", () => {
    clipModal?.close();
    scene = clipId;
    if (view !== "shoot") { go("shoot"); return; }
    paintShoot(); countdown();
  });

  /* ───── 저장: 파일 이름 정하기 창 ───── */
  const saveName = $("[data-wc-save-name]");
  let pendingSave = null, saveModal = null;
  /** 저장 전에 파일 이름을 묻는다. base = 기본 이름(확장자 없이) */
  function askSave(blob, base) {
    pendingSave = { blob, base };
    saveName.value = base;
    part.savebox.querySelector("[data-wc-save-ext]").textContent = `.${extOf(blob.type)}`;
    const cancel = closeBtn("취소");
    saveModal = openModal({ title: "파일 이름 정하기", body: part["savebox"], foot: [cancel, part["save-ok"]], large,
      onClose: () => { pendingSave = null; saveModal = null; } });
    cancel.addEventListener("click", () => saveModal?.close());
    setTimeout(() => { try { saveName.focus(); saveName.select(); } catch { /* 무시 */ } }, 60);
  }
  const doSave = () => {
    if (!pendingSave) return;
    const name = cleanFileName(saveName.value) || pendingSave.base;
    downloadFile(pendingSave.blob, `${name}.${extOf(pendingSave.blob.type)}`);
    saveModal?.close();
    toast("저장했어요. 갤러리나 '내 파일' 앱 > 다운로드에서 볼 수 있어요.");
  };
  part["save-ok"].addEventListener("click", doSave);
  saveName.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doSave(); } });
  /** 장면 하나 저장 */
  const saveClip = (id) => {
    const c = clips[id], s = SCENES.find((x) => x.id === id);
    if (c) askSave(c.blob, baseName(st.setup.news, `장면${s.no}_${s.label.replace(/\s+/g, "")}`));
  };
  $("[data-wc-save-clip]").addEventListener("click", () => saveClip(scene));
  part["modal-save"].addEventListener("click", () => { clipModal?.close(); saveClip(clipId); });

  /** 저장해 둔 장면 영상을 그 장면 자리에 불러온다 */
  async function loadClip(id, file) {
    if (!file) return;
    if (!/^video\//.test(file.type) && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) { toast("동영상 파일만 불러올 수 있어요."); return; }
    toast(file.size > 20e6 ? "큰 영상이라 불러오는 데 조금 걸려요. 기다려 주세요…" : "영상을 불러오는 중이에요…");
    const duration = await videoDuration(file, { open: true });
    // null: 열 수 없는 영상. 0: 열리지만 길이를 아직 모름(느린 기기의 큰 webm) — 합칠 때 끝까지 틀어서 맞춘다
    if (duration == null) { toast("이 영상을 열지 못했어요. 이 앱에서 저장한 mp4·webm 영상을 골라 주세요."); return; }
    clips[id] = { blob: file, duration, mime: file.type, loaded: true, name: file.name };
    putFile(`clip:${id}`, clips[id]);
    finalBlob = null;
    paintFinish(); paintShoot();
    toast(`장면에 '${file.name}' 영상을 넣었어요.`);
  }

  /* ───── 완성 ───── */
  const usedClips = () => sceneList().filter((s) => clips[s.id]).map((s) => ({ ...clips[s.id], scene: s }));
  function paintFinish() {
    // ① 들어갈 장면: 장면마다 상태 + [불러오기] [저장]
    $("[data-wc-cliplist]").replaceChildren(...sceneList().map((s) => {
      const c = clips[s.id];
      const row = el("div", c ? "wc-cliprow is-done" : "wc-cliprow");
      const txt = el("span", "wc-cliprow__txt");
      txt.append(el("b", null, `${c ? "✓ " : ""}장면 ${s.no} ${s.label}`),
        el("small", null, c ? `${c.loaded ? "불러온 영상" : "찍은 장면"}${c.duration ? " " + timeText(c.duration) : ""}${c.hasAudio === false ? " · 소리 없음" : ""}` : "안 찍음 · 빠져요"));
      const load = el("label", "wc-chip wc-chip--file", "불러오기");
      const inp = el("input", "wc-file"); inp.type = "file"; inp.accept = "video/*";
      inp.addEventListener("change", (e) => { const f = e.target.files?.[0]; e.target.value = ""; loadClip(s.id, f); });
      load.append(inp);
      const save = el("button", "wc-chip", "저장"); save.type = "button"; save.disabled = !c;
      save.addEventListener("click", () => saveClip(s.id));
      const play = el("button", "wc-chip", "▶ 보기"); play.type = "button"; play.disabled = !c;
      play.addEventListener("click", () => openClip(s.id));
      row.append(txt, play, load, save);
      return row;
    }));
    const none = !usedClips().length;
    $("[data-wc-noclip]").hidden = !none;
    $("[data-wc-merge]").disabled = none || !!merging;
    // ② 화질
    const q = quality || st.quality;
    $$("[data-wc-q]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wcQ === q)));
    $("[data-wc-q-size]").textContent = `완성 영상 1분 약 ${qualityOf(q).mbPerMin}MB`;
    // 왼쪽: 완성 전에는 시작 화면 미리 보기, 완성 뒤에는 영상
    $("[data-wc-final]").hidden = !finalBlob;
    $("[data-wc-merge-canvas]").hidden = !!finalBlob;
    if (!finalBlob && !merging) {
      const c = $("[data-wc-merge-canvas]");
      c.width = 960; c.height = 540;
      const cx = c.getContext("2d"); cx.setTransform(960 / W, 0, 0, 540 / H, 0, 0);
      drawTitleCard(cx, st, 1, 1);
      $("[data-wc-final-info]").textContent = "'영상 합치기'를 누르면 시작 화면 + 찍은 장면 + 끝 화면이 이어진 영상이 만들어져요.";
    }
    // ④ 저장: 완성 영상이 있을 때만
    $("[data-wc-download]").disabled = !finalBlob;
    $("[data-wc-share]").disabled = !finalBlob;
  }
  $$("[data-wc-q]").forEach((b) => b.addEventListener("click", () => { quality = b.dataset.wcQ; paintFinish(); }));
  // 촬영 화질: 촬영 화면 크기·카메라 해상도·녹화 화질이 함께 바뀐다(이미 찍은 장면은 그대로)
  $$("[data-wc-quality]").forEach((b) => b.addEventListener("click", async () => {
    if (recorder || counting || b.dataset.wcQuality === st.quality) return;
    st.quality = b.dataset.wcQuality; quality = null; save();
    applyQuality(); paintShoot();
    if (camera.stream) await openCamera();
  }));

  $("[data-wc-merge]").addEventListener("click", async () => {
    const list = usedClips();
    if (!list.length || merging) return;
    // 브라우저는 누른 그 순간에만 소리를 켤 수 있어서 여기서 바로 만든다
    const AC = window.AudioContext || window.webkitAudioContext;
    const actx = new AC();
    actx.resume?.();
    merging = { cancelled: false };
    $("[data-wc-merge-err]").hidden = true;
    finalBlob = null;
    $("[data-wc-final]").hidden = true; $("[data-wc-merge-canvas]").hidden = false;
    $("[data-wc-download]").disabled = true; $("[data-wc-share]").disabled = true;
    $("[data-wc-merging]").hidden = false;
    $("[data-wc-merge]").disabled = true;
    paintShoot();
    const prog = $("[data-wc-progress]"), pct = $("[data-wc-pct]");
    let lastAlive = Date.now();
    try {
      const out = await mergeClips({
        actx, canvas: $("[data-wc-merge-canvas]"), clips: list, state: st, quality: quality || st.quality, signal: merging,
        onProgress: (p) => {
          prog.value = p; pct.textContent = `${Math.round(p * 100)}%`;
          if (Date.now() - lastAlive > 20000) { lastAlive = Date.now(); keepAlive(); }
        },
      });
      if (out?.blob?.size) {
        finalBlob = out.blob;
        if (finalUrl) URL.revokeObjectURL(finalUrl);
        finalUrl = URL.createObjectURL(finalBlob);
        const v = $("[data-wc-final]"), info = $("[data-wc-final-info]");
        // 소리: 모든 장면에 소리가 들어갔는지 알려 준다(형식도 함께 — 갤러리에서 소리가 안 나면 확인용)
        const sound = out.withSound === out.clipCount ? "소리 있음" : out.withSound ? `소리 일부만 (${out.withSound}/${out.clipCount}장면)` : "소리 없음";
        const tell = (sec) => { info.textContent = `길이 ${timeText(sec)} · 크기 ${sizeText(finalBlob.size)} · ${sound} · ${codecText(out.codecs || finalBlob.type)}`; };
        tell(out.seconds);
        v.preload = "auto";
        v.onloadedmetadata = () => { if (Number.isFinite(v.duration) && v.duration > 0) { tell(v.duration); v.currentTime = Math.min(1.5, v.duration / 2); } };
        v.src = finalUrl;
        $("[data-wc-share]").hidden = !canShareFile(finalBlob, fileName(st.setup.news, extOf(finalBlob.type)));
      } else if (!merging.cancelled) $("[data-wc-merge-err]").hidden = false;
    } catch (e) {
      console.warn("merge:", e);
      $("[data-wc-merge-err]").hidden = false;
    } finally {
      merging = null;
      actx.close?.().catch(() => {});
      $("[data-wc-merging]").hidden = true;
      paintFinish(); paintShoot();
    }
  });
  $("[data-wc-cancel]").addEventListener("click", () => { if (merging) merging.cancelled = true; });

  $("[data-wc-share]").addEventListener("click", async () => {
    if (!finalBlob) return;
    try { await shareFile(finalBlob, fileName(st.setup.news, extOf(finalBlob.type))); }
    catch (e) { if (e?.name !== "AbortError") toast("공유하지 못했어요. '태블릿에 저장'을 눌러 주세요."); }
  });
  $("[data-wc-download]").addEventListener("click", () => {
    if (finalBlob) askSave(finalBlob, baseName(st.setup.news));   // 파일 이름을 정하고 저장
  });

  /* ───── 새 방송 ───── */
  $$("[data-wc-new]").forEach((b) => b.addEventListener("click", async () => {
    const yes = await ask({ title: "새 방송을 만들까요?", text: "적은 날씨 자료와 찍은 장면이 이 태블릿에서 모두 지워져요. 저장한 완성 영상은 그대로 있어요.",
      ok: "지우고 새로 만들기", danger: true, large });
    if (!yes) return;
    clearDraft(); await clearFiles();
    // 화질·카메라 선택은 기기 설정이라 새 방송에도 그대로 둔다
    const keep = { quality: st.quality, facing: st.facing };
    st = Object.assign(defaultState(), keep);
    quality = null;
    if (ctx.studentName) st.setup.caster = String(ctx.studentName).slice(0, 12);
    SCENE_KEYS.forEach((k) => { clips[k] = null; });
    Object.keys(photos).forEach((k) => { photos[k] = null; }); finalBlob = null; scene = "studio";
    $("[data-wc-resume]").hidden = true;
    fillInputs(); go("setup");
    toast("새 방송을 시작해요.");
  }));

  // 기기를 돌리면(세로↔가로) 카메라를 그 방향에 맞는 비율로 다시 켠다. 녹화 중에는 그대로 둔다
  let turnTimer = 0;
  const onTurn = () => {
    clearTimeout(turnTimer);
    turnTimer = setTimeout(() => { if (view === "shoot" && camera.stream && !recorder && !counting) openCamera(); else paintShoot(); }, 400);
  };
  try { screen.orientation?.addEventListener?.("change", onTurn); } catch { /* 오래된 브라우저 */ }
  addEventListener("orientationchange", onTurn);
  camera.video.addEventListener("resize", () => paintShoot());   // 카메라 영상 크기(방향)가 바뀌면 안내를 다시 그린다
  addEventListener("beforeunload", (e) => { if (recorder || merging) { e.preventDefault(); e.returnValue = ""; } });
  document.addEventListener("visibilitychange", () => { if (document.hidden && recorder) stopRec(); });

  fillInputs();
  go("setup");
}

const CAM_ERR = {
  denied: "카메라가 막혀 있어요. 주소창 맨 왼쪽 아이콘(자물쇠 또는 설정 모양)을 눌러 카메라와 마이크를 '허용'으로 바꾼 뒤, 페이지를 새로 고침해요. 컴퓨터는 윈도우 설정 > 개인 정보 > 카메라도 켜져 있어야 해요.",
  no_camera: "카메라를 찾지 못했어요. 카메라가 있는 태블릿에서 열어 주세요.",
  busy: "다른 프로그램(줌·팀즈 등)이 카메라를 쓰고 있어요. 그 프로그램을 닫고 '카메라 다시 켜기'를 눌러요.",
  no_media: "이 브라우저는 카메라를 쓸 수 없어요. 크롬이나 삼성 인터넷 최신 버전으로, https 주소로 열어 주세요.",
  other: "카메라를 켜지 못했어요. '카메라 다시 켜기'를 눌러 주세요.",
};

/** 이 앱 주소(물음표 뒤는 빼고)의 QR 을 그린다 */
async function showQr() {
  const url = location.origin + location.pathname;
  const box = document.querySelector("[data-wc-qr-box]");
  document.querySelector("[data-wc-qr-url]").value = url;
  if (box.dataset.done === url) return;
  try {
    const { QR_URL } = await import("/shared/config.js");
    const { default: qrcode } = await import(QR_URL);
    const qr = qrcode(0, "M");
    qr.addData(url); qr.make();
    const n = qr.getModuleCount(), pad = 3, size = n + pad * 2, NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`); svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "앱 주소 QR");
    const bg = document.createElementNS(NS, "rect");
    bg.setAttribute("width", size); bg.setAttribute("height", size); bg.setAttribute("fill", "#fff");
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", d); path.setAttribute("fill", "#000");
    svg.append(bg, path);
    box.replaceChildren(svg);
    box.dataset.done = url;
  } catch {
    const p = document.createElement("p");
    p.className = "wc-note"; p.textContent = "QR을 만들지 못했어요. 인터넷 연결을 확인하거나, 아래 주소를 복사해 태블릿으로 보내 주세요.";
    box.replaceChildren(p);
  }
}

function iconCanvas(id) {
  const c = document.createElement("canvas");
  c.className = "wc-chip__icon"; c.width = 96; c.height = 96;
  drawIconTile(c.getContext("2d"), id, 96);
  return c;
}

/** 동영상 길이(초). 크롬이 만든 webm 은 길이가 파일에 안 적혀 있어 끝으로 넘겨 알아낸다. 못 열면 0.
 *  open: true 면 못 연 영상은 null, 열렸지만 길이를 못 알아낸 영상은 0(큰 영상은 느린 태블릿에서 끝으로 넘기는 데 오래 걸림) */
function videoDuration(blob, { open = false } = {}) {
  return new Promise((ok) => {
    const v = document.createElement("video"), url = URL.createObjectURL(blob);
    let done = false, meta = false;
    const finish = (d) => {
      if (done) return; done = true; v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url);
      ok(Number.isFinite(d) && d > 0 ? d : open && !meta ? null : 0);
    };
    v.preload = "metadata"; v.muted = true;
    v.onloadedmetadata = () => {
      meta = true;
      if (Number.isFinite(v.duration) && v.duration > 0) return finish(v.duration);
      v.ondurationchange = () => { if (Number.isFinite(v.duration) && v.duration > 0) finish(v.duration); };
      try { v.currentTime = 1e7; } catch { finish(0); }
    };
    v.onerror = () => finish(0);
    // 큰 영상(최대 50MB 쯤)은 느린 태블릿에서 길이를 알아내는 데 오래 걸린다: 1MB 에 1초, 10~60초까지 기다린다
    setTimeout(() => finish(v.duration), Math.min(60000, Math.max(10000, blob.size / 1000)));
    v.src = url;
  });
}

function loadImage(blob) {
  return new Promise((ok, fail) => {
    const img = new Image(), url = URL.createObjectURL(blob);
    img.onload = () => ok(img);
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("image")); };
    img.src = url;
  });
}
/** 큰 사진은 1600px 안으로 줄여 둔다(메모리·저장 공간 아끼기) */
async function shrinkImage(file) {
  const img = await loadImage(file);
  const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return new Promise((ok) => c.toBlob((b) => ok(b || file), "image/jpeg", 0.88));
}
