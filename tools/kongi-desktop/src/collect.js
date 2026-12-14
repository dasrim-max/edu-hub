/* ===== 자료 제출(수합) 트래커 (Windows 프로그램 전용) — 명단은 학생·교직원 두 가지(2026-12-12) =====
   - 학급 명단(번호·이름)과 제출 기록은 이 PC 에만 저장한다(%APPDATA%\KongiTodo). 쌤허브·인터넷으로 보내지 않는다.
   - 수합 할 일 = 보통 할 일 + collect: { cls: 학급 id, sub: { "7": 제출한 시각 } }. 할 일에는 번호만, 이름은 명단에서.
   - 영구 QR 라벨(모드 B): QR 안에는 "KONGI1|P|<학급 id>|<번호>" 만(이름 없음).
   - 체크: 번호 칸 누르기 · "3번 7번 제출" 처럼 적거나 Win+H 로 말하기 · 실물화상기(USB 카메라) QR 스캔
   kongi.js 가 window.kongi 로 넘겨준 것만 쓴다. */
(() => {
  if (!window.kongiApp || !window.kongi) return;
  const K = window.kongi, { el, $ } = K;
  const QR_PREFIX = "KONGI1|P|";

  /* ----- 학급 명단(이 PC) ----- */
  let roster = { classes: [] }, rosterDoc = null;
  const cls = (id) => roster.classes.find((c) => c.id === id) || null;
  const nameOf = (c, no) => c?.students.find((s) => s.no === no)?.name || "";
  async function loadRoster() {
    try {
      const db = await claude.use("db");
      rosterDoc = db.collection("data").doc("roster");
      rosterDoc.onSnapshot((s) => { const v = s.exists ? s.data() : null; if (v && Array.isArray(v.classes)) roster = v; renderRosterBox(); K.render(); });
    } catch { renderRosterBox(); }
  }
  async function saveRoster() { try { await rosterDoc?.set(JSON.parse(JSON.stringify(roster))); } catch { K.toast("명단을 저장하지 못했어요"); } renderRosterBox(); K.render(); }
  const newId = () => Math.random().toString(36).slice(2, 8);

  // "1 김민준", "1<탭>김민준<탭>남…"(엑셀·나이스 복사), 이름만 한 줄씩 모두 받는다. 교직원은 이름 뒤 글을 부서로
  function parseRoster(text, staff) {
    const out = []; let auto = 1;
    for (const raw of String(text).split(/\r?\n/)) {
      const line = raw.trim(); if (!line) continue;
      const parts = line.split(/[\t,]+|\s{2,}|\s+/).map((x) => x.trim()).filter(Boolean);
      if (!parts.some((p) => /\d/.test(p)) && /번호|이름|성명/.test(line)) continue;   // 머리줄
      let no = null, name = "", dept = "";
      const n = parts.findIndex((p) => /^\d{1,3}(번)?\.?$/.test(p));
      const words = parts.filter((p, i) => i !== n && !(n >= 0 && /^\d/.test(p)) && !/^(남|여|남자|여자)$/.test(p));
      if (n >= 0) no = parseInt(parts[n], 10);
      name = words[0] || ""; if (staff) dept = words.slice(1).join(" ").slice(0, 20);
      if (!name && no == null) continue;
      if (no == null) no = auto;
      auto = no + 1;
      out.push({ no, name: name.slice(0, 20), ...(dept ? { dept } : {}) });
    }
    const seen = new Set(); return out.filter((s) => s.no > 0 && s.no < 100 && !seen.has(s.no) && seen.add(s.no)).sort((a, b) => a.no - b.no);
  }

  /* ----- 설정: 명단 칸 — [학생 | 교직원] 두 가지(2026-12-12) ----- */
  const KIND = { student: "👦 학생", staff: "👩‍🏫 교직원" };
  const kindOf = (c) => (c?.kind === "staff" ? "staff" : "student");
  let rosterTab = "student";
  const box = el("section"); box.id = "rosterBox"; box.dataset.acc = "📋"; box.dataset.accT = "명단 (학생 · 교직원)";
  box.append(el("p", "hint", "이름은 이 컴퓨터에만 저장돼요(인터넷으로 보내지 않아요). 할 일에서 '자료제출 모드'를 켜고 명단을 고르면 걷은 것을 체크해요."));
  const rseg = el("div", "cats rseg"); rseg.setAttribute("role", "group"); rseg.setAttribute("aria-label", "명단 종류");
  const rsegB = Object.entries(KIND).map(([k, v]) => { const b = el("button", null, v); b.type = "button"; b.dataset.k = k; b.onclick = () => { rosterTab = k; renderRosterBox(); }; return b; });
  rseg.append(...rsegB); box.append(rseg);
  const rlist = el("ul", "rlist"); box.append(rlist);
  const addCls = el("button", "btn g sm", ""); addCls.type = "button"; addCls.onclick = () => openRosterEdit(null, rosterTab);
  const ra = el("div", "acts left"); ra.append(addCls); box.append(ra);
  ($("#progBox") || $("#moveBox"))?.before(box);
  K.accAdd?.(box, () => roster.classes.length ? roster.classes.map((c) => c.name).join(", ") : "아직 없음");
  function renderRosterBox() {
    rsegB.forEach((b) => { const on = b.dataset.k === rosterTab; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    addCls.textContent = rosterTab === "staff" ? "＋ 교직원 명단 넣기" : "＋ 학생 명단 넣기";
    rlist.replaceChildren();
    const list = roster.classes.filter((c) => kindOf(c) === rosterTab);
    if (!list.length) { rlist.append(el("li", "perm-note", rosterTab === "staff" ? "아직 교직원 명단이 없어요. 예: 6학년 교사, 전체 교직원" : "아직 학생 명단이 없어요.")); return; }
    for (const c of list) {
      const li = el("li", "perm"), t = el("span"); t.append(el("b", null, c.name), el("small", null, `${c.students.length}명`));
      const e = el("button", "btn g sm", "고치기"); e.onclick = () => openRosterEdit(c.id);
      li.append(t, e);
      if (kindOf(c) === "student") { const p = el("button", "btn g sm", "영구 QR 인쇄"); p.title = "학생에게 나눠 줄 영구 QR 라벨 인쇄(낼 종이에 붙여 냄)"; p.onclick = () => openLabels(c.id); li.append(p); }
      rlist.append(li);
    }
  }

  /* ----- 말로 체크 음성 인식(0.4.0): 콩이 음성 인식(Vosk, 이 컴퓨터 안) 또는 Windows 받아쓰기(Win+H) -----
     콩이 음성 인식은 그 목록 명단의 이름과 번호 낱말 중에서만 고르게 해서(문법 제한) 정확도를 높인다.
     모델 파일(약 82MB)은 처음 한 번 받아 이 컴퓨터에 둔다. 소리·이름은 밖으로 보내지 않는다 */
  const A = window.kongiApp || {};
  const voiceMode = () => (localStorage.getItem("kongi-voice") === "win" || !A.voiceInfo ? "win" : "vosk");
  const V = { model: null, loading: null, rec: null, ctx: null, stream: null, node: null, unload: 0 };
  const NUMWORDS = "일 이 삼 사 오 육 칠 팔 구 십 번 하나 한 둘 두 셋 세 넷 네 다섯 여섯 일곱 여덟 아홉 열 스물 스무 서른 취소 빼 미제출 안 냈어".split(" ");
  function loadVoskScript() {
    if (window.Vosk) return Promise.resolve();
    return new Promise((res, rej) => { const sc = el("script"); sc.src = "vendor/vosk.js"; sc.onload = () => res(); sc.onerror = () => rej(new Error("vosk.js")); document.head.append(sc); });
  }
  function voskModel() {
    clearTimeout(V.unload);
    if (V.model) return Promise.resolve(V.model);
    if (V.loading) return V.loading;
    V.loading = (async () => {
      const info = await A.voiceInfo();
      if (!info?.ok) throw Object.assign(new Error("no model"), { nomodel: true });
      await loadVoskScript();
      V.model = await window.Vosk.createModel(info.url, -2);
      return V.model;
    })().finally(() => { V.loading = null; });
    return V.loading;
  }
  function voskGrammar() {
    const c = cls(todo()?.collect?.cls), ph = new Set(NUMWORDS);
    for (const st of c?.students || []) {
      const n = String(st.name || "").replace(/\s+/g, ""); if (n.length < 2) continue;
      ph.add(n); if (n.length >= 3) ph.add(n[0] + " " + n.slice(1)); ph.add([...n].join(" "));   // 사전에 없는 이름도 글자 단위로
    }
    ph.add("<UNK>");   // 명단 밖 말·잡음은 여기로(엉뚱한 학생이 체크되지 않게)
    return JSON.stringify([...ph]);
  }
  const voskText = (t) => String(t || "").replace(/<UNK>|\[unk\]/gi, " ")
    .replace(/((?:[일이삼사오육칠팔구십]\s*)+)번/g, (m, a) => a.replace(/\s+/g, "") + "번").replace(/\s+/g, " ").trim();
  async function voskStart(onText, onPartial) {
    voskStop();
    const m = await voskModel();
    const mic = localStorage.getItem("kongi-mic") || "";
    V.stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(mic ? { deviceId: { exact: mic } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    V.ctx = new AudioContext();
    const rec = new m.KaldiRecognizer(V.ctx.sampleRate, voskGrammar());
    rec.on("result", (msg) => onText(voskText(msg.result?.text)));
    rec.on("partialresult", (msg) => onPartial(voskText(msg.result?.partial)));
    const src = V.ctx.createMediaStreamSource(V.stream), node = V.ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = (e) => { try { rec.acceptWaveform(e.inputBuffer); } catch {} };
    src.connect(node); node.connect(V.ctx.destination);
    V.rec = rec; V.node = node;
  }
  function voskStop() {
    try { V.node?.disconnect(); } catch {}
    V.stream?.getTracks().forEach((t) => t.stop()); V.ctx?.close().catch(() => {});
    try { V.rec?.remove(); } catch {}
    V.rec = V.node = V.stream = V.ctx = null;
    clearTimeout(V.unload);
    V.unload = setTimeout(() => { if (!V.rec && V.model) { try { V.model.terminate(); } catch {} V.model = null; } }, 10 * 60 * 1000);   // 10분 안 쓰면 메모리에서 내림
  }
  // 모델 받기(진행 표시는 msg 요소에)
  async function voiceGet(msg, fromFile) {
    let off = null;
    if (!fromFile) { msg.textContent = "음성 인식 파일을 받는 중… 0%"; A.onVoiceProgress?.((got, total) => { if (off !== false) msg.textContent = `음성 인식 파일을 받는 중… ${total ? Math.round(got / total * 100) + "%" : Math.round(got / 1048576) + "MB"}`; }); }
    const r = await (fromFile ? A.voiceImport() : A.voiceDownload()).catch((e) => ({ ok: false, error: String(e) }));
    off = false;
    if (r?.ok) { msg.textContent = "✓ 음성 인식 파일을 넣었어요"; return true; }
    if (!r?.canceled) msg.textContent = fromFile ? "넣지 못했어요: " + (r?.error || "") : `받지 못했어요(${r?.error || "?"}). 학교 인터넷에서 막혔다면 [파일에서 넣기]를 써 주세요 (집에서 받은 zip 파일)`;
    return false;
  }

  /* ----- 설정: 🎥 카메라 · 마이크 고르고 시험하기(2026-12-12) -----
     카메라: 고른 것은 제출 확인의 스캔에 씀(kongi-cam). 마이크: 소리 크기 막대로 들어오는지만 봄(녹음·전송 없음).
     말로 체크(Win+H)는 Windows 기본 마이크를 쓰므로 [Windows 소리 설정]에서 바꾼다 */
  const dev = el("section"); dev.id = "devBox"; dev.dataset.acc = "🎥"; dev.dataset.accT = "카메라 · 마이크";
  const dCam = el("select"), dCamGo = el("button", "btn g sm", "켜 보기"), dVid = el("video", "dvid");
  dCam.setAttribute("aria-label", "카메라 고르기"); dCamGo.type = "button"; dVid.muted = true; dVid.playsInline = true; dVid.hidden = true;
  const dMic = el("select"), dMicGo = el("button", "btn g sm", "시험"), dMeter = el("div", "dmeter"), dBar = el("i"), dMicMsg = el("small", "hint");
  dMic.setAttribute("aria-label", "마이크 고르기"); dMicGo.type = "button"; dMeter.append(dBar); dMeter.hidden = true;
  const dSnd = el("button", "btn g sm", "Windows 소리 설정"); dSnd.type = "button"; dSnd.onclick = () => kongiApp.openWinSettings?.("sound");
  const dRow = (...xs) => { const r = el("div", "drowc"); r.append(...xs); return r; };
  // 말로 체크 방식: 콩이 음성 인식(기본) | Windows 받아쓰기
  const dVoice = el("div", "cats rseg"); dVoice.setAttribute("role", "group"); dVoice.setAttribute("aria-label", "말로 체크 방식");
  const dVoiceB = [["vosk", "콩이 음성 인식"], ["win", "Windows 받아쓰기"]].map(([k, t]) => { const b = el("button", null, t); b.type = "button"; b.dataset.k = k; b.onclick = () => { localStorage.setItem("kongi-voice", k); voicePaint(); }; return b; });
  dVoice.append(...dVoiceB);
  const dVMsg = el("small", "hint"), dVGet = el("button", "btn sm", "음성 인식 받기 (약 82MB)"), dVImp = el("button", "btn g sm", "파일에서 넣기"), dVDel = el("button", "btn g sm", "지우기");
  [dVGet, dVImp, dVDel].forEach((b) => (b.type = "button"));
  const dVRow = dRow(dVGet, dVImp, dVDel);
  async function voicePaint() {
    const k = voiceMode();
    dVoiceB.forEach((b) => { const on = b.dataset.k === k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    if (!A.voiceInfo) { dVoice.hidden = true; dVRow.hidden = true; dVMsg.textContent = "Win 키 + H 로 말하면 체크돼요."; return; }
    if (k === "win") { dVRow.hidden = true; dVMsg.textContent = "Windows 받아쓰기는 인터넷으로 인식하고 Windows 기본 마이크를 써요."; return; }
    const info = await A.voiceInfo().catch(() => ({}));
    dVRow.hidden = false; dVGet.hidden = !!info.ok; dVImp.hidden = !!info.ok; dVDel.hidden = !info.ok;
    dVMsg.textContent = info.ok ? `✓ 준비됨 · 이 컴퓨터 안에서만 인식(인터넷 X) · 위에서 고른 마이크를 써요` : "처음 한 번 음성 인식 파일을 받아야 해요(무료 공개 모델). 받은 뒤에는 인터넷 없이 돼요.";
  }
  dVGet.onclick = async () => { dVGet.disabled = dVImp.disabled = true; await voiceGet(dVMsg, false); dVGet.disabled = dVImp.disabled = false; setTimeout(voicePaint, 1500); };
  dVImp.onclick = async () => { dVGet.disabled = dVImp.disabled = true; await voiceGet(dVMsg, true); dVGet.disabled = dVImp.disabled = false; setTimeout(voicePaint, 1500); };
  dVDel.onclick = async () => { if (V.model) { try { V.model.terminate(); } catch {} V.model = null; } await A.voiceRemove?.(); voicePaint(); };
  dev.append(el("p", "lab", "📷 카메라 (실물화상기)"), dRow(dCam, dCamGo), dVid, el("p", "lab", "🎤 마이크"), dRow(dMic, dMicGo), dMeter, dMicMsg,
    el("p", "lab", "🗣 말로 체크"), dVoice, dVMsg, dVRow, dRow(dSnd));
  box.after(dev);
  K.accAdd?.(dev, () => { const o = dCam.selectedOptions[0]; return o && o.value ? o.textContent : "고르기 · 시험"; });
  let camS = null, micS = null, micAc = null, micRaf = 0;
  async function devFill(ask) {
    try {
      let ds = await navigator.mediaDevices.enumerateDevices();
      if (ask && ds.some((d) => (d.kind === "videoinput" || d.kind === "audioinput") && !d.label)) {   // 장치 이름을 보려면 한 번 켜 봐야 함
        for (const c of [{ video: true }, { audio: true }]) { const st = await navigator.mediaDevices.getUserMedia(c).catch(() => null); st?.getTracks().forEach((t) => t.stop()); }
        ds = await navigator.mediaDevices.enumerateDevices();
      }
      const cams = ds.filter((d) => d.kind === "videoinput"), mics = ds.filter((d) => d.kind === "audioinput" && d.deviceId !== "communications");
      const wantC = localStorage.getItem("kongi-cam") || "";
      dCam.replaceChildren(...(cams.length ? cams.map((d, i) => Object.assign(el("option", null, d.label || `카메라 ${i + 1}`), { value: d.deviceId })) : [Object.assign(el("option", null, "카메라가 없어요"), { value: "" })]));
      if (cams.some((d) => d.deviceId === wantC)) dCam.value = wantC;
      const wantM = dMic.value || localStorage.getItem("kongi-mic") || "";
      dMic.replaceChildren(...(mics.length ? mics.map((d, i) => Object.assign(el("option", null, (d.deviceId === "default" ? "기본: " : "") + (d.label.replace(/^(Default|기본값) - /, "") || `마이크 ${i + 1}`)), { value: d.deviceId })) : [Object.assign(el("option", null, "마이크가 없어요"), { value: "" })]));
      if (mics.some((d) => d.deviceId === wantM)) dMic.value = wantM;
      dCamGo.disabled = !cams.length; dMicGo.disabled = !mics.length;
      if (!mics.length) dMicMsg.textContent = "소리를 받을 장치가 없어요. 마이크가 든 웹캠·실물화상기를 꽂으면 여기에 보여요.";
    } catch { dMicMsg.textContent = "장치를 읽지 못했어요."; }
  }
  function camStop() { camS?.getTracks().forEach((t) => t.stop()); camS = null; dVid.srcObject = null; dVid.hidden = true; dCamGo.textContent = "켜 보기"; }
  async function camStart() {
    camStop(); stopScan?.();
    try { camS = await navigator.mediaDevices.getUserMedia({ video: dCam.value ? { deviceId: { exact: dCam.value } } : true }); dVid.srcObject = camS; dVid.hidden = false; await dVid.play().catch(() => {}); dCamGo.textContent = "끄기"; }
    catch (e) { K.toast(/NotReadable|TrackStart/i.test(e?.name || "") ? "카메라를 다른 프로그램이 쓰고 있어요" : "카메라를 켜지 못했어요"); }
  }
  function micStop() { cancelAnimationFrame(micRaf); micS?.getTracks().forEach((t) => t.stop()); micS = null; micAc?.close().catch(() => {}); micAc = null; dMeter.hidden = true; dMicGo.textContent = "시험"; }
  async function micStart() {
    micStop();
    try {
      micS = await navigator.mediaDevices.getUserMedia({ audio: dMic.value ? { deviceId: { exact: dMic.value } } : true });
      micAc = new AudioContext(); const an = micAc.createAnalyser(); an.fftSize = 512; micAc.createMediaStreamSource(micS).connect(an);
      const buf = new Uint8Array(an.fftSize); let peak = 0, t0 = Date.now();
      dMeter.hidden = false; dMicGo.textContent = "끄기"; dMicMsg.textContent = "말해 보세요. 막대가 움직이면 들어와요.";
      const tick = () => {
        an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128));
        const lv = Math.min(1, m / 64); peak = Math.max(peak, lv); dBar.style.width = Math.round(lv * 100) + "%";
        if (Date.now() - t0 > 4000) dMicMsg.textContent = peak > 0.08 ? "✓ 소리가 들어와요." : "소리가 거의 안 들어와요. 다른 마이크를 고르거나 Windows 소리 설정을 봐 주세요.";
        micRaf = requestAnimationFrame(tick);
      };
      tick();
    } catch { dMicMsg.textContent = "마이크를 켜지 못했어요. Windows 설정 → 개인 정보 → 마이크에서 앱 허용을 확인해 주세요."; }
  }
  dCamGo.onclick = () => (camS ? camStop() : camStart());
  dMicGo.onclick = () => (micS ? micStop() : micStart());
  dCam.onchange = () => { localStorage.setItem("kongi-cam", dCam.value); if (camS) camStart(); };
  dMic.onchange = () => { localStorage.setItem("kongi-mic", dMic.value); if (micS) micStart(); };
  // 칸을 펼치면 장치 목록을 새로, 접거나 설정을 떠나면 카메라·마이크를 끔
  new MutationObserver(() => { if (dev.classList.contains("open")) { devFill(true); voicePaint(); } else { camStop(); micStop(); } }).observe(dev, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(() => { if ($('[data-view="set"]').hidden) { camStop(); micStop(); } }).observe($('[data-view="set"]'), { attributes: true, attributeFilter: ["hidden"] });
  navigator.mediaDevices?.addEventListener?.("devicechange", () => { if (dev.classList.contains("open")) devFill(false); });

  /* ----- 명단 넣기·고치기 화면 ----- */
  const rv = el("div"); rv.dataset.view = "roster"; rv.hidden = true;
  const rKind = el("div", "cats rseg"); rKind.setAttribute("role", "group"); rKind.setAttribute("aria-label", "명단 종류");
  let rk = "student";
  const rKindB = Object.entries(KIND).map(([k, v]) => { const b = el("button", null, v); b.type = "button"; b.dataset.k = k; b.onclick = () => setRk(k); return b; });
  rKind.append(...rKindB);
  const rName = el("input"); rName.type = "text"; rName.id = "rName";
  const rText = el("textarea", "memo"); rText.id = "rText"; rText.rows = 10;
  const rPrev = el("p", "hint");
  const rDel = el("button", "btn g", "명단 지우기"), rCancel = el("button", "btn g", "취소"), rSave = el("button", "btn", "저장");
  const rActs = el("div", "acts"); rActs.append(rDel, rCancel, rSave);
  const lab = (f, t) => { const l = el("label", null, t); l.htmlFor = f; return l; };
  const rNameLab = lab("rName", ""), rTextLab = lab("rText", "");
  rv.append(rKind, rNameLab, rName, rTextLab, rText, rPrev, rActs);
  $("#panel .pb").append(rv);
  function setRk(k) {
    rk = k; rKindB.forEach((b) => { const on = b.dataset.k === k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    const st = k === "staff";
    rNameLab.textContent = st ? "명단 이름" : "학급 이름";
    rName.placeholder = st ? "예: 6학년 교사, 전체 교직원" : "예: 3-2, 5학년 1반 과학";
    rTextLab.textContent = st ? "교직원 (번호 이름 · 부서는 적어도 되고 안 적어도 돼요)" : "학생 (번호 이름)";
    rText.placeholder = st ? "한 줄에 한 명: 1 김교사 교무부\n이름만 한 줄씩 적으면 번호는 1번부터 저절로 붙어요." : "한 줄에 한 명: 1 김민준\n엑셀·나이스에서 번호·이름 칸을 복사해 붙여 넣어도 돼요.";
    rText.dispatchEvent(new Event("input"));
  }
  let editing = null;
  rText.addEventListener("input", () => { const s = parseRoster(rText.value, rk === "staff"); rPrev.textContent = s.length ? `${s.length}명 · ${s[0].no}번 ${s[0].name} … ${s[s.length - 1].no}번 ${s[s.length - 1].name}` : "";
    const sim = similarOf(s).pairs; if (sim.length) rPrev.textContent += ` · ⚠ 비슷한 이름: ${similarText(sim)} — 말로 체크 때 번호로 말하면 정확해요`; });
  let rBack = null;   // 할 일 화면의 '＋ 명단 넣기'로 왔으면 저장 뒤 그 화면으로
  function openRosterEdit(id, kind, back) {
    editing = id; rBack = back || null; const c = id ? cls(id) : null;
    rName.value = c ? c.name : ""; rText.value = c ? c.students.map((s) => `${s.no} ${s.name}` + (s.dept ? " " + s.dept : "")).join("\n") : "";
    rDel.hidden = !c; setRk(c ? kindOf(c) : kind || "student");
    K.togglePanel(true); K.view("roster"); setTimeout(() => (c ? rText : rName).focus(), 30);
  }
  const rDone = (newId) => { if (rBack) { const f = rBack; rBack = null; f(newId); } else { K.view("set"); K.accOpen?.("rosterBox"); } };
  rCancel.onclick = () => rDone(null);
  rSave.onclick = () => {
    const name = rName.value.trim(), students = parseRoster(rText.value, rk === "staff");
    if (!name) { rName.focus(); K.toast("명단 이름을 적어 주세요"); return; }
    if (!students.length) { rText.focus(); K.toast("한 명 이상 적어 주세요"); return; }
    let id = editing;
    if (editing) Object.assign(cls(editing), { name, students, kind: rk }); else { id = newId(); roster.classes.push({ id, name, students, kind: rk }); }
    rosterTab = rk; saveRoster(); rDone(id); K.toast(`${name} 명단 ${students.length}명을 저장했어요`);
  };
  rDel.onclick = () => {
    const c = cls(editing); if (!c) return;
    const before = JSON.parse(JSON.stringify(roster));
    roster.classes = roster.classes.filter((x) => x.id !== c.id); saveRoster(); rDone(null);
    K.toast(`${c.name} 명단을 지웠어요`, "되돌리기", () => { roster = before; saveRoster(); }, 7000);
  };

  /* ----- 할 일 넣기·고치기 화면: [자료 제출] 스위치 + 명단 드롭다운(시안 2026-12-12) -----
     켜면 그 할 일에 체크표가 생긴다(collect). 학생 명단을 고르면 분류는 학급, 교직원 명단이면 학교(선생님이 다시 고칠 수 있음) */
  function collectBox(where, catPick) {
    const root = el("div", "cbox");
    const top = el("label", "cbtop"); const on = el("input"); on.type = "checkbox"; on.setAttribute("role", "switch");
    const sel = el("select"); sel.setAttribute("aria-label", "명단 고르기");
    top.append(on, el("i"), el("b", null, "자료제출 모드 켜기"));
    const head = el("div", "cbhead"); head.append(top, sel);
    const body = el("div", "cbbody");
    const info = el("p", "cbinfo");
    const file = el("input"); file.type = "file"; file.accept = ".hwpx";
    const pick = el("label", "btn g sm filebtn", "📄 한글 양식 고르기"); pick.append(file);
    const fname = el("small", "hint");
    const acts = el("div", "acts left"); acts.append(pick);
    body.append(info, acts, fname);
    root.append(head, body);
    let form = null, prev = null;
    function fill(cur) {
      const groups = Object.entries(KIND).map(([k, v]) => {
        const g = el("optgroup"); g.label = v;
        roster.classes.filter((c) => kindOf(c) === k).forEach((c) => g.append(Object.assign(el("option", null, `${c.name} (${c.students.length}명)`), { value: c.id })));
        return g;
      }).filter((g) => g.children.length);
      const add = Object.assign(el("option", null, "＋ 명단 넣기"), { value: "+" });
      sel.replaceChildren(...groups, add);
      if (cur && cls(cur)) sel.value = cur; else if (roster.classes[0]) sel.value = roster.classes[0].id;
      prev = sel.value;
    }
    function paint() {
      const c = cls(sel.value), onv = on.checked;
      root.classList.toggle("on", onv); body.hidden = !onv; sel.disabled = !onv;
      info.textContent = c ? `${c.name} ${c.students.length}명` : "명단을 골라 주세요";
      pick.hidden = !c;
    }
    function autoCat() { const c = cls(sel.value); if (c && catPick) catPick.set(kindOf(c) === "staff" ? "school" : "class"); }
    on.onchange = () => {
      if (on.checked && !roster.classes.length) { on.checked = false; goAdd(); return; }
      paint(); if (on.checked) autoCat();
    };
    function goAdd() {   // 명단이 없거나 '＋ 명단 넣기' → 명단 화면에 갔다가 저장하면 이 화면으로 돌아옴
      openRosterEdit(null, "student", (id) => { if (where === "add") addViewKeep(); K.view(where); fill(id || prev); if (id) { on.checked = true; autoCat(); } paint(); });
    }
    sel.onchange = () => { if (sel.value === "+") { sel.value = prev; goAdd(); return; } prev = sel.value; paint(); autoCat(); };
    file.addEventListener("change", async () => {
      const f = file.files[0]; file.value = ""; if (!f) return;
      form = { bytes: new Uint8Array(await f.arrayBuffer()), name: f.name }; fname.textContent = "📄 " + f.name;
    });
    return {
      root,
      reset(collect) { on.checked = !!collect; fill(collect?.cls); form = null; fname.textContent = ""; paint(); },
      value() { return on.checked && cls(sel.value) ? sel.value : null; },
      takeForm() { const f = form; form = null; fname.textContent = ""; return f; },
    };
  }
  // 넣기 화면
  const addBox = collectBox("add", K.cats?.m);
  $('[data-view="add"] .acts')?.before(addBox.root);
  const addView = $('[data-view="add"]');
  function addViewKeep() { addView.dataset.keep = "1"; }
  new MutationObserver(() => { if (!addView.hidden && !addView.dataset.keep) addBox.reset(null); delete addView.dataset.keep; }).observe(addView, { attributes: true, attributeFilter: ["hidden"] });
  let addKey = null, addForm = null;
  K.hooks.addExtra = () => { addKey = null; addForm = null; const id = addBox.value(); if (!id) return {}; addKey = Math.random().toString(36).slice(2); addForm = addBox.takeForm(); return { collect: { cls: id, sub: {}, key: addKey } }; };
  K.hooks.addReset = () => {
    const form = addForm, key = addKey; addForm = null; addKey = null; addBox.reset(null);
    if (form && key) setTimeout(() => { const t = K.todos.find((x) => x.collect?.key === key); if (t) openHwpx(t.id, "list", form); }, 50);
  };
  // 고치기 화면: 이미 넣은 일정에도 켜고 끔
  const editBox = collectBox("edit", K.cats?.e);
  $('[data-view="edit"] .acts')?.before(editBox.root);
  K.hooks.editOpen = (t) => editBox.reset(t.collect);
  K.hooks.editSave = (t, patch) => {
    const id = editBox.value(), had = t.collect, form = id ? editBox.takeForm() : null;
    if (!id && had) {   // 끄기: 체크 기록도 지움(되돌리기)
      patch.collect = null;
      const n = Object.keys(had.sub || {}).length;
      return () => K.toast(n ? `자료제출 모드를 껐어요 (체크 ${n}명 기록 지움)` : "자료제출 모드를 껐어요", "되돌리기", () => K.updTodo(t.id, { collect: had }), 7000);
    }
    if (id && (!had || had.cls !== id)) {
      const n = had ? Object.keys(had.sub || {}).length : 0;
      patch.collect = { cls: id, sub: {}, key: had?.key || Math.random().toString(36).slice(2) };
      return () => { K.toast(had ? `명단을 바꿨어요${n ? ` (체크 ${n}명 기록은 지움)` : ""}` : "자료제출 모드를 켰어요. 목록에서 체크표를 열 수 있어요", had ? "되돌리기" : null, () => K.updTodo(t.id, { collect: had }), 7000); if (form) openHwpx(t.id, "list", form); };
    }
    if (form) return () => { K.toast("고쳤어요"); openHwpx(t.id, "list", form); };
    return null;
  };

  /* ----- 목록 꼬리표·세부 보기·알림 ----- */
  const stat = (t) => { const c = cls(t.collect?.cls); const total = c ? c.students.length : 0; const n = c ? c.students.filter((s) => t.collect.sub?.[s.no]).length : 0; return { c, total, n, left: total - n }; };
  // 목록 줄: [21/25명] [미제출 4] (시안 2026-12-12)
  K.hooks.badge = (t) => {
    if (!t.collect) return null;
    const s = stat(t); if (!s.c) return el("span", "cchip", "명단 없음");
    const w = el("span", "cchips"); w.dataset.side = "right";
    // B안(2026-12-12): 제목 줄엔 미제출 수만 작게 [✗5], 다 내면 [✓]
    if (s.left && !t.done) w.append(el("span", "cchip left", `✗${s.left}`)); else w.append(el("span", "cchip ok", "✓"));
    w.title = `${s.c.name} 제출 ${s.n}명 · 미제출 ${s.left}명`; return w;
  };
  /* ----- 수업모드: 목록의 할 일·학생 이름을 흐리게(교실 TV 로 화면이 보일 때) ----- */
  const cm = el("label", "cmode"); const cmIn = el("input"); cmIn.type = "checkbox"; cmIn.setAttribute("aria-label", "수업모드: 할 일과 학생 이름 흐리게");
  cm.title = "수업모드: 할 일과 학생 이름을 흐리게 해요"; cm.append(el("span", null, "수업모드"), cmIn, el("i"));
  const setCm = (on) => { cmIn.checked = on; document.documentElement.classList.toggle("classmode", on); localStorage.setItem("kongi-classmode", on ? "1" : "0"); };
  cmIn.onchange = () => { setCm(cmIn.checked); K.toast(cmIn.checked ? "수업모드: 할 일과 이름을 흐리게 했어요" : "수업모드를 껐어요"); };
  setCm(localStorage.getItem("kongi-classmode") === "1");
  $("#panel .ph b")?.after(cm);
  K.hooks.detail = (t) => {
    if (!t.collect) return null;
    const s = stat(t), r = el("div", "drow"), d = el("div", "dv crow");
    if (!s.c) d.append(el("span", null, "명단이 지워졌어요"));
    if (s.c) {
      // 펼친 곳: 1-1 [✓ 제출 3] [✗ 미제출 2] [제출 확인] (B안 2026-12-12). 한글 양식은 고치기 → 자료 제출에서
      d.append(el("span", null, s.c.name), el("span", "cchip ok", `✓ 제출 ${s.n}`), el("span", "cchip left", `✗ 미제출 ${s.left}`), el("i", "crsp"));
      const b = el("button", "btn sm", "제출 확인"); b.type = "button"; b.onclick = (e) => { e.stopPropagation(); openCollect(t.id); };
      d.append(b);
    }
    r.append(el("span", "di", "🧾"), d); return r;
  };
  K.hooks.alertExtra = (t) => { if (!t.collect) return ""; const s = stat(t); return s.c && s.left ? ` · 미제출 ${s.left}명` : ""; };

  /* ----- 체크표 화면 ----- */
  const showNames = true;   // 체크표는 늘 번호와 이름을 함께(2026-12-12: 번호·이름을 외우지 않아도 누가 안 냈는지 보이게). 교실 TV 로 보일 땐 수업모드로 흐리게
  let cur = null;   // 지금 체크하는 할 일 id (null 이면 카메라 확인만)
  const cv = el("div", "collect"); cv.dataset.view = "collect"; cv.hidden = true;
  const cHead = el("div", "chead"), cTitle = el("b"), cSub = el("small");
  cHead.append(cTitle, cSub);
  const tools = el("div", "ctools");
  // 체크하기(2026-12-12): [📷 스캔] [🎤 말로 체크] — 줄을 눌러 바로 체크하는 것은 단추 없이 늘 됨. 한글 양식 단추는 뺌
  const bScan = el("button", "btn sm", "📷 스캔"), bSay = el("button", "btn sm", "🎤 말로 체크"), bCopy = el("button", "btn g sm", "미제출 복사");
  [bScan, bSay, bCopy].forEach((b) => (b.type = "button"));
  tools.append(bScan, bSay, bCopy);
  const grid = el("div", "cgrid"); grid.setAttribute("role", "group"); grid.setAttribute("aria-label", "학생 번호 체크");
  // 말로 체크(0.3.12): 보이는 입력칸이 있어야 Windows 받아쓰기(Win+H)가 글을 넣는다. [말로 체크]를 누르면 Win+H 를 대신 눌러 줌.
  // 들은 말(번호나 이름)은 Enter 없이 잠깐 뒤 바로 체크
  const say = el("div", "csay");
  const sayIn = el("input", "csayin"); sayIn.type = "text"; sayIn.placeholder = "말하면 여기에 글이 들어와요"; sayIn.setAttribute("aria-label", "말로 체크: 번호나 이름"); sayIn.autocomplete = "off";
  const sayMic = el("button", "btn sm", "🎤 다시 듣기"); sayMic.type = "button";
  const sayEnd = el("button", "btn g sm", "끝"); sayEnd.type = "button";
  const sayText = el("small", "csayt");
  const sayGet = el("div", "csayget"); sayGet.hidden = true;
  const sgGet = el("button", "btn sm", "음성 인식 받기 (약 82MB, 한 번만)"), sgImp = el("button", "btn g sm", "파일에서 넣기"), sgWin = el("button", "btn g sm", "Windows 받아쓰기로");
  [sgGet, sgImp, sgWin].forEach((b) => (b.type = "button")); sayGet.append(sgGet, sgImp, sgWin);
  const sayWarn = el("small", "csaywarn"); sayWarn.hidden = true;
  const sayPick = el("div", "csaypick"); sayPick.hidden = true;
  say.append(sayIn, sayText, sayMic, sayEnd, sayWarn, sayPick, sayGet);
  // 스캔 칸
  const scan = el("div", "cscan"); scan.hidden = true;
  const camSel = el("select"); camSel.setAttribute("aria-label", "카메라 고르기");
  const video = el("video"); video.muted = true; video.playsInline = true;
  const scanMsg = el("p", "hint", "");
  scan.append(camSel, video, scanMsg);
  const back = el("div", "acts"); const bBack = el("button", "btn g", "← 목록"); bBack.type = "button"; back.append(bBack);
  say.hidden = true;
  cv.append(cHead, tools, say, scan, grid, back);
  $("#panel .pb").append(cv);
  bBack.onclick = () => { stopScan(); sayOn(false); K.view("list"); };
  new MutationObserver(() => { if (cv.hidden) { stopScan(); if (!say.hidden) sayOn(false); } }).observe(cv, { attributes: true, attributeFilter: ["hidden"] });

  const todo = () => K.todos.find((x) => x.id === cur) || null;
  function openCollect(id) {
    cur = id; sayOn(false); K.togglePanel(true); K.view("collect"); paint();
    if (!id) startScan();   // 설정의 '카메라 확인'
  }
  function paint() {
    const t = todo(), c = t ? cls(t.collect?.cls) : null;
    tools.hidden = grid.hidden = !t; if (!t) say.hidden = true;
    if (!t) { cTitle.textContent = "카메라 확인"; cSub.textContent = "실물화상기를 USB 로 연결하고 아래에서 골라요. 화면이 보이면 쓸 수 있어요."; return; }
    const s = stat(t);
    cTitle.textContent = t.title; cSub.textContent = c ? `${c.name} · 제출 ${s.n}/${s.total} · 미제출 ${s.left}명` : "명단이 지워졌어요";
    // 한 줄에 번호·이름·상태. 미제출 학생이 위, 낸 학생은 아래(체크하면 바로 아래로 내려감)
    grid.replaceChildren();
    const list = c ? [...c.students].sort((a, b) => a.no - b.no) : [];
    const left = list.filter((st) => !t.collect.sub?.[st.no]), done = list.filter((st) => t.collect.sub?.[st.no]);
    const row = (st, on) => {
      const b = el("button", "cno" + (on ? " on" : "")); b.type = "button";
      b.append(el("b", null, String(st.no)), el("small", null, (st.name || "") + (st.dept ? " · " + st.dept : "")), el("i", null, on ? "✓ 냈어요" : "미제출"));
      b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", `${st.no}번 ${st.name || ""} ${on ? "제출함" : "미제출"}`);
      b.onclick = () => mark([st.no], !on, "tap"); return b;
    };
    if (left.length) grid.append(el("p", "csec", `미제출 ${left.length}명`), ...left.map((st) => row(st, false)));
    if (done.length) grid.append(el("p", "csec ok", `냈어요 ${done.length}명`), ...done.map((st) => row(st, true)));
  }
  // nos 번호들을 제출(on=true)/미제출로. 되돌리기 알림
  function mark(nos, on, how) {
    const t = todo(); if (!t) return;
    const c = cls(t.collect.cls); const valid = nos.filter((n) => c?.students.some((s) => s.no === n));
    if (!valid.length) { K.toast("명단에 없는 번호예요"); return; }
    const before = { ...(t.collect.sub || {}) }, sub = { ...before };
    valid.forEach((n) => { if (on) sub[n] = sub[n] || Date.now(); else delete sub[n]; });
    t.collect = { ...t.collect, sub }; K.save(); K.render(); paint();
    const s = stat(t);
    if (how !== "tap") {
      const who = valid.map((n) => n + "번" + (showNames ? " " + nameOf(c, n) : "")).join(", ");
      K.toast(`${who} ${on ? "제출 ✓" : "취소"} · ${s.n}/${s.total}`, "되돌리기", () => { t.collect = { ...t.collect, sub: before }; K.save(); K.render(); paint(); }, 4000);
    }
    if (on && !s.left && !t.done) setTimeout(() => K.toast(`모두 냈어요! (${s.total}명)`, "할 일 완료로", () => { K.updTodo(t.id, { done: true, doneAt: Date.now() }); }, 8000), how === "tap" ? 0 : 1200);
  }
  bCopy.onclick = async () => {
    const t = todo(); const c = t && cls(t.collect.cls); if (!c) return;
    const left = c.students.filter((s) => !t.collect.sub?.[s.no]);
    const text = left.length ? `${t.title} 미제출: ` + left.map((s) => s.no + "번" + (showNames ? " " + s.name : "")).join(", ") : `${t.title}: 모두 냈어요`;
    try { await navigator.clipboard.writeText(text); K.toast("복사했어요" + (showNames ? "" : " (번호만)")); } catch { K.toast("복사하지 못했어요"); }
  };

  /* ----- 번호로 체크: 적거나 Win+H 로 말하기 ----- */
  const NUMW = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9, 십: 10 };
  function koNum(w) {   // "이십삼" → 23, "십이" → 12
    if (!/^[일이삼사오육칠팔구십]+$/.test(w)) return null;
    let n = 0, cur = 0;
    for (const ch of w) { if (ch === "십") { n += (cur || 1) * 10; cur = 0; } else cur = NUMW[ch]; }
    return n + cur;
  }
  // 말로 체크 알아듣기(0.3.13): Windows 받아쓰기가 조금 틀리게 적어도 알아듣게
  //  - 번호: "3번" 외에 잘못 들린 "3분·3반·3본·3변", 한자 수 "삼번", 고유어 수 "세 번·일곱 번·열두 번"
  //  - 이름: 정확히 같거나, 띄어 써도, 성 뺀 이름, 자모가 조금 다른 이름("김민중"→김민준, 명단에서 가장 가까운 한 명일 때만)
  const NATIVE = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 서: 3, 네: 4, 넷: 4, 너: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
  const TENS = { 열: 10, 스물: 20, 스무: 20, 서른: 30 };
  const BUN = "(?:번|분|반|본|변|뻔|편)";
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ", JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ", JONG = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
  function jamo(w) {
    let o = "";
    for (const ch of w) {
      const c = ch.charCodeAt(0) - 0xac00;
      if (c < 0 || c > 11171) { o += ch; continue; }
      o += CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + (c % 28 ? JONG[c % 28] : "");
    }
    return o;
  }
  function dist(a, b) {   // 편집 거리(자모 단위)
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function parseSay(text, loose) {   // loose: 콩이 음성 인식 결과(명단 글자 중에서만 나오므로 비슷한 이름을 조금 더 너그럽게)
    const s = String(text).replace(/[.,!?]/g, " ");
    const off = /(미제출|안\s*냈|안\s*냄|안\s*낸|취소|빼|지워)/.test(s);
    const nos = new Set(), named = new Set();   // nos: 번호로 들은 것, named: 이름으로 들은 것
    for (const m of s.matchAll(new RegExp("(\\d{1,2})\\s*(?:" + BUN + "|$|\\s|와|과|,|하고|이랑|랑)", "g"))) nos.add(parseInt(m[1], 10));
    for (const m of s.matchAll(new RegExp("([일이삼사오육칠팔구십]{1,4})\\s*" + BUN, "g"))) { const n = koNum(m[1]); if (n) nos.add(n); }
    for (const m of s.matchAll(new RegExp("(열|스물|스무|서른)?\\s*(하나|한|둘|두|셋|세|서|넷|네|너|다섯|여섯|일곱|여덟|아홉)?\\s*" + BUN, "g"))) {
      if (!m[1] && !m[2]) continue;
      if (!m[1] && (m[2] === "서" || m[2] === "너") && !/[번]/.test(m[0])) continue;   // "서", "너"는 "번"일 때만
      const n = (m[1] ? TENS[m[1]] : 0) + (m[2] ? NATIVE[m[2]] : 0); if (n) nos.add(n);
    }
    for (const m of s.matchAll(/(\d{1,2})\s*[~-]\s*(\d{1,2})\s*번?/g)) { const a = +m[1], b = +m[2]; if (b > a && b - a < 40) for (let i = a; i <= b; i++) nos.add(i); }
    const flat = s.replace(/[\s\d]+/g, " ").replace(/(번|분|반)\b/g, " ");
    const words = flat.replace(/\s+/g, "");
    const t = todo(), c = t && cls(t.collect.cls);
    if (c) {
      const list = c.students.map((st) => ({ st, nm: String(st.name || "").replace(/\s+/g, "") })).filter((x) => x.nm.length >= 2);
      for (const { st, nm } of list) {
        if (words.includes(nm)) { named.add(st.no); continue; }
        const given = nm.length >= 3 ? nm.slice(1) : "";
        if (given && words.includes(given) && list.filter((x) => x.nm.includes(given)).length === 1) named.add(st.no);
      }
      // 비슷한 이름: 들은 글을 이름 길이만큼 잘라 자모 거리로 비교, 가장 가까운 학생이 하나뿐일 때만
      const syl = [...words];
      for (let L = 2; L <= 5; L++) for (let i = 0; i + L <= syl.length; i++) {
        const piece = jamo(syl.slice(i, i + L).join(""));
        let best = 9, who = [];
        for (const { st, nm } of list) {
          if ([...nm].length !== L) continue;
          const d = dist(piece, jamo(nm));
          if (d < best) { best = d; who = [st]; } else if (d === best) who.push(st);
        }
        const lim = L === 2 ? 1 : loose ? 3 : 2;
        if (best <= lim && who.length === 1) named.add(who[0].no);
      }
    }
    const num = new Set([...nos].filter((n) => n > 0 && n < 100));
    return { nos: [...new Set([...num, ...named])], num, named, on: !off };
  }  // 비슷한 이름 찾기(0.4.1): 이름이 같거나 자모 하나만 다른 학생끼리(이서연·이서현, 김민준·김민중). 번호 → 비슷한 번호들
  function similarOf(students) {
    const list = (students || []).map((st) => ({ no: st.no, name: String(st.name || "").replace(/\s+/g, "") })).filter((x) => x.name.length >= 2);
    const map = new Map(), pairs = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.name !== b.name && ([...a.name].length !== [...b.name].length || dist(jamo(a.name), jamo(b.name)) > 1)) continue;
      pairs.push([a, b]);
      for (const [x, y] of [[a, b], [b, a]]) { if (!map.has(x.no)) map.set(x.no, new Set()); map.get(x.no).add(y.no); }
    }
    return { map, pairs };
  }
  const similarText = (pairs) => pairs.slice(0, 4).map(([a, b]) => `${a.name}(${a.no}번)·${b.name}(${b.no}번)`).join(", ") + (pairs.length > 4 ? ` 외 ${pairs.length - 4}쌍` : "");


  const SAY_HINT = "번호나 이름을 말하세요 (예: \"3번 7번\", \"김민준\", \"3번 취소\")";
  // 받아쓰기 글은 조각조각 들어오고, 한글은 조합 중일 수 있다 → 0.4초마다 보고, 글이 1.2초 그대로이고 조합이 끝났으면 체크
  let sayPoll = null, composing = false, lastV = "", heardAt = 0;
  // 비슷한 이름(0.4.1): 이름만 들었는데 비슷한 이름이 있으면 체크하지 않고 후보 단추를 띄움 → 단추를 누르거나 번호를 말하면 체크.
  // 번호와 이름을 함께 말하면 번호를 믿고, 이름이 다르면 알려만 줌
  let pick = null;   // { nos: [후보 번호], on }
  function clearPick() { pick = null; sayPick.hidden = true; sayPick.replaceChildren(); if (!say.hidden && voiceMode() === "win") setTimeout(() => sayIn.focus(), 0); }
  function showPick(nos, on, heard) {
    const c = cls(todo()?.collect?.cls); if (!c) return;
    pick = { nos, on };
    sayPick.replaceChildren(el("small", null, `"${heard}" — 비슷한 이름이 있어요. 누구인가요? (번호로 말해도 돼요)`));
    for (const n of nos) {
      const b = el("button", "btn sm", `${n}번 ${nameOf(c, n)}`); b.type = "button";
      b.onclick = () => { clearPick(); mark([n], on, "say"); sayText.textContent = `✓ ${n}번 ${nameOf(c, n)}${on ? "" : " 취소"}`; };
      sayPick.append(b);
    }
    const x = el("button", "btn g sm", "아무도 아님"); x.type = "button"; x.onclick = () => { clearPick(); sayText.textContent = SAY_HINT; };
    sayPick.append(x); sayPick.hidden = false;
  }
  function sayApply(force, text) {
    const v = (text ?? sayIn.value).trim(); if (!v) return;
    const r = parseSay(v, text != null);
    const c = cls(todo()?.collect?.cls);
    const label = (n) => n + "번 " + nameOf(c, n);
    const inList = (n) => c?.students.some((x) => x.no === n);
    // 후보 단추가 떠 있을 때 번호를 말하면 그 학생으로
    if (pick && r.num.size) {
      const hit = [...r.num].find((n) => pick.nos.includes(n));
      if (hit != null) { const on = pick.on; clearPick(); mark([hit], on, "say"); sayIn.value = ""; lastV = ""; sayText.textContent = `"${v}" → ${label(hit)}${on ? "" : " 취소"}`; return; }
    }
    if (!r.nos.length) { if (force) { sayText.textContent = `"${v}" — 번호나 이름을 못 찾았어요`; sayIn.value = ""; lastV = ""; } return; }
    sayIn.value = ""; lastV = "";
    let use = [], note = "";
    if (r.num.size) {
      use = [...r.num];
      const other = [...r.named].filter((n) => !r.num.has(n));
      if (other.length && r.num.size === 1 && inList(use[0])) { const nm = nameOf(c, use[0]), ch = nm.charCodeAt(nm.length - 1) - 0xac00; note = ` · ${use[0]}번은 ${nm}${ch >= 0 && ch < 11172 && ch % 28 ? "이에요" : "예요"} (들은 이름: ${other.map((n) => nameOf(c, n)).join(", ")})`; }
    } else {
      const sim = similarOf(c?.students).map;
      const amb = [...r.named].filter((n) => sim.get(n)?.size);
      use = [...r.named].filter((n) => !sim.get(n)?.size);
      if (amb.length) { const group = [...new Set(amb.flatMap((n) => [n, ...sim.get(n)]))].sort((x, y) => x - y); showPick(group, r.on, v); }
    }
    if (use.length) { clearPick(); mark(use, r.on, "say"); }
    const who = use.filter(inList).map(label).join(", ");
    if (use.length || !pick) sayText.textContent = `"${v}" → ${who || "명단에 없음"}${r.on ? "" : " 취소"}${note}`;
  }

  function sayTick() {
    const v = sayIn.value.trim();
    if (v !== lastV) { lastV = v; heardAt = Date.now(); return; }
    if (!v || composing || Date.now() - heardAt < 1200) return;
    if (parseSay(v).nos.length) sayApply(false);
    else if (Date.now() - heardAt > 4000) sayApply(true);   // 4초 지나도 못 알아들으면 비우고 다시
  }
  sayIn.addEventListener("compositionstart", () => { composing = true; });
  sayIn.addEventListener("compositionend", () => { composing = false; heardAt = Date.now(); });
  sayIn.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); sayApply(true); } });
  async function listen() {
    sayIn.focus();
    const A = window.kongiApp;
    if (A?.voiceStart) {
      sayText.textContent = "받아쓰기를 켜는 중…";
      const ok = await A.voiceStart().catch(() => false);
      setTimeout(() => sayIn.focus(), 50);
      sayText.textContent = ok ? SAY_HINT : "입력칸을 누르고 Win 키 + H 를 눌러 주세요";
    } else sayText.textContent = "입력칸을 누르고 Win 키 + H 를 눌러 주세요";
  }
  let sayRun = 0;
  async function sayOn(on) {
    say.hidden = !on; bSay.textContent = on ? "🎤 말로 체크 끝" : "🎤 말로 체크"; bSay.classList.toggle("g", on);
    clearInterval(sayPoll); sayPoll = null; composing = false; voskStop(); sayGet.hidden = true; clearPick();
    const simP = similarOf(cls(todo()?.collect?.cls)?.students).pairs;
    sayWarn.hidden = !on || !simP.length; sayWarn.textContent = simP.length ? `⚠ 비슷한 이름: ${similarText(simP)} — 번호로 말하면 정확해요` : "";
    const run = ++sayRun;
    if (!on) { sayIn.blur(); return; }
    sayIn.value = ""; lastV = ""; sayText.textContent = SAY_HINT;
    if (voiceMode() === "win") { sayMic.hidden = false; sayIn.placeholder = "말하면 여기에 글이 들어와요"; sayPoll = setInterval(sayTick, 400); listen(); return; }
    // 콩이 음성 인식: 콩이가 마이크로 직접 듣는다(Win+H 없음). 한 마디가 끝나면 바로 체크
    sayMic.hidden = true; sayIn.placeholder = "들은 말이 여기에 보여요 (직접 써도 돼요)";
    sayText.textContent = V.model ? "마이크를 켜는 중…" : "음성 인식을 준비하는 중… (처음엔 10초쯤)";
    try {
      await voskStart((t) => { if (run !== sayRun) return; sayIn.value = ""; if (t) sayApply(true, t); }, (p) => { if (run === sayRun && p) sayIn.value = p; });
      if (run !== sayRun) { voskStop(); return; }
      sayText.textContent = "듣고 있어요 🎤 " + SAY_HINT;
    } catch (e) {
      if (run !== sayRun) return;
      voskStop();
      if (e?.nomodel) { sayText.textContent = "콩이 음성 인식 파일이 필요해요. 처음 한 번만 받으면 인터넷 없이 돼요."; sayGet.hidden = false; }
      else if (/NotAllowed|NotFound|NotReadable|Overconstrained/i.test(e?.name || "")) sayText.textContent = "마이크를 켜지 못했어요. 설정 → 카메라 · 마이크에서 마이크를 골라 시험해 주세요.";
      else { sayText.textContent = "음성 인식을 켜지 못했어요. [Windows 받아쓰기로]를 써 보세요."; sgGet.hidden = sgImp.hidden = true; sayGet.hidden = false; }
    }
  }
  sgGet.onclick = async () => { sgGet.disabled = sgImp.disabled = true; const ok = await voiceGet(sayText, false); sgGet.disabled = sgImp.disabled = false; if (ok && !say.hidden) sayOn(true); };
  sgImp.onclick = async () => { sgGet.disabled = sgImp.disabled = true; const ok = await voiceGet(sayText, true); sgGet.disabled = sgImp.disabled = false; if (ok && !say.hidden) sayOn(true); };
  sgWin.onclick = () => { localStorage.setItem("kongi-voice", "win"); sgGet.hidden = sgImp.hidden = false; sayOn(true); };
  sayMic.onclick = () => listen();
  sayEnd.onclick = () => sayOn(false);
  // 말로 체크 중에 줄을 눌러도 받아쓰기가 계속 들어오게 입력칸으로 다시 초점
  grid.addEventListener("click", () => { if (!say.hidden && voiceMode() === "win") setTimeout(() => sayIn.focus(), 0); });
  bSay.onclick = () => { if (say.hidden) { stopScan(); sayOn(true); } else sayOn(false); };

  /* ----- 실물화상기(USB 카메라) QR 스캔 ----- */
  let stream = null, timer = 0, lastCode = "", lastAt = 0;
  const canvas = document.createElement("canvas"), g2 = canvas.getContext("2d", { willReadFrequently: true });
  bScan.onclick = () => { if (stream) stopScan(); else { sayOn(false); startScan(); } };
  camSel.onchange = () => { localStorage.setItem("kongi-cam", camSel.value); startScan(); };
  async function listCams() {
    const ds = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
    const want = localStorage.getItem("kongi-cam") || "";
    camSel.replaceChildren(...ds.map((d, i) => Object.assign(el("option", null, d.label || `카메라 ${i + 1}`), { value: d.deviceId })));
    // 고른 적이 없으면 이름에 실물화상기·문서 카메라 느낌이 나는 것을 먼저
    const pick = ds.find((d) => d.deviceId === want) || ds.find((d) => /document|visualizer|doc ?cam|실물|ipevo|elmo|okiocam|hovercam|ezcap/i.test(d.label)) || ds[0];
    if (pick) camSel.value = pick.deviceId;
    return ds.length;
  }
  async function startScan() {
    stopScan(); scan.hidden = false; bScan.textContent = "스캔 멈추기"; scanMsg.textContent = "카메라를 켜는 중…";
    try {
      const want = camSel.value || localStorage.getItem("kongi-cam") || undefined;
      stream = await navigator.mediaDevices.getUserMedia({ video: want ? { deviceId: { exact: want }, width: { ideal: 1280 }, height: { ideal: 720 } } : { width: { ideal: 1280 }, height: { ideal: 720 } } });
      const n = await listCams();
      const tr = stream.getVideoTracks()[0]; if (tr && camSel.value !== tr.getSettings().deviceId) camSel.value = tr.getSettings().deviceId || camSel.value;
      video.srcObject = stream; await video.play().catch(() => {});
      scanMsg.textContent = (todo() ? "QR 라벨을 화면 가운데에 비춰 주세요." : "화면이 보이면 이 카메라로 스캔할 수 있어요.") + (n > 1 ? " 카메라가 여러 개면 위에서 골라요." : "");
      timer = setInterval(tick, 160);
    } catch (e) {
      const n = await listCams().catch(() => 0);
      scanMsg.textContent = !n ? "카메라를 찾지 못했어요. 실물화상기가 USB 로 연결됐는지 확인해 주세요."
        : /NotReadable|TrackStart/i.test(e?.name || "") ? "카메라를 다른 프로그램이 쓰고 있어요. 실물화상기 전용 프로그램을 잠깐 끄고 다시 눌러 주세요."
        : "카메라를 켜지 못했어요. 위에서 다른 카메라를 골라 보세요.";
      stream = null; bScan.textContent = "📷 스캔";
    }
  }
  function stopScan() {
    clearInterval(timer); timer = 0;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; video.srcObject = null; scan.hidden = true; bScan.textContent = "📷 스캔";
  }
  function tick() {
    if (!stream || video.readyState < 2 || !window.jsQR) return;
    const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
    const s = Math.min(1, 960 / w); canvas.width = Math.round(w * s); canvas.height = Math.round(h * s);
    g2.drawImage(video, 0, 0, canvas.width, canvas.height);
    const img = g2.getImageData(0, 0, canvas.width, canvas.height);
    const r = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
    if (r?.data) onCode(r.data);
  }
  function onCode(code) {
    const now = Date.now();
    if (code === lastCode && now - lastAt < 2500) return;   // 같은 라벨이 계속 비치면 한 번만
    lastCode = code; lastAt = now;
    if (!code.startsWith(QR_PREFIX)) { scanMsg.textContent = "콩이 라벨 QR 이 아니에요."; return; }
    const [cid, noS] = code.slice(QR_PREFIX.length).split("|"), no = parseInt(noS, 10), c = cls(cid);
    const t = todo();
    if (!c) { scanMsg.textContent = "이 컴퓨터에 없는 명단의 QR 이에요."; beep(false); return; }
    if (!t) { scanMsg.textContent = `읽었어요: ${c.name} ${no}번` + (showNames ? " " + nameOf(c, no) : ""); beep(true); return; }
    if (t.collect.cls !== cid) { scanMsg.textContent = `다른 명단(${c.name})의 QR 이에요.`; beep(false); return; }
    if (t.collect.sub?.[no]) { scanMsg.textContent = `${no}번은 이미 냈어요.`; beep(true, true); return; }
    beep(true); mark([no], true, "scan"); scanMsg.textContent = `${no}번 제출 ✓`;
  }
  let ac = null;
  function beep(ok, soft) {
    try { ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = ok ? (soft ? 660 : 1046) : 220; g.gain.value = soft ? 0.05 : 0.12; o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + (ok ? 0.12 : 0.3)); } catch {}
  }

  /* ----- 영구 QR 라벨 인쇄(모드 B) ----- */
  function qrSvg(text, px) {
    const q = qrcode(0, "M"); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 2, size = n + m * 2; let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  // 라벨지(A4, 폼텍·애버리 같은 흔한 규격)에 맞춘 가로형 라벨: 왼쪽 반·번호·이름, 오른쪽 QR
  function labelsHtml(c, opt) {
    const [cols, rows] = opt.grid, per = cols * rows;
    const cells = c.students.map((s) => `<div class="lb"><div class="t"><b>${s.no}번</b>${opt.names && s.name ? `<span>${esc(s.name)}</span>` : ""}<small>${esc(c.name)}</small></div><div class="q">${qrSvg(QR_PREFIX + c.id + "|" + s.no, 200)}</div></div>`);
    const pages = [];
    for (let i = 0; i < cells.length; i += per) pages.push(`<section class="pg">${cells.slice(i, i + per).join("")}</section>`);
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(c.name)} QR 라벨</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font-family:"Malgun Gothic",sans-serif;background:#eee}
.bar{position:sticky;top:0;z-index:1;background:#fff;padding:10px 14px;display:flex;gap:10px;align-items:center;border-bottom:1px solid #ccc;font-size:14px}
.bar button{flex:none;white-space:nowrap;font:inherit;padding:8px 16px;border-radius:999px;border:0;background:#2f7de0;color:#fff;font-weight:700;cursor:pointer}
.pg{width:210mm;height:297mm;margin:10px auto;background:#fff;overflow:hidden;page-break-after:always;padding:${opt.top}mm 0 0 ${opt.left}mm;
  display:grid;grid-template-columns:repeat(${cols},${opt.w}mm);grid-auto-rows:${opt.h}mm;column-gap:${opt.gx}mm;row-gap:${opt.gy}mm;align-content:start}
.lb{outline:1px dashed #bbb;outline-offset:-1px;display:flex;align-items:center;justify-content:space-between;gap:2mm;padding:0 ${opt.pad}mm;overflow:hidden}
.t{display:flex;flex-direction:column;line-height:1.15;min-width:0}
.t b{font-size:${opt.font}pt}.t span{font-size:${Math.round(opt.font * 0.75)}pt;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.t small{font-size:7pt;color:#666}
.q{flex:none}.q svg{width:${opt.qr}mm;height:${opt.qr}mm;display:block}
@media print{body{background:#fff}.bar{display:none}.pg{margin:0}.lb{outline:0}}
</style></head><body><div class="bar"><button onclick="print()">인쇄</button><span>${esc(c.name)} · ${c.students.length}명 · ${opt.name}. 인쇄 창에서 <b>배율 100%(실제 크기)</b>로 뽑아야 라벨 칸에 맞아요. 먼저 보통 종이에 뽑아 라벨지에 겹쳐 보세요. QR 안에는 학급·학생 번호만 있어요(이름 없음).</span></div>${pages.join("")}</body></html>`;
  }
  // 흔한 A4 라벨지 규격(mm): 칸 크기 w×h, 위·왼쪽 여백, 칸 사이 간격
  const LABEL_KINDS = {
    l21: { name: "21칸 (3×7, 63.5×38.1mm)", grid: [3, 7], w: 63.5, h: 38.1, top: 15.15, left: 7.25, gx: 2.5, gy: 0, qr: 30, font: 18, pad: 4 },
    l16: { name: "16칸 (2×8, 99.1×33.9mm)", grid: [2, 8], w: 99.1, h: 33.9, top: 12.9, left: 4.65, gx: 2.5, gy: 0, qr: 28, font: 22, pad: 6 },
    l40: { name: "40칸 (4×10, 52.5×29.7mm)", grid: [4, 10], w: 52.5, h: 29.7, top: 0, left: 0, gx: 0, gy: 0, qr: 23, font: 14, pad: 3 },
  };
  // 라벨 고르기 화면
  const lv = el("div"); lv.dataset.view = "labels"; lv.hidden = true;
  const lvTitle = el("h3", "sub"), lvKinds = el("div", "chips"), lvNames = el("label", "sw"), lvNameCk = el("input");
  lvNameCk.type = "checkbox"; lvNameCk.checked = true; lvNameCk.id = "lvNames"; lvNames.htmlFor = "lvNames"; lvNames.append(lvNameCk, el("b", null, " 라벨에 이름 적기"));
  const lvActs = el("div", "acts"), lvBack = el("button", "btn g", "← 설정"), lvGo = el("button", "btn", "인쇄 화면 열기");
  lvActs.append(lvBack, lvGo);
  lv.append(lvTitle, el("p", "hint", "왼쪽에 번호·이름, 오른쪽에 QR 이 있는 가로형 라벨이에요. 학기 초에 뽑아 학생에게 나눠 주면, 낼 종이에 붙여 내고 실물화상기에 비춰 체크해요. QR 에는 이름이 들어가지 않아요."), el("span", "lab", "라벨지 (A4)"), lvKinds, lvNames, lvActs);
  $("#panel .pb").append(lv);
  let lvCls = null, lvKind = localStorage.getItem("kongi-label") || "l21"; if (!LABEL_KINDS[lvKind]) lvKind = "l21";
  function paintKinds() { lvKinds.replaceChildren(...Object.entries(LABEL_KINDS).map(([k, v]) => { const b = el("button", "chip" + (k === lvKind ? " on" : ""), v.name); b.type = "button"; b.onclick = () => { lvKind = k; localStorage.setItem("kongi-label", k); paintKinds(); }; return b; })); }
  function openLabels(id) { lvCls = id; const c = cls(id); if (!c) return; lvTitle.textContent = `${c.name} QR 라벨 (${c.students.length}명)`; paintKinds(); K.view("labels"); }
  lvBack.onclick = () => { K.view("set"); K.accOpen?.("rosterBox"); };
  lvGo.onclick = async () => {
    const c = cls(lvCls); if (!c || !window.qrcode) return;
    const k = LABEL_KINDS[lvKind];
    try { await kongiApp.openPrint(labelsHtml(c, { ...k, names: lvNameCk.checked })); } catch { K.toast("인쇄 화면을 열지 못했어요"); }
  };

  /* ----- 한글(HWPX) 양식에 학생별 QR 넣기 (할 일에 묶임) -----
     양식 고르기 → 검사 → [학생별 파일 만들기] 또는 [확인본 만들기(QR 1개)].
     확인본: 견본 QR 1개와 글자 자리 〔반·번호〕〔이름〕을 넣은 1쪽 → 한글에서 칸·쪽 배치를 맞추고 저장 → 다시 고르면 그 자리·크기 그대로 만든다. */
  const hv = el("div"); hv.dataset.view = "hwpx"; hv.hidden = true;
  const hvTitle = el("h3", "sub"), hvFile = el("input"); hvFile.type = "file"; hvFile.accept = ".hwpx";
  const hvPick = el("label", "btn filebtn", "양식(.hwpx) 고르기"); hvPick.append(hvFile);
  const hvMsg = el("p", "hint hvmsg");
  const hvBack = el("button", "btn g", "← 뒤로"); hvBack.type = "button";
  const guide = el("ol", "hvguide");
  [["한글에서 양식을 열고, QR 넣을 ", "표 칸", "에 ", "QR", " 이라고만 적어 ", "한글 문서(*.hwpx)", "로 저장해요(.hwp 는 안 돼요)."],
   ["칸은 ", "가로 2cm · 세로 2.5cm 이상", "(이름을 빼면 세로 2.2cm). QR(1.5cm 이상)과 그 아래 반·번호·이름(10pt)이 그 칸 안에만 들어가고, 칸 크기와 쪽 배치는 바뀌지 않아요."],
   ["배치가 걱정되면 ", "확인본 만들기", ": QR 1개와 글자 자리 〔반·번호〕〔이름〕을 넣은 1쪽을 한글에서 열어 칸·쪽을 맞추고(QR 크기·위치를 바꿔도 돼요) 저장한 뒤, 그 파일을 다시 골라요."],
   ["", "학생별 파일 만들기", " → 학생 수만큼 쪽이 생긴 파일 하나를 저장 → ", "한글에서 열기", "로 한 번에 인쇄해요."]]
    .forEach((parts) => { const li = el("li"); parts.forEach((x, i) => x && li.append(i % 2 ? el("b", null, x) : x)); guide.append(li); });
  const hvNames = el("label", "sw"), hvNameCk = el("input"); hvNameCk.type = "checkbox"; hvNameCk.id = "hvNames";
  hvNameCk.checked = localStorage.getItem("kongi-hwpx-names") !== "0";
  hvNameCk.onchange = () => { localStorage.setItem("kongi-hwpx-names", hvNameCk.checked ? "1" : "0"); if (hvBytes) pickForm(hvBytes, hvName); };
  hvNames.htmlFor = "hvNames"; hvNames.append(hvNameCk, el("b", null, " QR 아래에 이름도 적기"));
  const hvGo = el("button", "btn", ""), hvSample = el("button", "btn g", "확인본 만들기 (QR 1개)");
  [hvGo, hvSample].forEach((b) => { b.type = "button"; b.hidden = true; });
  const hvRun = el("div", "acts left"); hvRun.append(hvGo, hvSample);
  const hvDone = el("div", "acts left hvdone"); hvDone.hidden = true;
  const hvOpen = el("button", "btn", "한글에서 열기"), hvDir = el("button", "btn g sm", "폴더 열기");
  [hvOpen, hvDir].forEach((b) => (b.type = "button")); hvDone.append(hvOpen, hvDir);
  const hvActs = el("div", "acts"); hvActs.append(hvBack);
  hv.append(hvTitle, guide, hvNames, el("p", "hint", "QR 안에는 학급·학생 번호만 들어가요(이름 없음). 이름은 종이에만 찍히고, 만든 파일은 이 컴퓨터에 저장돼요. 다른 그림(학교 로고 등)과 표는 그대로예요."), hvPick, hvMsg, hvRun, hvDone, hvActs);
  $("#panel .pb").append(hv);
  let hvTodo = null, hvCls = null, hvFrom = "list", hvBytes = null, hvName = "", hvPath = "";
  const hvT = () => K.todos.find((x) => x.id === hvTodo) || null;
  const fileOf = (p) => String(p).split(/[\\/]/).pop();
  function showDone(path, label) { hvPath = path || ""; hvDone.hidden = !hvPath; hvOpen.textContent = label || "한글에서 열기(인쇄)"; if (hvPath) hvDir.title = hvPath; }
  function msg(text, warn) { hvMsg.textContent = text; hvMsg.classList.toggle("warn", !!warn); }
  function openHwpx(todoId, from, form) {
    const t = K.todos.find((x) => x.id === todoId), c = cls(t?.collect?.cls); if (!t || !c) { K.toast("이 할 일의 명단이 없어요"); return; }
    hvTodo = todoId; hvCls = c.id; hvFrom = from; hvBytes = null; hvName = ""; hvFile.value = ""; hvGo.hidden = hvSample.hidden = true;
    const f = t.collect.form; msg(f ? `만든 파일: ${f.file || f.name}` : ""); showDone(f?.path, "한글에서 열기(인쇄)");
    hvTitle.textContent = `${t.title} · ${c.name} (${c.students.length}명)`; K.togglePanel(true); K.view("hwpx");
    if (form) pickForm(form.bytes, form.name);
  }
  hvOpen.onclick = async () => { if (!hvPath) return; const r = await kongiApp.openFile(hvPath).catch(() => "x"); if (r) K.toast(r === "없음" ? "파일이 옮겨졌거나 지워졌어요. 다시 만들어 주세요" : "한글로 열지 못했어요. 폴더 열기로 찾아 주세요"); };
  hvDir.onclick = () => { if (hvPath) kongiApp.openFile(hvPath, true).catch(() => {}); };
  hvBack.onclick = () => K.view(hvFrom === "collect" ? "collect" : "list");
  function qrPng(text) {   // 칸이 작아도 읽히게 오류 정정 L, 테두리 1칸, 글자 없이 QR 만
    const q = qrcode(0, "L"); q.addData(text); q.make();
    const n = q.getModuleCount(), b = 1, px = 12, size = (n + b * 2) * px;
    const cv = document.createElement("canvas"); cv.width = cv.height = size; const g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.fillStyle = "#000";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + b) * px, (r + b) * px, px, px);
    return new Promise((ok) => cv.toBlob(async (bl) => ok({ bytes: new Uint8Array(await bl.arrayBuffer()), w: size, h: size }), "image/png"));
  }
  const nLines = () => (hvNameCk.checked ? 2 : 1);
  hvFile.addEventListener("change", async () => {
    const f = hvFile.files[0]; hvFile.value = ""; if (!f) return;
    try { pickForm(new Uint8Array(await f.arrayBuffer()), f.name); } catch { msg("파일을 읽지 못했어요.", true); }
  });
  // 고른 양식 검사 → 단추 보이기(바로 만들지 않음)
  function pickForm(bytes, fname) {
    const c = cls(hvCls); hvGo.hidden = hvSample.hidden = true;
    try {
      hvBytes = bytes; hvName = fname;
      const r = kongiHwpx.inspect(bytes, nLines());
      hvGo.textContent = `${kindOf(c) === "staff" ? "선생님" : "학생"}별 파일 만들기 (${c?.students.length || 0}쪽)`;
      if (r.mode === "sample") {
        if (!r.ok) { msg(`확인본이에요. 견본 QR 이 ${r.qrCm}cm 라 작아요 — 한글에서 1.5cm 이상으로 키워 저장한 뒤 다시 골라 주세요.`, true); return; }
        msg(`확인본이에요(견본 QR ${r.qrCm}cm). 견본 QR 자리·크기 그대로, 〔반·번호〕〔이름〕은 학생 값으로 바꿔 만들어요.` + (r.tokens ? "" : " (글자 자리 〔반·번호〕〔이름〕이 없어 QR 만 넣어요)"));
        hvGo.hidden = false; return;
      }
      if (!r.ok) {   // 편집이 바뀌지 않게: 칸이 작으면 만들지 않음 → 칸을 키우거나 확인본으로 맞추기
        const r1 = hvNameCk.checked ? kongiHwpx.inspect(bytes, 1) : null;
        msg(`QR 칸이 작아요(지금 가로 ${r.w}cm · 세로 ${r.h}cm, QR 은 1.5cm 이상이어야 읽혀요). 한글에서 QR 칸을 가로 ${r.needW}cm · 세로 ${r.needH}cm 이상으로 키워 저장한 뒤 다시 고르거나, '확인본 만들기'로 QR 1개를 넣어 한글에서 배치를 맞춰 보세요.`
          + (r1?.ok ? " ('QR 아래에 이름도 적기'를 끄면 지금 칸에도 들어가요.)" : ""), true);
        hvSample.hidden = false; return;
      }
      msg(`QR 칸 가로 ${r.w}cm · 세로 ${r.h}cm → QR ${r.qrCm}cm. 바로 만들거나, 확인본으로 먼저 볼 수 있어요.`);
      hvGo.hidden = hvSample.hidden = false;
    } catch (e) { hvBytes = null; msg(e?.kongi ? e.message : "파일을 읽지 못했어요.", true); }
  }
  const baseName = () => hvName.replace(/\.hwpx$/i, "").replace(/-QR확인본$/, "");
  const safe = (n) => n.replace(/[\\/:*?"<>|]/g, "_");
  hvSample.onclick = async () => {
    if (!hvBytes) return; hvSample.disabled = true;
    try {
      const out = await kongiHwpx.makeSample(hvBytes, () => qrPng(QR_PREFIX + "SAMPLE|0"), nLines());
      const saved = await kongiApp.saveBytes(safe(baseName() + "-QR확인본.hwpx"), out, "한글 문서", "hwpx");
      if (!saved) { msg("저장을 취소했어요."); return; }
      msg(`확인본을 저장했어요: ${fileOf(saved)}. 한글에서 열어 QR·글자 자리와 쪽 넘침을 맞추고(칸 키우기, QR 크기 바꾸기) 저장한 뒤, 위 '양식 고르기'로 그 파일을 다시 골라 주세요.`);
      showDone(String(saved), "확인본 한글에서 열기");
    } catch (e) { msg(e?.kongi ? e.message : "확인본을 만들지 못했어요.", true); }
    finally { hvSample.disabled = false; }
  };
  hvGo.onclick = async () => {
    const c = cls(hvCls); if (!c || !hvBytes) return; hvGo.disabled = true;
    msg(`${c.students.length}쪽을 만드는 중…`);
    try {
      const items = [...c.students].sort((a, b) => a.no - b.no).map((s) => {
        const label = `${c.name} ${s.no}번`, name = hvNameCk.checked ? s.name || "" : "";
        return { no: s.no, text: QR_PREFIX + c.id + "|" + s.no, label, name, lines: [label, ...(name ? [name] : [])] };
      });
      const out = await kongiHwpx.make(hvBytes, items, qrPng);
      const saved = await kongiApp.saveBytes(safe(baseName() + `-${c.name}-QR.hwpx`), out, "한글 문서", "hwpx");
      if (!saved) { msg("저장을 취소했어요."); return; }
      const file = fileOf(saved), t = hvT();
      if (t) K.updTodo(t.id, { collect: { ...t.collect, form: { name: hvName, file, path: String(saved), at: Date.now() } } });
      msg(`${items.length}쪽짜리 파일을 저장했어요: ${file}. '한글에서 열기'로 열어 인쇄하세요.`); showDone(String(saved), "한글에서 열기(인쇄)");
      K.toast(`${c.name} ${items.length}명 QR 양식을 저장했어요`);
    } catch (e) { msg(e?.kongi ? e.message : "파일을 만들지 못했어요. 양식을 한글에서 다시 저장해 보세요.", true); }
    finally { hvGo.disabled = false; }
  };

  loadRoster();
})();
