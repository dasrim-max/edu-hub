// 콩이 메모 — 할 일 콩이(PC 프로그램) 연동용 앱. 폰에서 한 줄 적으면 PC 콩이에 들어간다(폰 메모함) + 동기화를 켰으면 내 할 일 보기·완료 체크.
// 설계: tools/kongi/폰메모함-동기화-설계.md · 서버 규칙: docs/콩이-동기화-서버.md
//
//  휴대폰·태블릿용 앱이다(PC 에서 열면 안내만. 폰 연결 QR·연결된 기기는 PC 콩이의 📱 폰 · 동기화에서).
//   - 처음 한 번: 열쇠 받기(폰 카메라로 PC 콩이 QR 찍기 → 주소 #k=, 또는 앱 안 [📷 QR 찍기]·[복구 코드 넣기]) → 쌤허브 로그인 → 기기 출입증.
//     그 뒤로는 로그인 없이(아이콘으로 열기). 아이폰 홈 화면 앱은 사파리와 저장 공간이 따로라 앱 안에서 한 번 더 연결한다.
//   - 화면 모양은 PC 할 일 콩이 목록과 같게: 분류 탭 · 상태 칸(오늘·곧·미정·지난 일정) · ＋ 한 줄 넣기 · 줄 카드.
//  서버에는 잠근 글만 간다(열쇠는 기기에만, js/kcrypto.js). 열쇠·출입증·받은 글은 이 기기에만 저장(/shared/local.js).
import { local } from "/shared/local.js";
import { h } from "/shared/ui.js";
import { ask, openModal } from "/shared/dialog.js";
import { call, SyncError } from "./api.js";
import { seal, open as unseal, aadItem, AAD_INBOX, isKeyText, normalizeRecoveryCode, keyFromRecoveryCode, groupFromCode, aadGroupItem, aadGroupName } from "./kcrypto.js";
import { voiceTodo, submitLine } from "./quick.mjs";

export const APP_SLUG = "kongi-memo";
// v1.0 2026-12-12 처음(폰 메모함 + 내 할 일 보기·완료 체크) · v1.1 PC 화면 안내
// v1.9 2026-12-18 달력: 목록 위 이번 주 띠(옆으로 밀면 다른 주, 날짜를 누르면 그날 할 일만) + [☰ | 📅] 작은 월 달력(색 점 + 그날 할 일), 날짜를 고른 채 날짜 없이 적으면 그 날로, 단계는 단계 날짜마다 "몇 번째 단계"(PC 콩이 0.6.8 달력과 같게)
// v1.8.2 2026-12-17 PC 로 가는 중인 메모를 누르면 [고치기](입력 칸에 되돌려 놓기)·[지우기] — PC 콩이가 받기 전에만(받았으면 아래 목록에서) · 한 줄 읽기(PC 콩이와 같게): 숫자 날짜(270115·27115·"27, 1, 15")와 글자 뒤 마침표 칸 나누기("영재협의회. 가나중. 27.01.15.")
// v1.8.1 2026-12-17 한 줄 읽기(PC 콩이와 같게): 학교·기관 이름과 이어진 장소("가나중학교 재능개발실")를 장소로, 쉼표로 나눠 적으면 이름은 적은 그대로(끝의 "~해 주세요·~하기"·목록 번호만 뺌), 뒤 칸은 제출처·장소("보고서 제출하기, 행정실 바구니, 27.01.15")
// v1.8 2026-12-16 폰에서도 할 일 고치기·지우기: 펼친 곳 맨 아래 [✏️ 고치기](이름·분류·중요·날짜·시각·제출처·메모·단계) [🗑 지우기](확인 뒤, 5초 되돌리기) — PC 콩이에도 그대로 반영
// v1.7 2026-12-16 음성·긴 입력도 PC 콩이처럼 제목 + 세부(참고로·안건은 등 뒤는 📝 메모, "하고·그리고"로 이은 날짜 여러 개는 📋 단계) — 보낸 메모에 단계·메모 보임, PC 가 넣은 뒤 받으면 단계 체크
// v1.6.7 2026-12-16 목록 묶음을 지난 일정·오늘·곧 셋으로(내일부터는 곧에 날짜순, 날짜 없는 것은 곧 맨 끝, PC 콩이와 같게) · 한 줄 읽기: "○○으로 보내 주세요" → "… 제출"·제출처 ○○
// v1.6.6 2026-12-15 바로가기(홈 화면) 아이콘을 콩이봇으로: 밝은 바탕 + 컴퓨터 고양이 + 파란 "메모" 말풍선(운영 교사가 시안 C 로 확인)
// v1.6.5 2026-12-15 PC 할 일 빨리 받기: 보는 동안 15초마다(전 60초), 다른 앱에서 돌아오면 바로, 위쪽 [↻ 방금/↻ 3:42] 단추(마지막 받은 시각, 누르면 지금 받기), 바뀐 것이 있을 때만 목록 다시 그리기
// v1.6.4 2026-12-15 묶음 할 일 펼친 곳을 PC 콩이와 같은 모양으로: 제목 아래 연한 줄, 단계는 연한 ✓(누르면 파랑·취소선), 다음 단계 굵게, 단계 날짜 12/16
// v1.6.3 2026-12-15 한 줄 읽기(quick.mjs): 쉼표로 나눠 적으면 정보 칸·이름 칸을 나눠 읽기, "흐르는 교실"처럼 교실이 이름의 일부면 장소로 떼지 않기 · 입력칸 안내 "할 일, 날짜, 장소"
// v1.6.2 2026-12-14 제출처에 "1까지"가 붙던 것 고침(한 줄 읽기 quick.mjs, 예전 할 일은 보여 줄 때 다듬기)
// v1.6.1 2026-12-14 분류 탭(전체 등)을 누르면 상태 칸 고른 것도 풀림(한 번에 모두 보기)
// v1.6 2026-12-14 PC 콩이와 같게: 단계를 하나씩 체크(동그라미는 "다음 단계 끝", 다 끝내면 할 일도 완료 — toggleStep 규칙), 접힌 줄에 "다음 ○○"·🔗📤📝🧾 표시,
//      펼친 곳 차례 📅→🧾→📋→📝→📤/📍→🔗, 자료 제출 [제출 확인]은 "PC 에서 명단 등록 뒤 체크" 안내
// v1.5.1 2026-12-14 PC 안내 화면 깨짐 고침(관리자가 적은 긴 바뀐 점 메모가 받기 칸을 넓혀 제목을 짓누름 → 받기 칸 폭 고정, 메모는 따로 세 줄까지)
// v1.5 2026-12-14 여는 중·연결 화면에 콩이 5마리(열 때마다 돌아가며, 무대 안을 걸어 다님)
// v1.4 2026-12-14 한 줄 읽기: 받는 사람·곳을 제출처로(📤 제출처: 교무부장, 님은 빼고 선생님은 그대로), 이름 다듬기("제출해주세요 계획서" → "계획서 제출")
// v1.3 2026-12-14 PC 안내: 할 일 콩이 Windows 받기(관리자가 넣는 버전별 링크, 지난 버전 보기)·두 화면 미리 보기·연결 4단계
// v1.2 2026-12-14 PC 할 일 콩이와 같은 모양(분류 탭·상태 칸·줄 카드), 휴대폰·태블릿 전용(PC 는 안내만), 앱 안 QR 찍기·복구 코드 넣기, 연결 직후 [앱으로 설치] 크게, 열려 있는 동안 1분마다 받기
export const APP_VERSION = "1.9";

const store = local(APP_SLUG);
const $ = (s) => document.querySelector(s);
const show = (name) => document.querySelectorAll("[data-view]").forEach((v) => { v.hidden = v.dataset.view !== name; });
const toast = (t, o) => window.SSUI?.toast?.(t, o);
const WDN = "일월화수목금토";
const dayGap = (v) => { const [y, m, d] = v.split("-").map(Number); const t = new Date(); return Math.round((new Date(y, m - 1, d) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); };
const CAT_NAME = { me: "개인", school: "학교", class: "학급" };

// ---- 열쇠: QR 주소의 # 뒤(서버로 가지 않음) → 이 기기에 보관하고 주소에서는 지운다 ----
const KEY_RE = /(?:^#|[#&])k=([A-Za-z0-9_-]{43})(?:&|$)/;
{
  const m = location.hash.match(KEY_RE);
  if (m) {
    store.set("key", m[1]);
    history.replaceState(null, "", location.pathname + location.search);
  }
}
const keyText = () => { const k = store.get("key"); return isKeyText(k) ? k : null; };

const params = new URLSearchParams(location.search);
const ua = navigator.userAgent;
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
// 휴대폰·태블릿(폭과 상관없이)·설치한 앱은 폰 화면, 마우스를 쓰는 PC 만 안내 화면
const MODE = params.get("view") === "pc" ? "pc" : params.get("view") === "phone" ? "phone"
  : (standalone || isIOS || isAndroid || /Mobile/.test(ua) || matchMedia("(max-width: 720px)").matches
     || matchMedia("(pointer: coarse)").matches) ? "phone" : "pc";
document.documentElement.dataset.kmMode = MODE;
// 연결 화면의 콩이도 여는 중 화면과 같은 친구(index.html 이 열 때마다 돌아가며 고른 것)
{ const bot = document.documentElement.dataset.kmBot; if (bot) document.querySelectorAll("[data-km-bot-hero]").forEach((img) => { img.src = `img/bots/${bot}.svg`; }); }

/* ===================================================================== 공통: 시작 */
function fatal(msg) { $("[data-km-fatal]").textContent = msg; show("fatal"); }
$("[data-km-reload]").addEventListener("click", () => location.reload());

if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* 저장이 안 되어도 화면은 그대로 */ });
}

/* ===================================================================== PC: 안내만 */
async function bootPc() {
  const { initHub } = await import("/shared/index.js");
  const hub = await initHub({ appSlug: APP_SLUG, appVersion: APP_VERSION, appHome: "./" });
  show("pc");
  loadDownloads(hub);
}

/** 할 일 콩이 Windows 받기: 단추는 늘 공개 저장소 dasrim-max/kongi-download 의 최신 릴리스 파일(KongiTodo-Setup.exe).
 *  관리자 화면에서 버전마다 넣은 링크(kongi_releases)는 단추 옆 버전 표시와 "지난 버전 보기"에 쓴다(없거나 못 읽어도 단추는 그대로) */
const KONGI_REPO = "https://github.com/dasrim-max/kongi-download";
const KONGI_LATEST = `${KONGI_REPO}/releases/latest/download/KongiTodo-Setup.exe`;
async function loadDownloads(hub) {
  const btn = $("[data-km-download]"), sub = $("[data-km-dl-sub]"), old = $("[data-km-dl-old]"), list = $("[data-km-dl-list]");
  btn.href = KONGI_LATEST;
  btn.hidden = false;
  sub.textContent = "Windows 10·11 · 최신 판 설치 파일(GitHub)";
  const all = h("li", {}, h("a", { href: `${KONGI_REPO}/releases`, target: "_blank", rel: "noopener", text: "GitHub 에서 모든 판 보기" }));
  list.replaceChildren(all);
  old.hidden = false;
  const gh = (u) => /^https:\/\/(github\.com|raw\.githubusercontent\.com)\/\S+$/.test(u || "");   // 서버도 검사하지만 한 번 더
  let rows = [];
  try {
    const { data, error } = await hub.sb.rpc("kongi_releases");
    if (!error) rows = (data || []).filter((r) => gh(r.url));
  } catch { /* 못 읽어도 최신 판 단추는 그대로 */ }
  if (!rows.length) return;
  const [top, ...rest] = rows;
  btn.textContent = `⬇ 할 일 콩이 Windows 받기 (${top.version})`;
  if (top.note) {   // 바뀐 점은 따로 한 줄(길면 세 줄까지, 전체는 마우스를 올리면)
    const note = $("[data-km-dl-note]");
    note.textContent = top.note; note.title = top.note; note.hidden = false;
  }
  list.replaceChildren(...rest.map((r) => h("li", {},
    h("a", { href: r.url, target: "_blank", rel: "noopener", text: r.version }),
    h("span", { text: ` · ${new Date(r.created_at).toLocaleDateString("ko-KR")}` + (r.note ? ` · ${r.note}` : "") }))), all);
}

/* ===================================================================== 폰: 연결 */
function phoneName() {
  return /iPhone/.test(ua) ? "아이폰" : /iPad/.test(ua) || isIOS ? "아이패드" : isAndroid ? (/Mobile/.test(ua) ? "안드로이드 폰" : "안드로이드 태블릿") : "폰";
}

/** 연결 전 화면. kind: noKey(열쇠 받기) | login(쌤허브 로그인) */
function showConnect(kind, err = "") {
  show("connect");
  $("[data-km-menu]").hidden = true;
  const title = $("[data-km-connect-title]"), text = $("[data-km-connect-text]"), steps = $("[data-km-connect-steps]");
  const login = $("[data-km-login]"), scan = $("[data-km-scan]"), code = $("[data-km-code]"), e = $("[data-km-connect-error]");
  e.textContent = err; e.hidden = !err;
  steps.hidden = login.hidden = scan.hidden = code.hidden = true;
  if (kind === "noKey") {
    const homeApp = isIOS && standalone;
    title.textContent = homeApp ? "이 홈 화면 앱을 연결해 주세요" : "PC 콩이의 QR 을 찍어 주세요";
    text.textContent = homeApp
      ? "아이폰 홈 화면 앱은 사파리와 저장 공간이 따로예요. 사파리에서 연결했더라도 여기서 한 번 더 PC 콩이의 QR 을 찍어 주세요."
      : "적은 메모는 잠가서 보내요. 잠금 열쇠는 PC 콩이에 있어서, 처음 한 번 PC 콩이 화면의 QR 을 찍어야 해요.";
    const li = (t) => h("li", { text: t });
    steps.replaceChildren(
      li("PC 의 할 일 콩이 설정 → 📱 폰 · 동기화 → [📱 폰 연결]을 누르세요."),
      li(homeApp ? "아래 [📷 QR 찍기]를 누르고 PC 화면의 QR 을 비추세요." : "폰 기본 카메라로 PC 화면의 QR 을 찍거나, 아래 [📷 QR 찍기]를 누르세요."),
      li("처음 한 번만 쌤허브(카카오)로 로그인하면 끝나요."));
    steps.hidden = false;
    scan.hidden = code.hidden = false;
    scan.onclick = scanQr;
    code.onclick = enterCode;
  } else {
    title.textContent = "열쇠를 받았어요. 이제 로그인해요";
    text.textContent = "처음 한 번만 쌤허브(카카오)로 로그인하면, 다음부터는 로그인 없이 바로 적을 수 있어요. 교사 인증을 마친 계정만 쓸 수 있어요.";
    login.hidden = false;
  }
}

/** 받은 열쇠를 저장하고 처음부터 다시(→ 로그인 → 출입증) */
function useKey(k) {
  const had = keyText();
  store.set("key", k);
  if (had && had !== k) { store.remove("items"); store.remove("cursor"); }   // 다른 열쇠: 열지 못하는 옛 목록은 다시 받는다
  toast("열쇠를 받았어요");
  setTimeout(() => location.reload(), 400);
}

/** QR 글에서 열쇠 찾기: 콩이 메모 주소(…/kongi-memo/#k=<열쇠>)만 */
function keyFromQr(text) {
  try {
    const u = new URL(text);
    if (!/^\/kongi-memo\/?/.test(u.pathname)) return null;
    const m = u.hash.match(KEY_RE);
    return m ? m[1] : null;
  } catch { return null; }
}

/** 앱 안 카메라로 PC 콩이의 폰 연결 QR 읽기(아이폰 홈 화면 앱용, 다른 폰도 씀) */
async function scanQr() {
  const video = h("video", { class: "km-scan__video", playsinline: "", muted: "", "aria-label": "카메라 화면" });
  video.muted = true; video.playsInline = true;
  const msg = h("p", { class: "km-scan__msg", text: "PC 콩이 화면의 QR 을 네모 안에 비춰 주세요." });
  const codeBtn = h("button", { class: "ss-btn", type: "button", text: "복구 코드 넣기" });
  let stream = null, stop = false, timer = 0;
  const m = openModal({
    title: "📷 QR 찍기",
    body: [h("div", { class: "km-scan" }, video, msg)],
    foot: [codeBtn],
    onClose: () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); },
  });
  codeBtn.onclick = () => { m.close(); enterCode(); };
  if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = "이 브라우저는 카메라를 쓸 수 없어요. [복구 코드 넣기]를 써 주세요."; return; }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
  } catch (e) {
    msg.textContent = e?.name === "NotAllowedError"
      ? "카메라를 쓸 수 없어요. 설정에서 이 앱(사파리)의 카메라를 허용하거나, [복구 코드 넣기]를 써 주세요."
      : "카메라를 켜지 못했어요. 다시 해 보거나 [복구 코드 넣기]를 써 주세요.";
    return;
  }
  if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
  video.srcObject = stream;
  try { await video.play(); } catch { /* 자동 재생이 막혀도 그림은 들어온다 */ }

  // 읽기: BarcodeDetector(안드로이드 크롬) → 없으면 jsQR(사파리)
  let detect;
  try {
    if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("qr_code")) {
      const bd = new BarcodeDetector({ formats: ["qr_code"] });
      detect = async () => (await bd.detect(video))[0]?.rawValue || "";
    }
  } catch { detect = null; }
  if (!detect) {
    const { default: jsQR } = await import("./vendor/jsqr.min.js");
    const cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true });
    detect = async () => {
      const w = video.videoWidth, hh = video.videoHeight; if (!w || !hh) return "";
      const s = Math.min(1, 640 / Math.max(w, hh));
      cv.width = Math.round(w * s); cv.height = Math.round(hh * s);
      cx.drawImage(video, 0, 0, cv.width, cv.height);
      const img = cx.getImageData(0, 0, cv.width, cv.height);
      return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data || "";
    };
  }
  let warned = "";
  const tick = async () => {
    if (stop) return;
    let text = "";
    try { text = await detect(); } catch { /* 한 장 실패는 넘어간다 */ }
    if (text) {
      const k = keyFromQr(text);
      if (k) { m.close(); useKey(k); return; }
      if (warned !== text) { warned = text; msg.textContent = "콩이 메모 연결 QR 이 아니에요. PC 콩이 → 📱 폰 · 동기화 → [📱 폰 연결]의 QR 을 비춰 주세요."; }
    }
    timer = setTimeout(tick, 200);
  };
  tick();
}

/** 복구 코드(24글자) → 열쇠 */
function enterCode() {
  const input = h("input", { class: "ss-input km-code__input", type: "text", autocomplete: "off", autocapitalize: "characters", spellcheck: "false",
    placeholder: "XXXX-XXXX-XXXX-XXXX-XXXX-XXXX", "aria-label": "복구 코드", enterkeyhint: "done" });
  const msg = h("p", { class: "km-code__msg", text: "PC 콩이를 처음 연결할 때 종이에 적어 둔 24글자예요. 띄어쓰기·줄표는 아무렇게나 넣어도 돼요." });
  const ok = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "넣기" });
  const cancel = h("button", { class: "ss-btn", type: "button", text: "취소" });
  const m = openModal({ title: "복구 코드 넣기", body: [h("div", { class: "km-code" }, input, msg)], foot: [cancel, ok] });
  cancel.onclick = () => m.close();
  const go = async () => {
    if (!normalizeRecoveryCode(input.value)) { msg.textContent = "복구 코드가 맞지 않아요. 24글자를 다시 확인해 주세요."; input.focus(); return; }
    ok.disabled = true;
    try { const k = await keyFromRecoveryCode(input.value); m.close(); useKey(k); }
    catch { ok.disabled = false; msg.textContent = "열쇠를 만들지 못했어요. 다시 해 주세요."; }
  };
  ok.onclick = go;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  setTimeout(() => input.focus(), 50);
}

async function bootPhone() {
  setupInstall();
  if (store.get("token")) return startPhone();
  if (!keyText()) return showConnect("noKey");
  // 열쇠가 있으면 로그인 상태를 본다: 로그인돼 있으면 바로 이 폰 출입증 받기
  const { getAuthState, requireTeacher } = await import("/shared/index.js");
  const st = await getAuthState();
  if (st.status === "signed_out") {
    showConnect("login");
    $("[data-km-login]").onclick = () => { $("[data-km-login]").disabled = true; requireTeacher(); };   // 로그인 화면으로 갔다가 이 주소로 돌아온다
    return;
  }
  const ok = await requireTeacher();   // 동의·교사 인증이 남았으면 그 화면으로(끝나면 이 주소로 돌아옴)
  $("[data-km-wait]").textContent = "쌤허브에 연결하는 중이에요";
  show("loading");
  try {
    const r = await call(ok.session.access_token, { action: "device_register", kind: "phone", name: phoneName() });
    store.set("token", r.token);
    store.set("device", r.device_id);
    if (!standalone) store.set("setup", "show");   // 연결 직후 한 번: [📲 앱으로 설치] / 홈 화면에 추가 안내
  } catch (e) {
    showConnect("login", e.message);
    $("[data-km-login]").onclick = () => location.reload();
    return;
  }
  return startPhone();
}

/* ===================================================================== 폰: 넣기 · 내 할 일 */
const S = {
  items: new Map((store.get("items", []) || []).map((x) => [x.id, x])),   // 서버 할 일(잠근 글 그대로)
  cursor: store.get("cursor", null),
  outbox: store.get("outbox", []),     // 보내지 못한 것: { t: "memo", cid, cipher, title, due, time, at } | { t: "item", id, cipher, edited_at, deleted }
  sent: store.get("sent", []),         // 보낸 메모: { id, title, due, time, at, done }
  tab: store.get("tab", "all"),        // 분류 탭: all | me | school | class | group (새 메모의 분류도 이것, 전체·그룹이면 개인)
  filter: "",                          // 상태 칸: "" | today | soon | none | over
  opened: new Map(),                   // 잠근 글 → 연 값(이 화면에서만)
  openRow: "",                         // 펼친 할 일 id
  bad: 0,
  busy: false,
  last: 0,                             // 마지막으로 받은 때(위쪽 ↻ 단추에 "↻ 3:52")
  doneOpen: false,
  view: store.get("view", "list") === "cal" ? "cal" : "list",   // 보기: list(목록 + 주 띠) | cal(월 달력)
  day: "",                             // 주 띠에서 고른 날("" = 전체 목록)
  wk: 0,                               // 주 띠: 이번 주에서 몇 주 앞뒤
  calSel: "",                          // 달력에서 고른 날
  calRef: "",                          // 달력에 보이는 달(그 달의 아무 날)
};
const saveS = () => {
  store.set("items", [...S.items.values()]);
  store.set("cursor", S.cursor);
  store.set("outbox", S.outbox);
  store.set("sent", S.sent.slice(0, 50));
};
const token = () => store.get("token");
const newCat = () => (S.tab === "all" || S.tab === "group" ? "me" : S.tab);

async function startPhone() {
  show("phone");
  if (!keyText()) { showConnect("noKey", "이 폰에 잠금 열쇠가 없어요. PC 콩이의 QR 을 다시 찍어 주세요."); return; }
  const menu = $("[data-km-menu]");
  menu.hidden = false;
  menu.onclick = openMenu;
  setupTabs();
  setupViews();
  setupForm();
  paintSetup();
  const sb = $("[data-km-sync]");
  sb.hidden = false;
  sb.onclick = () => sync();
  await render();
  sync();
  addEventListener("online", () => sync());
  // v1.6.5: PC 에서 고친 것이 빨리 보이게 — 화면으로 돌아오면 바로(5초 안에 받았으면 건너뜀), 열려 있는 동안 15초마다 받기
  const soon = () => { if (document.visibilityState === "visible" && Date.now() - S.last > 5_000) sync(); };
  document.addEventListener("visibilitychange", soon);
  addEventListener("pageshow", soon);
  addEventListener("focus", soon);
  setInterval(() => { if (document.visibilityState === "visible") sync(); }, 15_000);
  setInterval(paintSync, 30_000);
}

function onAuthError(e) {
  if (e instanceof SyncError && e.status === 401) {
    store.remove("token"); store.remove("device");
    showConnect(keyText() ? "login" : "noKey", "이 폰의 쌤허브 연결이 끊겼어요. 다시 연결해 주세요.");
    $("[data-km-login]").onclick = () => location.reload();
    return true;
  }
  if (e instanceof SyncError && e.status === 403) { fatal(e.message); return true; }
  return false;
}

/** 모아 둔 것 보내기. 인터넷이 안 되면 그대로 두고 멈춘다 */
async function flush() {
  while (S.outbox.length) {
    const memo = S.outbox.find((x) => x.t === "memo");
    const batch = memo ? [memo] : S.outbox.filter((x) => x.t === "item");
    try {
      if (memo) {
        const r = await call(token(), { action: "inbox_put", cipher: memo.cipher });
        S.sent.unshift({ id: r.id, text: memo.text || null, title: memo.title, due: memo.due, time: memo.time, place: memo.place || null, note: memo.note || null, steps: memo.steps || null, at: memo.at, done: false });
      } else {
        await call(token(), { action: "push", items: batch.map(({ id, cipher, edited_at, deleted }) => ({ id, cipher, edited_at, deleted })) });
      }
      S.outbox = S.outbox.filter((x) => !batch.includes(x));
      saveS();
    } catch (e) {
      if (onAuthError(e)) return false;
      if (e instanceof SyncError && (e.offline || e.status >= 500 || e.status === 409)) { showPending(e.status === 409 ? e.message : ""); return false; }
      // 서버가 받지 않는 글(형식 오류): 계속 막히지 않게 그 묶음만 버린다
      S.outbox = S.outbox.filter((x) => !batch.includes(x));
      saveS();
      toast(e.message);
    }
  }
  showPending("");
  return true;
}

function showPending(msg) {
  const n = S.outbox.filter((x) => x.t === "memo").length;
  const box = $("[data-km-pending]");
  box.textContent = msg || (n ? `인터넷이 연결되면 보낼게요 · 기다리는 메모 ${n}개` : "");
  box.hidden = !box.textContent;
}

/** 위쪽 ↻ 단추: 받는 중이면 흐리게, 아니면 마지막으로 받은 시각 */
function paintSync() {
  const b = $("[data-km-sync]"); if (!b) return;
  b.setAttribute("aria-busy", String(S.busy));
  if (!S.last) { b.textContent = "↻"; b.setAttribute("aria-label", "PC 할 일 지금 받기"); return; }
  const d = new Date(S.last), ago = Date.now() - S.last;
  const t = ago < 60_000 ? "방금" : `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  b.textContent = "↻ " + t;
  b.setAttribute("aria-label", `PC 할 일 지금 받기 · 마지막으로 받은 때 ${t}`);
}

async function sync() {
  if (S.busy || !token()) return;
  S.busy = true;
  paintSync();
  let changed = false;   // 받은 것이 없으면 목록을 다시 그리지 않음(15초마다 화면이 깜빡이거나 펼친 곳이 흔들리지 않게)
  try {
    if (!(await flush()) && !navigator.onLine) return;
    let after = null, more = true, guard = 0;
    while (more && guard++ < 20) {
      const r = await call(token(), after ? { action: "pull", after } : { action: "pull", since: S.cursor });
      for (const it of r.items) {
        const cur = S.items.get(it.id);
        if (!cur || cur.edited_at < it.edited_at || (cur.edited_at === it.edited_at && cur.cipher !== it.cipher)) { S.items.set(it.id, it); changed = true; }
      }
      more = !!r.more; after = r.cursor;
      if (r.cursor) S.cursor = r.cursor;
    }
    const waiting = S.sent.filter((s) => !s.done).map((s) => s.id).slice(0, 200);
    if (waiting.length) {
      const r = await call(token(), { action: "inbox_status", ids: waiting });
      const still = new Set(r.waiting);
      for (const s of S.sent) if (!s.done && waiting.includes(s.id) && !still.has(s.id)) { s.done = true; changed = true; }
    }
    try { if (await syncGroups()) changed = true; }
    catch (e) { if (!(e instanceof SyncError && e.offline)) console.warn("그룹 받기", e); }   // 그룹이 안 돼도 내 할 일은 그대로
    S.last = Date.now();
    saveS();
  } catch (e) {
    if (onAuthError(e)) return;
    if (!(e instanceof SyncError && e.offline)) toast(e.message);
    showPending(S.outbox.length ? "" : e.offline ? "인터넷에 연결되지 않았어요. 저장해 둔 목록을 보여 드려요." : "");
  } finally {
    S.busy = false;
    paintSync();
  }
  if (changed || S.outbox.length || !S.rendered) { S.rendered = true; await render(); }
}

/* ----- 분류 탭 ----- */
function paintTabs() { document.querySelectorAll("[data-km-cats] [data-cat]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === S.tab))); }
function setupTabs() {
  // 분류 탭을 누르면 상태 칸(오늘·곧·미정·지난 일정) 고른 것도 풀어서 그 분류의 할 일을 모두 보여 준다(같은 탭을 다시 눌러도)
  $("[data-km-cats]").onclick = (e) => {
    const b = e.target.closest("[data-cat]"); if (!b) return;
    S.tab = b.dataset.cat; S.filter = ""; S.openRow = ""; store.set("tab", S.tab); paintTabs(); paintPreview(); render();
  };
  paintTabs();
}

/* ----- 한 줄 넣기 ----- */
function fmtWhen(due, time) {
  if (!due) return "";
  const g = dayGap(due), [y, m, d] = due.split("-").map(Number), x = new Date(y, m - 1, d);
  const day = g === 0 ? "오늘" : g === 1 ? "내일" : g === 2 ? "모레" : `${m}/${d}(${WDN[x.getDay()]})`;
  return day + (time ? " " + time : "");
}

/** 오른쪽 마감 배지: 지남 · 오늘/내일(+시각) · D-n · 월/일 */
function dueBadge(t) {
  if (!t.due) return null;
  const g = dayGap(t.due), [, m, d] = t.due.split("-").map(Number);
  if (g < 0 && !t.done) return h("span", { class: "km-dd km-dd--over", text: "지남" });
  if (g === 0 || g === 1) return h("span", { class: "km-dd km-dd--soon", text: (g ? "내일" : "오늘") + (t.time ? " " + t.time : "") });
  return h("span", { class: "km-dd", text: g > 1 && g <= 7 ? `D-${g}` : `${m}/${d}` });
}

function paintPreview() {
  const input = $("[data-km-text]"), preview = $("[data-km-preview]");
  if (!input || !preview) return;
  const v = input.value.trim();
  $("[data-km-add]").hidden = !v;
  $("[data-km-mic]").hidden = !!v || !$("[data-km-mic]").dataset.ok;
  const sd = selDay();
  input.placeholder = sd ? `${longDay(sd).replace(" (", "(")}에 넣기 · 할 일 적고 넣기` : "할 일, 날짜, 장소 · 예: 학년협의회, 내일 3시";
  if (!v) { preview.textContent = sd ? `${longDay(sd)}에 들어가요(다른 날이면 날짜도 적기) · 분류 ${CAT_NAME[newCat()]}` : `날짜·시각을 함께 적으면 알아서 찾아요 · 분류 ${CAT_NAME[newCat()]}`; return; }
  const q = voiceTodo(v);   // 말로 넣은 긴 줄은 PC 콩이처럼 단계·메모로 나눔(quick.mjs)
  if (!q.due && selDay()) q.due = selDay();
  const when = fmtWhen(q.due, q.time);
  preview.textContent = (when ? `일정 ${when}` : "일정 없이") + ` · "${q.title}"` + (q.place ? ` · ${submitLine(q.place, q.title) ? "제출처" : "장소"} ${q.place}` : "")
    + (q.steps ? ` · 단계 ${q.steps.length}개` : "") + (q.note ? " · 메모 있음" : "") + (q.pri ? " · 중요" : "") + ` · ${CAT_NAME[newCat()]}`;
}

function setupForm() {
  const form = $("[data-km-form]"), input = $("[data-km-text]");
  const restore = store.draft("line");
  const saved = restore.load();
  if (saved?.value) input.value = saved.value;
  input.addEventListener("input", () => { restore.save(input.value); paintPreview(); });

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    const k = keyText();
    if (!k) { showConnect("noKey"); return; }
    const q = voiceTodo(text);
    if (!q.due && selDay()) q.due = selDay();   // 달력·주 띠에서 날짜를 고른 채 날짜 없이 적으면 그 날로
    // 세부(note: 메모, steps: 단계)도 함께 — PC 콩이가 할 일의 메모·단계로 넣는다(docs/콩이-동기화-서버.md 6장)
    const memo = { v: 1, title: q.title, due: q.due, time: q.time, place: q.place, pri: q.pri, cat: newCat(), text, created: Date.now(), from: "phone",
      ...(q.note ? { note: q.note } : {}), ...(q.steps ? { steps: q.steps } : {}) };
    const btn = $("[data-km-add]");
    btn.disabled = true;
    try {
      const cipher = await seal(k, memo, AAD_INBOX);
      S.outbox.push({ t: "memo", cid: crypto.randomUUID?.() || String(Date.now()), cipher, text, title: q.title, due: q.due, time: q.time, place: q.place || null, note: q.note || null, steps: q.steps || null, at: Date.now() });
      saveS();
      input.value = ""; restore.clear(); paintPreview();
      const ok = await flush();
      toast(ok ? "넣었어요. PC 콩이가 켜지면 들어가요" : "저장해 두었어요. 인터넷이 연결되면 보낼게요");
    } finally {
      btn.disabled = false;
      input.focus();
      render();
    }
  };

  // 말로 넣기(브라우저 받아쓰기). 안 되는 브라우저는 단추를 숨긴다(폰 자판의 마이크를 쓰면 된다)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $("[data-km-mic]");
  if (SR) {
    mic.dataset.ok = "1";
    let rec = null;
    mic.onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = "ko-KR"; rec.interimResults = false; rec.maxAlternatives = 1;
      mic.setAttribute("aria-pressed", "true");
      rec.onresult = (e) => { const t = e.results[0]?.[0]?.transcript || ""; input.value = (input.value ? input.value + " " : "") + t.trim(); restore.save(input.value); paintPreview(); };
      rec.onerror = (e) => { if (e.error === "not-allowed") toast("마이크를 쓸 수 없어요. 브라우저 설정에서 마이크를 허용해 주세요."); };
      rec.onend = () => { rec = null; mic.setAttribute("aria-pressed", "false"); input.focus(); };
      try { rec.start(); } catch { rec = null; mic.setAttribute("aria-pressed", "false"); }
    };
  }
  paintPreview();
}

/* ----- 목록 ----- */
async function openItem(it) {
  if (it.deleted || !it.cipher) return null;
  if (S.opened.has(it.cipher)) return S.opened.get(it.cipher);
  let v = null;
  try { v = await unseal(keyText(), it.cipher, aadItem(it.id)); } catch { v = null; }
  if (v) {   // 예전 한 줄 읽기가 남긴 "1까지 이은진부장" 같은 제출처를 보여 줄 때 다듬기(고쳐 보내면 다듬은 것이 저장됨)
    v.place = cleanPlace(v.place);
    if (Array.isArray(v.steps)) v.steps = v.steps.map((s) => (s && s.place ? { ...s, place: cleanPlace(s.place) } : s));
  }
  S.opened.set(it.cipher, v);
  return v;
}

/** 바꾼 할 일을 잠가서 이 폰에 두고 PC 로 보낸다(나중에 고친 쪽이 이김) */
async function saveItem(id, nt) {
  const k = keyText(); if (!k) return false;
  const now = Date.now();
  const cipher = await seal(k, nt, aadItem(id));
  S.items.set(id, { id, cipher, edited_at: now, deleted: false });
  S.outbox = S.outbox.filter((x) => !(x.t === "item" && x.id === id));
  S.outbox.push({ t: "item", id, cipher, edited_at: now, deleted: false });
  saveS();
  await render();
  return true;
}
const sendSoon = async () => { if (!S.busy) { S.busy = true; try { await flush(); } finally { S.busy = false; } } };

async function toggleDone(id, t) {
  const nt = { ...t, done: !t.done, doneAt: Date.now() };
  if (!(await saveItem(id, nt))) return;
  if (!nt.done) toast("다시 할 일로 옮겼어요");
  else toast("완료했어요", { action: "되돌리기 (5초)", timeout: 5000, onAction: () => toggleDone(id, nt) });
  await sendSoon();
}

/** 단계 하나 체크(PC 콩이 toggleStep 과 같은 규칙): 할 일의 일정 = 아직 안 끝난 첫 단계의 날짜, 단계를 다 끝내면 할 일도 완료 */
async function toggleStep(id, t, i) {
  const steps = (t.steps || []).map((s, j) => (j === i ? { ...s, done: !s.done } : s));
  const nx = steps.find((s) => !s.done), all = !nx;
  const nt = { ...t, steps, due: nx ? nx.due : t.due, time: nx ? nx.time || null : t.time, alerted: [],
    ...(all ? { done: true, doneAt: Date.now() } : t.done ? { done: false } : {}) };
  if (!(await saveItem(id, nt))) return;
  const s = steps[i];
  if (all) toast("모든 단계를 끝냈어요", { action: "되돌리기 (5초)", timeout: 5000, onAction: () => saveItem(id, t).then(sendSoon) });
  else if (s.done) toast(`✓ "${s.title || "단계"}" 끝`, { action: "되돌리기 (5초)", timeout: 5000, onAction: () => saveItem(id, t).then(sendSoon) });
  await sendSoon();
}

/** 펼친 곳의 첫 줄(PC 콩이 fmtLong 과 같게): 12월 17일(목) 15:00 · D-3 */
function fmtLong(t) {
  if (!t.due) return t.info ? "참고" : "일정 없음";
  const [y, m, d] = t.due.split("-").map(Number), x = new Date(y, m - 1, d), g = dayGap(t.due);
  const rel = g === 0 ? "오늘" : g === 1 ? "내일" : g > 1 ? `D-${g}` : "지남";
  return `${m}월 ${d}일(${WDN[x.getDay()]})` + (t.time ? " " + t.time : "") + ` · ${rel}`;
}
/** 제출처·장소 앞에 붙은 날짜 끝 토씨를 뗀다: "1까지 이은진부장" → "이은진부장" */
function cleanPlace(p) {
  if (typeof p !== "string") return p;
  const c = p.replace(/^[0-9.\/\s]*(?:일)?\s*(?:까지|부터|에서|에게|한테)\s+/, "").trim();
  return c || p;
}
/** 단계 날짜(PC 콩이와 같게): 12/16 */
const fmtMd = (due) => { const [, m, d] = due.split("-").map(Number); return `${m}/${d}`; };
const nextStep = (t) => (Array.isArray(t.steps) ? t.steps.find((s) => !s.done) : null) || null;

/** 펼친 곳(PC 콩이 펼친 곳과 같은 차례): 📅 일정 → 🧾 자료 제출 → 📋 단계(하나씩 체크) → 📝 메모 → 📤/📍 → 🔗 → [✏️ 고치기] [🗑 지우기](v1.8) */
function detail(id, t) {
  const r = (icon, body, cls = "") => h("div", { class: "km-det__row" + (cls ? " " + cls : "") }, h("span", { class: "km-det__i", "aria-hidden": "true", text: icon }),
    typeof body === "string" ? h("span", { class: "km-det__v", text: body }) : body);
  const nx = nextStep(t);
  const out = [r("📅", fmtLong(t) + (nx && t.due ? " · 다음 단계" : ""), "km-det__when")];
  if (t.collect) {   // 자료 제출 체크: 명단·제출 번호는 PC 에만(폰으로는 표시만 옴)
    const b = h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "제출 확인" });
    b.onclick = (e) => { e.stopPropagation(); collectInfo(); };
    out.push(r("🧾", h("span", { class: "km-det__v km-det__crow" }, h("span", { text: "자료 제출 체크" }), b)));
  }
  if (Array.isArray(t.steps) && t.steps.length) {
    out.push(r("📋", h("ol", { class: "km-det__v km-det__steps" }, t.steps.map((s, i) => {
      const ck = h("button", { class: "km-ck km-ck--step", type: "button", "aria-pressed": String(!!s.done), "aria-label": (s.done ? "다시 할 일로: " : "완료: ") + (s.title || "단계") });
      ck.onclick = (e) => { e.stopPropagation(); toggleStep(id, t, i); };
      const sub = [s.place, s.note].filter((x) => typeof x === "string" && x.trim()).join(" · ");
      const g = s.due ? dayGap(s.due) : null;
      return h("li", { class: "km-step" + (s.done ? " is-done" : "") + (s === nx ? " is-next" : "") }, ck,
        h("span", { class: "km-step__tx" }, h("span", { text: s.title || "(이름 없음)" }), sub ? h("small", { text: sub }) : null),
        h("span", { class: "km-step__dd" + (!s.done && g !== null && g < 0 ? " is-over" : ""), text: s.due ? fmtMd(s.due) + (s.time ? " " + s.time : "") : "" }));
    }))));
  }
  // 메모: 직접 적은 메모(표시 없이) + 쪽지에서 찾은 메모(◦), 원래 번호(1. 2) ①)는 그대로 — PC 콩이와 같게
  const lines = [];
  const put = (text, auto) => String(text).split("\n").map((x) => x.trim()).filter(Boolean).forEach((x) => {
    const m = x.match(/^([0-9]{1,2}[.)]|[①-⑳]|[-•·*▪◦])\s*(.*)$/);
    const mk = m ? (/^[-•·*▪◦]$/.test(m[1]) ? "◦" : m[1]) : auto ? "◦" : "";
    lines.push(h("li", { class: mk ? "" : "is-plain" }, h("span", { class: "km-mk", text: mk }), h("span", { text: m ? m[2] : x })));
  });
  if (typeof t.note === "string" && t.note.trim()) put(t.note, false);
  if (typeof t.memo === "string" && t.memo.trim()) put(t.memo, true);
  if (lines.length) out.push(r("📝", h("ul", { class: "km-det__v km-mlist" }, lines)));
  if (t.place) {
    const act = /(입력|제출|회신|등록|신청|작성)(?:\s*\([^)]*\))?\s*$/.test(String(t.title || ""));
    const sub = submitLine(t.place, t.title);
    out.push(sub ? r("📤", sub) : r(act ? "📤" : "📍", t.place));
  }
  const links = (Array.isArray(t.links) ? t.links : []).filter((k) => k && /^https?:\/\//i.test(k.url || ""));
  if (links.length) out.push(r("🔗", h("span", { class: "km-det__v km-links" }, links.map((k) => {
    let host = ""; try { host = new URL(k.url).host; } catch { /* 주소가 이상하면 이름만 */ }
    return h("a", { class: "ss-btn ss-btn--sm", href: k.url, target: "_blank", rel: "noopener noreferrer" }, h("span", { text: k.label || host || "링크" }), host ? h("small", { text: host }) : null);
  }))));
  const ed = h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "✏️ 고치기" });
  const del = h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", text: "🗑 지우기" });
  ed.onclick = (e) => { e.stopPropagation(); editItem(id, t); };
  del.onclick = (e) => { e.stopPropagation(); removeItem(id, t); };
  out.push(h("div", { class: "km-det__acts" }, ed, del));
  return out;
}

/* ----- 고치기·지우기(v1.8): 바꾼 것은 잠가서 PC 콩이로(나중에 고친 쪽이 이김) ----- */
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || ""), isHm = (v) => /^\d{2}:\d{2}$/.test(v || "");

/** 고치기 창: 이름·분류·중요·날짜·시각·제출처(장소)·메모, 단계가 있으면 단계마다 이름·날짜·시각(× 로 빼기) */
function editItem(id, t) {
  const field = (label, el) => h("label", { class: "km-ed__f" }, h("span", { class: "ss-label", text: label }), el);
  const title = h("input", { class: "ss-input", type: "text", maxlength: "200", value: t.title || "", enterkeyhint: "done" });
  const cat = h("select", { class: "ss-select" }, Object.entries(CAT_NAME).map(([k, v]) => h("option", { value: k, text: v })));
  cat.value = CAT_NAME[t.cat] ? t.cat : "me";
  const pri = h("input", { type: "checkbox" }); pri.checked = !!t.pri;
  const due = h("input", { class: "ss-input", type: "date", value: isDay(t.due) ? t.due : "" });
  const time = h("input", { class: "ss-input", type: "time", value: isHm(t.time) ? t.time : "" });
  const place = h("input", { class: "ss-input", type: "text", maxlength: "60", value: t.place || "", placeholder: "예: 교무실, 학생부" });
  const note = h("textarea", { class: "ss-textarea", rows: "4", maxlength: "2000" }); note.value = typeof t.note === "string" ? t.note : "";
  const msg = h("p", { class: "km-ed__msg", role: "status" });
  // 단계: 남은 줄만 저장(× 로 뺀 줄은 지움)
  let steps = (Array.isArray(t.steps) ? t.steps : []).map((s) => ({ s, title: h("input", { class: "ss-input", type: "text", maxlength: "200", value: s.title || "", "aria-label": "단계 이름" }),
    due: h("input", { class: "ss-input", type: "date", value: isDay(s.due) ? s.due : "", "aria-label": "단계 날짜" }),
    time: h("input", { class: "ss-input", type: "time", value: isHm(s.time) ? s.time : "", "aria-label": "단계 시각" }) }));
  const stepBox = h("ol", { class: "km-ed__steps" });
  const when = h("div", { class: "km-ed__when" }, field("날짜", due), field("시각", time));
  const paintSteps = () => {
    stepBox.replaceChildren(...steps.map((x) => {
      const rm = h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost km-ed__rm", type: "button", text: "×", "aria-label": "이 단계 빼기" });
      rm.onclick = () => { steps = steps.filter((y) => y !== x); paintSteps(); };
      return h("li", { class: "km-ed__step" + (x.s.done ? " is-done" : "") }, x.title, h("div", { class: "km-ed__when" }, x.due, x.time), rm);
    }));
    stepBox.hidden = !steps.length;
    when.hidden = !!steps.length;   // 단계가 있으면 할 일 일정 = 아직 안 끝난 첫 단계(PC 콩이와 같게)
  };
  paintSteps();
  const ok = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "저장" });
  const cancel = h("button", { class: "ss-btn", type: "button", text: "취소" });
  const m = openModal({ title: "할 일 고치기", body: [h("div", { class: "km-ed" },
    field("할 일", title),
    h("div", { class: "km-ed__row" }, field("분류", cat), h("label", { class: "ss-check km-ed__pri" }, pri, h("span", { text: "★ 중요" }))),
    when,
    t.steps && t.steps.length ? h("div", { class: "km-ed__f" }, h("span", { class: "ss-label", text: "단계" }), stepBox) : null,
    field(/(입력|제출|회신|등록|신청|작성)/.test(t.title || "") ? "제출처" : "제출처·장소", place),
    field("메모", note),
    typeof t.memo === "string" && t.memo.trim() ? h("p", { class: "km-ed__msg", text: "쪽지에서 찾은 메모(◦)는 그대로 둬요." }) : null,
    msg)], foot: [cancel, ok] });
  cancel.onclick = () => m.close();
  ok.onclick = async () => {
    const nt = { ...t, title: title.value.trim().slice(0, 200), cat: cat.value, pri: pri.checked };
    if (!nt.title) { msg.textContent = "할 일 이름을 적어 주세요."; title.focus(); return; }
    if (!pri.checked) delete nt.pri;
    const pl = place.value.trim(); if (pl) nt.place = pl; else delete nt.place;
    const nn = note.value.trim(); if (nn) nt.note = nn.slice(0, 2000); else delete nt.note;
    if (t.steps && t.steps.length) {
      const ns = steps.map((x) => ({ ...x.s, title: x.title.value.trim() || x.s.title || "단계", due: isDay(x.due.value) ? x.due.value : null, time: isDay(x.due.value) && isHm(x.time.value) ? x.time.value : null }));
      if (ns.length) { nt.steps = ns; const nx = ns.find((s) => !s.done); if (nx) { nt.due = nx.due || null; nt.time = nx.time || null; } }
      else { delete nt.steps; }
    } else {
      nt.due = isDay(due.value) ? due.value : null;
      nt.time = nt.due && isHm(time.value) ? time.value : null;
    }
    if (nt.due !== t.due || nt.time !== t.time) nt.alerted = [];   // 날짜를 바꾸면 알림을 다시
    ok.disabled = true;
    if (!(await saveItem(id, nt))) { ok.disabled = false; msg.textContent = "저장하지 못했어요. 다시 연결해 주세요."; return; }
    m.close();
    toast("고쳤어요. PC 콩이에도 바뀌어요");
    await sendSoon();
  };
}

/* ----- PC 로 가는 중인 메모 고치기·지우기(v1.8.2): PC 콩이가 받기 전에만 ----- */
/** 서버 폰 메모함에서 뺀다. 아직 안 보낸 것은 이 폰에서만. 이미 PC 가 가져갔으면 false */
async function takeBack(s) {
  if (s.state === "wait") { S.outbox = S.outbox.filter((x) => !(x.t === "memo" && x.cid === s.cid)); saveS(); return true; }
  const r = await call(token(), { action: "inbox_ack", ids: [s.id] });
  if (!r || !r.removed) { const x = S.sent.find((y) => y.id === s.id); if (x) x.done = true; saveS(); return false; }
  S.sent = S.sent.filter((y) => y.id !== s.id); saveS(); return true;
}
const memoText = (s) => s.text || [s.title, s.due ? fmtMd(s.due) + (s.time ? " " + s.time : "") : "", s.place || ""].filter(Boolean).join(", ");
function sentMenu(s) {
  const ed = h("button", { class: "ss-btn", type: "button", text: "✏️ 고치기" });
  const del = h("button", { class: "ss-btn ss-btn--danger", type: "button", text: "🗑 지우기" });
  const m = openModal({ title: "PC 로 가는 중인 메모", body: [
    h("p", { class: "ss-modal__text", text: memoText(s) }),
    h("p", { class: "ss-modal__text", text: "PC 콩이가 받기 전에는 고치거나 지울 수 있어요." }),
    h("div", { class: "km-menu" }, ed, del)] });
  const go = async (edit) => {
    ed.disabled = del.disabled = true;
    let ok = false;
    try { ok = await takeBack(s); }
    catch (e) { if (!onAuthError(e)) toast(e instanceof SyncError && e.offline ? "인터넷에 연결되지 않았어요. 연결된 뒤 다시 해 주세요" : e.message); m.close(); return; }
    m.close();
    if (!ok) { toast("이미 PC 콩이에 들어갔어요. 아래 목록에서 펼쳐 고치거나 지워 주세요"); await render(); await sync(); return; }
    await render();
    if (edit) {   // 적은 글을 입력 칸에 되돌려 놓는다: 고쳐서 [＋]로 다시 넣기
      const input = $("[data-km-text]");
      input.value = memoText(s); input.dispatchEvent(new Event("input")); input.focus();
      toast("입력 칸에서 고친 뒤 다시 넣어 주세요");
    } else toast("메모를 지웠어요");
  };
  ed.onclick = () => go(true);
  del.onclick = () => go(false);
}

/** 지우기: 확인 뒤 지우고 5초 되돌리기(PC 콩이에서도 지워짐) */
async function removeItem(id, t) {
  if (!(await ask({ title: "이 할 일을 지울까요?", text: `"${t.title || "(이름 없음)"}" — PC 콩이에서도 지워져요.`, ok: "지우기", danger: true }))) return;
  const now = Date.now();
  S.items.set(id, { id, cipher: null, edited_at: now, deleted: true });
  S.outbox = S.outbox.filter((x) => !(x.t === "item" && x.id === id));
  S.outbox.push({ t: "item", id, edited_at: now, deleted: true });
  if (S.openRow === id) S.openRow = "";
  saveS();
  await render();
  toast("지웠어요", { action: "되돌리기 (5초)", timeout: 5000, onAction: () => saveItem(id, t).then(sendSoon) });
  await sendSoon();
}

/** 자료 제출 체크는 학생 명단이 있는 PC 콩이에서만 */
function collectInfo() {
  ask({ title: "자료 제출 체크는 PC 에서 해요", info: true, ok: "알겠어요",
    text: "학생 명단은 이 폰으로 오지 않아요(학생 정보 보호). 학교 PC 의 할 일 콩이에서 학생 명단을 등록한 뒤, 이 할 일을 펼쳐 [제출 확인]으로 체크할 수 있어요." });
}

function row(id, t, stepLabel = null) {
  const open = S.openRow === id;
  const ck = h("button", { class: "km-ck", type: "button", "aria-label": t.done ? `'${t.title}' 다시 할 일로` : `'${t.title}' 완료`, "aria-pressed": String(!!t.done) });
  // 단계가 있는 할 일은 PC 콩이처럼 동그라미가 "다음 단계 끝"(다 끝나면 할 일도 완료)
  const nx = !t.done && Array.isArray(t.steps) ? t.steps.findIndex((s) => !s.done) : -1;
  if (nx >= 0) ck.setAttribute("aria-label", `다음 단계 완료: ${t.steps[nx].title || "단계"}`);
  ck.onclick = () => (nx >= 0 ? toggleStep(id, t, nx) : toggleDone(id, t));
  const tag = t.cat === "school" || t.cat === "class" ? h("span", { class: `km-tag km-tag--${t.cat}`, text: CAT_NAME[t.cat] }) : null;
  const prog = Array.isArray(t.steps) && t.steps.length ? h("span", { class: "km-item__prog", text: stepLabel || `${t.steps.filter((s) => s.done).length}/${t.steps.length}` }) : null;   // 달력에서는 "몇 번째 단계"
  // 접혀 있을 때 표시(PC 콩이와 같게): 다음 단계 한 줄, 🔗 링크 · 📤/📍 장소 · 📝 메모 · 🧾 자료 제출
  const nxs = !t.done ? nextStep(t) : null;
  const ind = (Array.isArray(t.links) && t.links.length ? "🔗" : "") + (t.place ? (submitLine(t.place, t.title) || /(입력|제출|회신|등록|신청|작성)/.test(t.title || "") ? "📤" : "📍") : "") + (t.memo || t.note ? "📝" : "") + (t.collect ? "🧾" : "");
  const tx = h("span", { class: "km-item__tx" }, h("span", { class: "km-item__title", text: (t.pri ? "★ " : "") + (t.title || "(이름 없음)") }),
    nxs && !open ? h("small", { class: "km-item__next" }, h("em", { text: "다음" }), " " + (nxs.title || "")) : null);
  const main = h("button", { class: "km-item__main", type: "button", "aria-expanded": String(open) },
    tag, tx, prog, ind && !open ? h("span", { class: "km-item__ind", "aria-hidden": "true", text: ind }) : null);
  main.onclick = () => { S.openRow = open ? "" : id; render(); };
  const det = h("div", { class: "km-det" }, open ? detail(id, t) : []);
  det.hidden = !open;
  return h("li", { class: "km-item" + (t.done ? " is-done" : "") + (open ? " is-open" : "") }, ck, main, dueBadge(t) || h("span"), det);
}

/* ----- 달력(v1.9, 2026-12-18 운영 교사: 시안 "가·나 모두"): 가 = [☰ | 📅] 의 작은 월 달력(색 점) + 그날 할 일,
   나 = 목록 위 이번 주 띠(옆으로 밀면 다른 주, 날짜를 누르면 그날 할 일만, 다시 누르면 전체). 보기만 바뀜(서버·동기화 그대로).
   단계가 있는 할 일은 끝내지 않은 단계마다 그 단계 날짜에(PC 콩이 달력과 같게 "몇 번째 단계"), 끝낸 일은 안 보임. */
const ymdOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOf = (v) => { const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (v, n) => { const x = dayOf(v); x.setDate(x.getDate() + n); return ymdOf(x); };
const todayYmd = () => ymdOf(new Date());
const longDay = (v) => { const x = dayOf(v); return `${x.getMonth() + 1}월 ${x.getDate()}일 (${WDN[x.getDay()]})`; };
/** 이 할 일이 달력에 놓이는 날: [{ d, si, sn }] */
function spotsOf(t) {
  if (t.done) return [];
  const st = Array.isArray(t.steps) ? t.steps : [];
  if (st.some((s) => s.due)) return st.map((s, i) => (!s.done && s.due ? { d: s.due, si: i + 1, sn: st.length } : null)).filter(Boolean);
  return t.due ? [{ d: t.due }] : [];
}
/** 날짜 → [{ id, t, si, sn }] (분류 탭에 맞는 것만) */
function byDay(todo, gl = []) {
  const m = new Map();
  for (const [id, t] of todo) for (const s of spotsOf(t)) { if (!m.has(s.d)) m.set(s.d, []); m.get(s.d).push({ id, t, si: s.si, sn: s.sn }); }
  for (const x of gl) if (x.t.due) { if (!m.has(x.t.due)) m.set(x.t.due, []); m.get(x.t.due).push({ id: x.id, t: x.t, gid: x.gid }); }
  for (const v of m.values()) v.sort((a, b) => (b.t.pri || 0) - (a.t.pri || 0) || (a.t.time || "99").localeCompare(b.t.time || "99"));
  return m;
}
const dotKind = (e, d) => (!e.t.info && d < todayYmd() ? "over" : e.gid ? "group" : e.t.info ? "info" : (e.t.cat || "me"));
function dots(list, d) { return h("span", { class: "km-dots2", "aria-hidden": "true" }, (list || []).slice(0, 4).map((e) => h("i", { class: "km-dot km-dot--" + dotKind(e, d) }))); }
/** 지금 고른 날(새로 넣는 할 일의 날짜가 됨): 달력 보기면 달력에서 고른 날, 목록이면 주 띠에서 고른 날 */
const selDay = () => (S.view === "cal" ? S.calSel : S.day) || "";
function swipe(el, fn) {
  let x0 = null, y0 = 0;
  el.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener("touchend", (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) fn(dx < 0 ? 1 : -1); }, { passive: true });
}
function paintStrip(map) {
  const box = $("[data-km-strip]");
  const t0 = dayOf(todayYmd()), mon = addDays(todayYmd(), -((t0.getDay() + 6) % 7) + 7 * S.wk);
  const today = todayYmd();
  box.replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const d = addDays(mon, i), x = dayOf(d), list = map.get(d) || [];
    const b = h("button", { class: "km-sd" + (d === today ? " is-today" : "") + (x.getDay() === 0 ? " is-sun" : x.getDay() === 6 ? " is-sat" : ""), type: "button",
      "aria-pressed": String(S.day === d), "aria-label": `${longDay(d)}${d === today ? " 오늘" : ""}, 할 일 ${list.length}개` },
      h("span", { class: "km-sd__w", text: WDN[x.getDay()] }), h("b", { text: String(x.getDate()) }), dots(list, d));
    b.onclick = () => { S.day = S.day === d ? "" : d; S.filter = ""; paintPreview(); render(); };
    return b;
  }));
  if (!box.dataset.sw) { box.dataset.sw = "1"; swipe(box, (n) => { S.wk += n; render(); }); }
}
function paintCal(map) {
  const box = $("[data-km-cal]"), today = todayYmd();
  const ref = dayOf(S.calRef), f = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const start = addDays(ymdOf(f), -f.getDay()), weeks = Math.ceil((f.getDay() + new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate()) / 7);
  const go = (n) => { const x = new Date(ref.getFullYear(), ref.getMonth() + n, 1); S.calRef = ymdOf(x); render(); };
  const prev = h("button", { class: "km-cnav", type: "button", "aria-label": "지난달", text: "◀" }); prev.onclick = () => go(-1);
  const next = h("button", { class: "km-cnav", type: "button", "aria-label": "다음 달", text: "▶" }); next.onclick = () => go(1);
  const tb = h("button", { class: "km-ctoday", type: "button", text: "오늘" }); tb.onclick = () => { S.calSel = today; S.calRef = today; paintPreview(); render(); };
  const grid = h("div", { class: "km-cgrid", role: "group", "aria-label": `${ref.getFullYear()}년 ${ref.getMonth() + 1}월` },
    [..."일월화수목금토"].map((w, i) => h("span", { class: "km-cw" + (i === 0 ? " is-sun" : i === 6 ? " is-sat" : ""), "aria-hidden": "true", text: w })),
    Array.from({ length: weeks * 7 }, (_, i) => {
      const d = addDays(start, i), x = dayOf(d), list = map.get(d) || [];
      const b = h("button", { class: "km-cd" + (x.getMonth() !== ref.getMonth() ? " is-out" : "") + (d === today ? " is-today" : "") + (x.getDay() === 0 ? " is-sun" : x.getDay() === 6 ? " is-sat" : ""), type: "button",
        "aria-pressed": String(S.calSel === d), "aria-label": `${longDay(d)}${d === today ? " 오늘" : ""}, 할 일 ${list.length}개` },
        h("b", { text: String(x.getDate()) }), dots(list, d));
      b.onclick = () => { S.calSel = d; if (x.getMonth() !== ref.getMonth()) S.calRef = d; paintPreview(); render(); };
      return b;
    }));
  box.replaceChildren(h("div", { class: "km-ch" }, prev, h("b", { class: "km-ch__t", text: `${ref.getFullYear()}년 ${ref.getMonth() + 1}월` }), next, tb), grid);
  if (!box.dataset.sw) { box.dataset.sw = "1"; swipe(box, (n) => go(n)); }
}
/** 그날 할 일 묶음(달력 아래 · 주 띠에서 고른 날) */
function daySection(d, list, more) {
  const head = h("h2", { class: "km-gh" }, longDay(d) + (d === todayYmd() ? " · 오늘" : ""), h("span", { class: "km-gh__n", text: String(list.length) }), more);
  const seen = new Set(), rows = [];
  for (const e of list) { const k = (e.gid || "") + "|" + e.id; if (seen.has(k)) continue; seen.add(k); rows.push(e.gid ? gRow(e.gid, e, true) : row(e.id, e.t, e.si ? `${e.si}/${e.sn}` : null)); }
  return h("section", {}, head, rows.length ? h("ul", { class: "km-items" }, rows) : empty("이날 할 일이 없어요", "위 칸에 적으면 이날로 들어가요."));
}
function setupViews() {
  const bs = [...document.querySelectorAll("[data-km-vsw] [data-v]")];
  const paint = () => bs.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === S.view)));
  bs.forEach((b) => { b.onclick = () => { S.view = b.dataset.v; store.set("view", S.view); if (S.view === "cal") { S.calSel = S.calSel || todayYmd(); S.calRef = S.calSel; } S.filter = ""; paint(); paintPreview(); render(); }; });
  paint();
}

const GROUPS = [
  ["over", "지난 일정", (t) => t.due && dayGap(t.due) < 0],
  ["today", "오늘", (t) => t.due && dayGap(t.due) === 0],
  ["soon", "곧", (t) => t.due && dayGap(t.due) >= 1 && dayGap(t.due) <= 7],
  ["later", "나중", (t) => t.due && dayGap(t.due) > 7],
  ["none", "미정", (t) => !t.due],
];
const TILES = ["today", "soon", "none", "over"];

function empty(title, text) { return h("div", { class: "km-empty" }, h("b", { text: title }), h("span", { text })); }

async function render() {
  const list = $("[data-km-list]");
  if (!list) return;
  const open = [];
  S.bad = 0;
  GS.gd = new Set();
  for (const it of S.items.values()) {
    if (it.deleted) continue;
    const t = await openItem(it);
    if (!t) { S.bad++; continue; }
    if (isGroupRow(it.id)) { if (it.id.startsWith("gd_") && t.gdone) GS.gd.add(it.id); continue; }   // PC 콩이가 싣는 그룹 줄(gk_ 코드, gd_ 내가 끝냄)은 할 일이 아님
    open.push([it.id, t]);
  }
  paintGroupTab();
  const gTab = S.tab === "group", gOpen = gAll().filter((x) => !x.done);
  const out = [];
  if (S.bad) out.push(h("div", { class: "ss-alert ss-alert--warn", role: "status", text: `열쇠가 맞지 않는 할 일 ${S.bad}개를 열지 못했어요. ⋯ → [📷 QR 다시 찍기]로 PC 콩이의 QR 을 다시 찍어 주세요.` }));

  const pending = S.outbox.filter((x) => x.t === "memo");
  const synced = open.length > 0 || gIds().length > 0;
  // 보낸 메모(동기화를 껐으면 전부, 켰으면 아직 PC 로 가는 중인 것만)
  const sentShow = [
    ...pending.map((m) => ({ cid: m.cid, text: m.text, title: m.title, due: m.due, time: m.time, place: m.place, note: m.note, steps: m.steps, state: "wait" })),
    ...S.sent.filter((s) => !synced || !s.done).slice(0, 30).map((s) => ({ ...s, state: s.done ? "in" : "sent" })),
  ];
  if (sentShow.length) {
    const ul = h("ul", { class: "km-sent" });
    for (const s of sentShow) {
      const when = fmtWhen(s.due, s.time);
      // 보낸 세부(단계·메모)도 보여 준다: PC 에 들어가 동기화되면 아래 목록에서 단계마다 체크
      const steps = Array.isArray(s.steps) && s.steps.length
        ? h("ol", { class: "km-sent__steps" }, s.steps.map((x) => h("li", { text: (x.title || "") + (x.due ? ` · ${fmtMd(x.due)}${x.time ? " " + x.time : ""}` : "") }))) : null;
      const li = h("li", { class: "km-sent__item" + (s.state === "in" ? "" : " is-tap") },
        h("span", { class: "km-sent__title", text: s.title + (when ? ` · ${when}` : "") + (s.place ? ` · ${s.place}` : "") }),
        h("span", { class: "ss-badge" + (s.state === "in" ? " ss-badge--on" : ""), text: s.state === "in" ? "PC 에 들어감 ✓" : s.state === "sent" ? "PC 로 가는 중" : "보내기 대기" }),
        steps || s.note ? h("div", { class: "km-sent__det" }, steps, s.note ? h("p", { class: "km-sent__note", text: "📝 " + s.note }) : null) : null);
      if (s.state !== "in") { li.tabIndex = 0; li.setAttribute("role", "button"); li.setAttribute("aria-label", `보낸 메모 고치기·지우기: ${s.title}`); li.onclick = () => sentMenu(s); li.onkeydown = (e) => { if (e.key === "Enter") sentMenu(s); }; }
      ul.append(li);
    }
    out.push(h("section", {}, h("h2", { class: "km-gh", text: synced ? "PC 로 가는 중" : "보낸 메모" }), ul));
  }

  // 상태 칸(동기화한 할 일이 있을 때만)
  const tiles = $("[data-km-tiles]");
  const inTab = gTab ? [] : open.filter(([, t]) => S.tab === "all" || (t.cat || "me") === S.tab);
  const todo = inTab.filter(([, t]) => !t.done && !t.info);
  tiles.hidden = !synced || gTab;
  if (synced && !gTab) {
    const n = Object.fromEntries(GROUPS.map(([k, , f]) => [k, todo.filter(([, t]) => f(t)).length]));
    tiles.replaceChildren(...TILES.map((k) => {
      const b = h("button", { class: "km-tile" + (n[k] ? "" : " is-zero"), type: "button", "data-f": k, "aria-pressed": String(S.filter === k) },
        h("b", { text: String(n[k]) }), h("span", { text: GROUPS.find((g) => g[0] === k)[1] }));
      b.onclick = () => { S.filter = S.filter === k ? "" : k; S.day = ""; paintPreview(); render(); };
      return b;
    }));
  }

  // 달력(v1.9): 가 = 월 달력 보기, 나 = 목록 위 주 띠
  const vsw = $("[data-km-vsw]"), strip = $("[data-km-strip]"), calBox = $("[data-km-cal]");
  vsw.hidden = !synced;
  const cal = synced && S.view === "cal";
  calBox.hidden = !cal; strip.hidden = !synced || cal;
  if (cal) tiles.hidden = true;
  const dmap = synced ? byDay(todo, S.tab === "all" || gTab ? gOpen : []) : new Map();
  if (cal) {
    if (!S.calSel) S.calSel = todayYmd();
    if (!S.calRef) S.calRef = S.calSel;
    paintCal(dmap);
    out.push(daySection(S.calSel, dmap.get(S.calSel) || [], null));
    const nd = todo.filter(([, t]) => !spotsOf(t).length && !t.info).length + (S.tab === "all" || gTab ? gOpen.filter((x) => !x.t.due).length : 0);
    if (nd) out.push(h("p", { class: "km-hint", text: `날짜 없는 할 일 ${nd}개는 ☰ 목록에서 보여요.` }));
    list.replaceChildren(...out);
    showPending("");
    return;
  }
  if (synced) paintStrip(dmap);
  if (synced && S.day) {
    const all = h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", text: "전체 보기" });
    all.onclick = () => { S.day = ""; paintPreview(); render(); };
    out.push(daySection(S.day, dmap.get(S.day) || [], all));
    list.replaceChildren(...out);
    showPending("");
    return;
  }

  if (gTab) {
    out.push(...groupTab());
  } else if (synced) {
    const byDue = (a, b) => ((a[1].due || "9") + (a[1].time || "99")).localeCompare((b[1].due || "9") + (b[1].time || "99"));
    let shown = 0;
    // 목록 묶음은 지난 일정·오늘·곧 셋(PC 콩이와 같게, 2026-12-16): 내일부터는 '곧'에 날짜순, 날짜 없는 것은 '곧' 맨 끝. 상태 칸을 누르면 그 칸만
    const LIST = S.filter ? GROUPS.filter(([k]) => k === S.filter) : [GROUPS[0], GROUPS[1], ["soon", "곧", (t) => !t.due || dayGap(t.due) >= 1]];
    for (const [, name, f] of LIST) {
      const items = todo.filter(([, t]) => f(t)).sort(byDue);
      if (!items.length) continue;
      shown += items.length;
      out.push(h("section", {},
        h("h2", { class: "km-gh" }, name, h("span", { class: "km-gh__n", text: String(items.length) })),
        h("ul", { class: "km-items" }, items.map(([id, t]) => row(id, t)))));
    }
    if (!shown && S.tab === "all" && !S.filter && gOpen.length) shown = -1;   // 내 할 일은 없어도 그룹 일정이 아래에 있으면 빈 안내는 빼기
    if (!shown) out.push(S.filter
      ? empty("여기에는 할 일이 없어요", "위 칸을 한 번 더 누르면 전체를 다시 보여 줘요.")
      : empty("남은 할 일이 없어요", "모두 끝냈어요. 새 할 일은 위 칸에 한 줄 적어 넣으세요."));
    const done = inTab.filter(([, t]) => t.done).sort((a, b) => (b[1].doneAt || 0) - (a[1].doneAt || 0));
    if (done.length && !S.filter) {
      const tg = h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", "aria-expanded": String(S.doneOpen), text: S.doneOpen ? "접기" : "보기" });
      tg.onclick = () => { S.doneOpen = !S.doneOpen; render(); };
      out.push(h("section", {},
        h("h2", { class: "km-gh" }, "완료", h("span", { class: "km-gh__n", text: String(done.length) }), tg),
        S.doneOpen ? h("ul", { class: "km-items" }, done.slice(0, 30).map(([id, t]) => row(id, t))) : null));
    }
    if (S.tab === "all" && !S.filter) out.push(...groupBlocks());
  } else if (!sentShow.length) {
    out.push(empty("아직 적은 메모가 없어요", "위 칸에 한 줄 적고 [넣기]를 누르면 PC 할 일 콩이에 들어가요. PC 콩이에서 동기화를 켜면 여기에서 내 할 일도 볼 수 있어요."));
  }
  list.replaceChildren(...out);
  showPending("");
}

/* ----- 👥 그룹 보기(2026-12-18 운영 교사: "폰 그룹 보기 넣어줘") — PC 콩이 그룹(수정 108)을 폰에서 보기 + 내가 끝냄 -----
   - 그룹 코드는 PC 콩이가 내 개인 동기화에 싣는 gk_<그룹 id> 줄(내 열쇠로 잠금)에서 얻는다 → 폰에서 코드를 따로 넣지 않음.
     코드 → 그룹 열쇠(이 폰에만) · 서버에는 그룹 id 로 group_list·group_pull 만(docs/콩이-동기화-서버.md 11장, 서버는 바꾸지 않음).
   - 그룹 일정은 내 할 일과 섞지 않고 이 폰에 따로 저장(local "groups"). [전체] 맨 아래 그룹 묶음(5개까지) + [👥 그룹] 탭 + 달력.
   - 동그라미 = 내가 끝냄(나만): PC 와 같은 gd_<그룹 id 앞 8글자>_<일정 id> 줄을 내 개인 동기화로 → 내 PC 콩이에도 같이.
   - 일정 넣기·고치기·지우기·그룹 만들기·들어가기·나가기는 PC 콩이에서(만든 사람·관리자). */
const GS = { list: store.get("groups", {}) || {}, keys: new Map(), gone: new Set(), listAt: 0, gd: new Set(), pick: store.get("gpick", ""), doneOpen: false };
const saveG = () => { store.set("groups", GS.list); store.set("gpick", GS.pick); };
const isGroupRow = (id) => /^g[kd]_/.test(id);
const gdId = (gid, id) => `gd_${gid.slice(0, 8)}_${id}`;
const gIds = () => Object.keys(GS.list).sort((a, b) => String(GS.list[a].name).localeCompare(String(GS.list[b].name), "ko"));
const gName = (gid) => GS.list[gid]?.name || "그룹";
/** 모든 그룹 일정: [{ gid, id, t, done }] (날짜순) */
function gAll(only) {
  const out = [];
  for (const gid of only ? [only] : gIds()) for (const [id, x] of Object.entries(GS.list[gid]?.items || {})) out.push({ gid, id, t: x.p, done: GS.gd.has(gdId(gid, id)) });
  return out.sort((a, b) => ((a.t.due || "9") + (a.t.time || "99")).localeCompare((b.t.due || "9") + (b.t.time || "99")));
}
async function gKey(gid, code) {
  if (!GS.keys.has(gid)) GS.keys.set(gid, (await groupFromCode(code)).key);
  return GS.keys.get(gid);
}
/** 내 개인 동기화에서 그룹 코드 줄(gk_) 읽기: 그룹 id → { code, name } */
async function groupRows() {
  const m = new Map();
  for (const it of S.items.values()) {
    if (it.deleted || !it.id.startsWith("gk_")) continue;
    const p = await openItem(it);
    if (p && p.group && normalizeRecoveryCode(p.code)) m.set(it.id.slice(3), { code: p.code, name: String(p.name || "그룹").slice(0, 40) });
  }
  return m;
}
const GFIELDS = ["title", "due", "time", "place", "pri", "note", "memo", "links", "by"];
function gClean(p) {
  const o = {};
  for (const k of GFIELDS) if (p[k] !== undefined && p[k] !== null && p[k] !== "") o[k] = p[k];
  o.title = String(o.title || "").slice(0, 300);
  if (o.due && !isDay(o.due)) delete o.due;
  if (o.time && !isHm(o.time)) delete o.time;
  if (o.links && !Array.isArray(o.links)) delete o.links;
  return o;
}
async function pullGroup(gid, code) {
  const g = GS.list[gid], key = await gKey(gid, code);
  let after = "", changed = false;
  for (let i = 0; i < 20; i++) {
    let r;
    try { r = await call(token(), { action: "group_pull", group_id: gid, ...(after ? { after } : g.cur ? { since: g.cur } : {}) }); }
    catch (e) { if (e instanceof SyncError && e.code === "not_member") { delete GS.list[gid]; GS.gone.add(gid); return true; } throw e; }
    for (const it of r.items || []) {
      const ex = g.items[it.id];
      if (ex && ex.e >= it.edited_at) continue;
      if (it.deleted) { if (ex) { delete g.items[it.id]; changed = true; } continue; }
      let p = null; try { p = await unseal(key, it.cipher, aadGroupItem(gid, it.id)); } catch { p = null; }
      if (!p || typeof p !== "object" || !p.title) continue;
      g.items[it.id] = { p: gClean(p), e: it.edited_at }; changed = true;
    }
    if (r.cursor) g.cur = r.cursor;
    if (r.more && r.cursor) { after = r.cursor; continue; }
    break;
  }
  return changed;
}
/** 그룹 받기(개인 받기 뒤, 같은 15초 주기). 바뀐 것이 있으면 참 */
async function syncGroups() {
  const rows = await groupRows();
  let changed = false;
  for (const gid of Object.keys(GS.list)) if (!rows.has(gid)) { delete GS.list[gid]; changed = true; }   // PC 에서 나온 그룹
  if (!rows.size) { if (changed) saveG(); return changed; }
  const fresh = [...rows.keys()].some((gid) => !GS.list[gid] && !GS.gone.has(gid));
  if (fresh || Date.now() - GS.listAt > 60_000) {   // 구성원인지·그룹 이름은 1분에 한 번(새 그룹이 보이면 바로)
    const r = await call(token(), { action: "group_list" });
    GS.listAt = Date.now();
    const by = new Map((r.groups || []).map((g) => [g.group_id, g]));
    for (const [gid, row] of rows) {
      const g = by.get(gid);
      if (!g) { GS.gone.add(gid); if (GS.list[gid]) { delete GS.list[gid]; changed = true; } continue; }
      GS.gone.delete(gid);
      const cur = GS.list[gid] || (GS.list[gid] = { name: row.name, cur: "", items: {} }, changed = true, GS.list[gid]);
      let name = row.name;
      try { const nm = await unseal(await gKey(gid, row.code), g.name_cipher, aadGroupName(gid)); if (nm) name = String(nm).slice(0, 40); } catch { /* 이름을 못 열면 PC 가 적은 이름 */ }
      if (cur.name !== name) { cur.name = name; changed = true; }
      cur.members = g.members || 0;
    }
  }
  for (const gid of Object.keys(GS.list)) if (rows.has(gid)) changed = (await pullGroup(gid, rows.get(gid).code)) || changed;
  saveG();
  return changed;
}
/** 내가 끝냄(나만): gd_ 줄을 내 개인 동기화로 */
async function gToggle(gid, id) {
  const d = gdId(gid, id);
  if (d.length > 64) return;
  if (GS.gd.has(d)) {
    const now = Date.now();
    S.items.set(d, { id: d, cipher: null, edited_at: now, deleted: true });
    S.outbox = S.outbox.filter((x) => !(x.t === "item" && x.id === d));
    S.outbox.push({ t: "item", id: d, edited_at: now, deleted: true });
    saveS();
    await render();
    toast("다시 할 일로 옮겼어요(나만 보여요)");
  } else {
    if (!(await saveItem(d, { gdone: true, at: Date.now() }))) return;
    toast("✓ 내가 끝냄 · 나만 보여요", { action: "되돌리기 (5초)", timeout: 5000, onAction: () => gToggle(gid, id) });
  }
  await sendSoon();
}
/** 그룹 일정 한 줄(그룹 묶음·그룹 탭·달력 같이 씀) */
function gRow(gid, x, withTag) {
  const { id, t } = x, done = GS.gd.has(gdId(gid, id)), key = `g:${gid}|${id}`, open = S.openRow === key;
  const ck = h("button", { class: "km-ck", type: "button", "aria-pressed": String(done), "aria-label": done ? `'${t.title}' 다시 할 일로(나만)` : `'${t.title}' 내가 끝냄(나만 보여요)` });
  ck.onclick = () => gToggle(gid, id);
  const sub = [t.place, t.by].filter(Boolean).join(" · ");
  const tx = h("span", { class: "km-item__tx" }, h("span", { class: "km-item__title", text: (t.pri ? "★ " : "") + t.title }),
    sub && !open ? h("small", { class: "km-item__next", text: sub }) : null);
  const main = h("button", { class: "km-item__main", type: "button", "aria-expanded": String(open) },
    withTag ? h("span", { class: "km-tag km-tag--group", text: "👥 " + gName(gid) }) : null, tx);
  main.onclick = () => { S.openRow = open ? "" : key; render(); };
  const det = h("div", { class: "km-det" }, open ? gDetail(gid, x, done) : []);
  det.hidden = !open;
  return h("li", { class: "km-item km-item--g" + (done ? " is-done" : "") + (open ? " is-open" : "") }, ck, main, dueBadge({ ...t, done }) || h("span"), det);
}
function gDetail(gid, x, done) {
  const { id, t } = x;
  const r = (icon, text) => h("div", { class: "km-det__row" }, h("span", { class: "km-det__i", "aria-hidden": "true", text: icon }), h("span", { class: "km-det__v", text }));
  const out = [r("📅", fmtLong(t)), r("👥", gName(gid))];
  if (t.place) out.push(r("📍", t.place));
  if (t.by) out.push(r("✍", "넣은 사람: " + t.by));
  for (const s of [t.note, t.memo]) if (typeof s === "string" && s.trim()) out.push(r("📝", s.trim()));
  const links = (Array.isArray(t.links) ? t.links : []).filter((k) => k && /^https?:\/\//i.test(k.url || ""));
  if (links.length) out.push(h("div", { class: "km-det__row" }, h("span", { class: "km-det__i", "aria-hidden": "true", text: "🔗" }),
    h("span", { class: "km-det__v km-links" }, links.map((k) => h("a", { class: "ss-btn ss-btn--sm", href: k.url, target: "_blank", rel: "noopener noreferrer", text: k.label || "링크" })))));
  const b = h("button", { class: "ss-btn ss-btn--sm" + (done ? " ss-btn--ghost" : ""), type: "button", text: done ? "다시 할 일로" : "✓ 내가 끝냄" });
  b.onclick = (e) => { e.stopPropagation(); gToggle(gid, id); };
  out.push(h("div", { class: "km-det__acts" }, b), h("p", { class: "km-hint km-gnote", text: "내가 끝냄은 나만 보여요. 일정 넣기·고치기는 PC 콩이에서(만든 사람·관리자) 🔒" }));
  return out;
}
/** [전체] 맨 아래 그룹 묶음(PC 콩이와 같게: 남은 일정이 있는 그룹만, 5개까지) */
function groupBlocks() {
  const out = [];
  for (const gid of gIds()) {
    const items = gAll(gid).filter((x) => !x.done);
    if (!items.length) continue;
    const go = h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", text: "그룹 탭에서 보기 ›" });
    go.onclick = () => { S.tab = "group"; GS.pick = gid; S.filter = ""; S.day = ""; S.openRow = ""; store.set("tab", S.tab); saveG(); paintTabs(); paintPreview(); render(); };
    const rows = items.slice(0, 5).map((x) => gRow(gid, x, false));
    if (items.length > 5) { const more = h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost km-gmore", type: "button", text: `나머지 ${items.length - 5}개는 그룹 탭에서` }); more.onclick = go.onclick; rows.push(h("li", {}, more)); }
    out.push(h("section", { class: "km-gblock" },
      h("h2", { class: "km-gh" }, "👥 " + gName(gid), h("span", { class: "km-gh__n", text: String(items.length) }), go),
      h("ul", { class: "km-items" }, rows)));
  }
  return out;
}
/** [👥 그룹] 탭 */
function groupTab() {
  const ids = gIds(), out = [];
  if (!ids.length) {
    out.push(empty("그룹이 없어요", "그룹은 PC 할 일 콩이 → 👥 그룹에서 만들거나 들어가요. 들어가면 이 폰에도 저절로 보여요."));
    return out;
  }
  if (!GS.list[GS.pick]) GS.pick = ids[0];
  if (ids.length > 1) out.push(h("div", { class: "km-gchips", role: "group", "aria-label": "그룹 고르기" }, ids.map((gid) => {
    const b = h("button", { class: "km-gchip", type: "button", "aria-pressed": String(gid === GS.pick), text: `${gName(gid)} ${gAll(gid).filter((x) => !x.done).length}` });
    b.onclick = () => { GS.pick = gid; S.openRow = ""; saveG(); render(); };
    return b;
  })));
  const gid = GS.pick, all = gAll(gid), open = all.filter((x) => !x.done), done = all.filter((x) => x.done);
  const g = GS.list[gid];
  out.push(h("h2", { class: "km-gh" }, "👥 " + gName(gid), h("span", { class: "km-gh__n", text: String(open.length) }),
    h("small", { class: "km-gmeta", text: (g.members ? `구성원 ${g.members}명 · ` : "") + "보기 · 내가 끝냄" })));
  out.push(open.length ? h("ul", { class: "km-items" }, open.map((x) => gRow(gid, x, false)))
    : empty(all.length ? "남은 그룹 일정이 없어요" : "아직 그룹 일정이 없어요", "만든 사람·관리자가 PC 콩이에서 일정을 넣으면 여기에 보여요."));
  if (done.length) {
    const tg = h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", "aria-expanded": String(GS.doneOpen), text: GS.doneOpen ? "접기" : "보기" });
    tg.onclick = () => { GS.doneOpen = !GS.doneOpen; render(); };
    out.push(h("section", {}, h("h2", { class: "km-gh" }, "내가 끝낸 것", h("span", { class: "km-gh__n", text: String(done.length) }), tg),
      GS.doneOpen ? h("ul", { class: "km-items" }, done.map((x) => gRow(gid, x, false))) : null));
  }
  return out;
}
/** 분류 탭 줄에 [👥 그룹]: 그룹이 있을 때만 */
function paintGroupTab() {
  const cats = $("[data-km-cats]"); if (!cats) return;
  let b = cats.querySelector('[data-cat="group"]');
  const has = gIds().length > 0;
  if (has && !b) { b = h("button", { type: "button", "data-cat": "group", "aria-pressed": "false", "aria-label": "그룹 일정", title: "그룹", text: "👥" }); cats.append(b); }
  if (!has && b) { b.remove(); if (S.tab === "group") { S.tab = "all"; store.set("tab", S.tab); } }
  paintTabs();
}

/* ----- ⋯ 메뉴: 이 폰 연결 정보 ----- */
function openMenu() {
  const again = h("button", { class: "ss-btn", type: "button", text: "지금 다시 받기" });
  const rescan = h("button", { class: "ss-btn", type: "button", text: "📷 QR 다시 찍기(열쇠 바꾸기)" });
  const off = h("button", { class: "ss-btn ss-btn--danger", type: "button", text: "이 폰 연결 끊기" });
  const howto = isIOS && !standalone ? h("button", { class: "ss-btn ss-btn--ghost", type: "button", text: "홈 화면에 추가하는 방법" }) : null;
  const m = openModal({
    title: "이 폰 연결",
    body: [
      h("p", { class: "ss-modal__text", text: "콩이 메모는 할 일 콩이(PC 프로그램) 연동용 앱이에요." }),
      h("p", { class: "ss-modal__text", text: `${phoneName()} · 쌤허브에 연결됨. 적은 메모와 할 일은 잠가서 보내요(쌤허브 운영자도 읽을 수 없어요).` }),
      h("div", { class: "km-menu" }, again, rescan, howto, off),
    ],
  });
  again.onclick = () => { m.close(); S.cursor = null; sync(); };
  rescan.onclick = () => { m.close(); scanQr(); };
  if (howto) howto.onclick = () => { m.close(); iosTip(); };
  off.onclick = async () => {
    m.close();
    if (!(await ask({ title: "이 폰 연결을 끊을까요?", text: "이 폰에 저장된 열쇠·목록을 지워요. PC 의 할 일은 그대로 남아요. 다시 쓰려면 PC 콩이의 QR 을 다시 찍으세요.", ok: "연결 끊기", danger: true }))) return;
    const dev = store.get("device");
    try { if (dev) await call(token(), { action: "revoke", device_id: dev }); } catch { /* 인터넷이 안 되어도 이 폰에서는 지운다(PC 에서 끊을 수 있음) */ }
    for (const k of ["token", "device", "key", "items", "cursor", "outbox", "sent", "setup", "groups", "gpick"]) store.remove(k);
    location.replace(location.pathname);
  };
}

/* ===================================================================== 웹앱 설치 */
const canPrompt = () => !!window.__kmInstall && !standalone;

function setupInstall() {
  const btn = $("[data-km-install]");
  const ready = () => { btn.hidden = !canPrompt() || store.get("setup") === "show"; paintSetup(); };
  document.addEventListener("km:installable", ready);
  ready();
  btn.onclick = promptInstall;
  addEventListener("appinstalled", () => { btn.hidden = true; store.remove("setup"); paintSetup(); toast("설치했어요. 다음부터 홈 화면의 콩이 메모 아이콘으로 여세요"); });
  if (isIOS && !standalone) {
    const ios = $("[data-km-ios]");
    ios.hidden = false;
    ios.onclick = iosTip;
    // 연결 전 첫 방문에 한 번 자동(연결 직후에는 위 안내 카드가 대신 보여 줌)
    if (!store.get("ios-tip") && !store.get("token")) { store.set("ios-tip", 1); setTimeout(iosTip, 600); }
  }
}

async function promptInstall() {
  const e = window.__kmInstall; if (!e) return;
  e.prompt();
  let accepted = false;
  try { accepted = (await e.userChoice)?.outcome === "accepted"; } catch { /* 무시 */ }
  window.__kmInstall = null;
  $("[data-km-install]").hidden = true;
  if (accepted) store.remove("setup");
  paintSetup();
}

/** 연결 직후 한 번 보이는 안내 카드: 안드로이드 [📲 앱으로 설치] 크게, 아이폰 홈 화면에 추가 방법. 설치했거나 닫으면 다시 안 보임 */
function paintSetup() {
  const box = $("[data-km-setup]");
  if (!box) return;
  const want = store.get("setup") === "show" && !standalone && MODE === "phone";
  const close = () => { store.remove("setup"); paintSetup(); if (canPrompt()) $("[data-km-install]").hidden = false; };
  const x = h("button", { class: "km-setup__x", type: "button", "aria-label": "안내 닫기", text: "×" });
  x.onclick = close;
  if (want && canPrompt()) {
    const go = h("button", { class: "ss-btn ss-btn--main ss-btn--lg km-wide", type: "button", text: "📲 앱으로 설치" });
    go.onclick = promptInstall;
    box.replaceChildren(x,
      h("p", { class: "km-setup__title" }, h("span", { class: "km-setup__n", text: "✓ 연결됐어요! " }), "③ 앱으로 설치하면 다음부터 아이콘만 누르면 돼요"),
      h("p", { class: "km-setup__text", text: "홈 화면에 콩이 메모 아이콘이 생기고, 로그인·QR 없이 바로 열려요." }),
      go);
    box.hidden = false;
  } else if (want && isIOS) {
    const go = h("button", { class: "ss-btn ss-btn--main ss-btn--lg km-wide", type: "button", text: "홈 화면에 추가하는 방법" });
    go.onclick = iosTip;
    box.replaceChildren(x,
      h("p", { class: "km-setup__title" }, h("span", { class: "km-setup__n", text: "✓ 연결됐어요! " }), "홈 화면에 추가하면 앱처럼 열려요"),
      h("p", { class: "km-setup__text", text: "아이폰 홈 화면 앱은 사파리와 저장 공간이 따로라, 처음 열 때 [📷 QR 찍기]로 PC 콩이의 QR 을 한 번 더 찍어요." }),
      go);
    box.hidden = false;
  } else {
    box.hidden = true;
  }
  if (isIOS && !standalone) $("[data-km-ios]").hidden = !box.hidden;   // 카드가 보이는 동안 위 작은 단추는 숨김
}

/** 아이폰: 애플이 단추 설치를 막아 두어 공유 → 홈 화면에 추가를 그림으로 안내 */
function iosTip() {
  const step = (n, art, text) => h("li", { class: "km-tip__step" }, h("span", { class: "km-tip__n", text: String(n) }), art, h("span", { class: "km-tip__text", text }));
  const share = h("span", { class: "km-tip__art", "aria-hidden": "true" }, h("span", { class: "km-tip__share" }));
  const add = h("span", { class: "km-tip__art km-tip__art--row", "aria-hidden": "true" }, h("span", { class: "km-tip__plus", text: "+" }), h("span", { text: "홈 화면에 추가" }));
  const ok = h("span", { class: "km-tip__art km-tip__art--row", "aria-hidden": "true" }, h("span", { class: "km-tip__ok", text: "추가" }));
  openModal({
    title: "홈 화면에 추가하면 앱처럼 열려요",
    body: [h("ol", { class: "km-tip" },
      step(1, share, "사파리 아래(아이패드는 위)의 공유 단추를 누르세요."),
      step(2, add, "목록을 올려 '홈 화면에 추가'를 누르세요."),
      step(3, ok, "오른쪽 위 '추가'를 누르면 홈 화면에 콩이 메모 아이콘이 생겨요.")),
    h("p", { class: "km-tip__after", text: "홈 화면 아이콘으로 처음 열면 [📷 QR 찍기]로 PC 콩이의 QR 을 한 번 더 찍고 로그인해요(아이폰은 홈 화면 앱과 사파리의 저장 공간이 따로예요). 그 뒤로는 아이콘만 누르면 돼요." })],
  });
}

/* ===================================================================== 시작(맨 끝: 위의 상태·함수가 모두 준비된 뒤) */
(MODE === "pc" ? bootPc() : bootPhone()).catch((e) => {
  console.error(e);
  fatal("콩이 메모를 열지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.");
});
