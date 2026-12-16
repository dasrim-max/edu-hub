// 할 일 콩이 — Windows 프로그램(Electron) 본체.
// 화면은 tools/kongi 의 아티팩트 코드를 그대로 쓰고(app/ 에 복사), preload.js 가 아티팩트의
// claude.use("desktop" | "db" | "user") 자리를 이 컴퓨터 기능으로 바꿔 준다.
"use strict";
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, globalShortcut, dialog, shell, clipboard } = require("electron");
const path = require("path");
const fs = require("fs");

// 저장 폴더: %APPDATA%\KongiTodo (한글·빈칸 없는 이름으로 고정)
app.setPath("userData", path.join(app.getPath("appData"), "KongiTodo"));
app.setAppUserModelId("kr.kongi.todo");

if (!app.requestSingleInstanceLock()) { app.quit(); return; }

const DATA_DIR = app.getPath("userData");
const DATA_FILE = path.join(DATA_DIR, "kongi-data.json");      // 할 일·설정·모습
const CONF_FILE = path.join(DATA_DIR, "kongi-program.json");   // 모니터·자동 실행 같은 프로그램 설정
const BACKUP_DIR = path.join(DATA_DIR, "backup");

/* ----- 작은 파일 저장(쓰는 중에 꺼져도 깨지지 않게 임시 파일 → 이름 바꾸기) ----- */
function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } }
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1), "utf8");
  fs.renameSync(tmp, file);
}
let conf = readJson(CONF_FILE, {});
function saveConf() { try { writeJson(CONF_FILE, conf); } catch {} }

// 하루 한 번 할 일 파일을 backup 폴더에 복사(최근 14개만 남김)
function dailyBackup() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const d = new Date(), name = `kongi-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.json`;
    const dst = path.join(BACKUP_DIR, name);
    if (!fs.existsSync(dst)) fs.copyFileSync(DATA_FILE, dst);
    const old = fs.readdirSync(BACKUP_DIR).filter((f) => /^kongi-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
    for (const f of old.slice(0, Math.max(0, old.length - 14))) fs.unlinkSync(path.join(BACKUP_DIR, f));
  } catch {}
}

/* ----- 모니터: 고른 모니터(없으면 주 모니터)에만 띄운다 ----- */
function pickDisplay() {
  const all = screen.getAllDisplays();
  return all.find((d) => String(d.id) === String(conf.displayId)) || screen.getPrimaryDisplay();
}
function displayInfo(d) {
  return { id: d.id, bounds: d.bounds, workArea: d.workArea, scaleFactor: d.scaleFactor, primary: d.id === screen.getPrimaryDisplay().id };
}
function displayName(d, i) {
  const p = d.id === screen.getPrimaryDisplay().id ? " (주 모니터)" : "";
  return `모니터 ${i + 1}${p} · ${d.size.width}×${d.size.height}`;
}

/* ----- 창: 고른 모니터의 작업 영역 전체를 덮는 투명 창. 콩이·말풍선·목록 위에서만 클릭을 받는다 ----- */
let win = null, tray = null, quitting = false;
function createWindow() {
  const d = pickDisplay();
  win = new BrowserWindow({
    ...d.workArea,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: !!conf.onTop,
    title: "할 일 콩이",
    icon: iconImage(256),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: false,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.setMenu(null);
  win.loadFile(path.join(__dirname, "app", "index.html"));
  win.once("ready-to-show", () => win.showInactive());
  win.on("close", (e) => { if (!quitting) { e.preventDefault(); quitApp(); } });
  // 링크(제출하러 가기 등)는 기본 웹 브라우저로
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file:")) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
}
function quitApp() { quitting = true; app.quit(); }
function showWin() { if (!win) return; if (!win.isVisible()) win.showInactive(); win.moveTop(); }
function toggleWin() { if (!win) return; if (win.isVisible()) win.hide(); else showWin(); refreshTray(); }

/* ----- 아이콘 ----- */
function iconPath(n) { return path.join(__dirname, "build", n); }
function iconImage(size) {
  const img = nativeImage.createFromPath(iconPath("icon.png"));
  return img.isEmpty() ? img : img.resize({ width: size, height: size, quality: "best" });
}

/* ----- 트레이: 콩이 쪽 메뉴(preload 로 받음) + 프로그램 메뉴(보이기·숨기기·모니터·자동 실행·끝내기) ----- */
let pageTray = null;   // { toolTip, menu: [{ label, enabled, type, id }] }
function send(ch, ...a) { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); }
function toTemplate(items, channel) {
  return (items || []).map((m) => m.type === "separator" ? { type: "separator" } : { label: m.label, enabled: m.enabled !== false, click: () => send(channel, m.id) });
}
// 자동 실행: HKCU\...\Run 의 "KongiTodo" 값(관리자 권한 필요 없음). 지울 때 설치 프로그램이 함께 지운다
const RUN_NAME = "KongiTodo";
function autoStart() {
  const s = app.getLoginItemSettings({ path: process.execPath, args: ["--autostart"] });
  const it = (s.launchItems || []).find((i) => i.name === RUN_NAME);
  return it ? !!it.enabled : !!s.openAtLogin;
}
function setAutoStart(on) {
  app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: ["--autostart"], name: RUN_NAME });
  conf.autoStartSet = true; saveConf(); refreshTray(); send("kongi:program-changed");
}
function setDisplay(id) {
  conf.displayId = id; saveConf();
  const d = pickDisplay();
  if (win) win.setBounds(d.workArea);
  refreshTray(); send("kongi:display-changed", displayInfo(d));
}
function programMenu() {
  const ds = screen.getAllDisplays(), cur = pickDisplay();
  return [
    { label: win && win.isVisible() ? "콩이 창 숨기기" : "콩이 창 보이기", click: toggleWin },
    { label: "모니터 고르기", enabled: ds.length > 1, submenu: ds.map((d, i) => ({ label: displayName(d, i), type: "radio", checked: d.id === cur.id, click: () => setDisplay(d.id) })) },
    { label: "윈도우를 켜면 콩이 자동 실행", type: "checkbox", checked: autoStart(), click: (m) => setAutoStart(m.checked) },
    { label: "저장 폴더 열기", click: () => shell.openPath(DATA_DIR) },
    { type: "separator" },
    { label: "끝내기", click: quitApp },
  ];
}
function refreshTray() {
  if (!tray) return;
  const page = pageTray ? toTemplate(pageTray.menu, "kongi:tray-click") : [];
  const tpl = [...page, ...(page.length ? [{ type: "separator" }] : []), ...programMenu()];
  tray.setContextMenu(Menu.buildFromTemplate(tpl));
  tray.setToolTip(pageTray?.toolTip || "할 일 콩이");
}
function createTray() {
  tray = new Tray(iconImage(16).isEmpty() ? nativeImage.createEmpty() : iconImage(16));
  tray.on("click", () => { showWin(); send("kongi:tray-open"); });
  refreshTray();
}

/* ----- 화면(preload)이 부르는 것들 ----- */
const fromWin = (e) => BrowserWindow.fromWebContents(e.sender);
ipcMain.handle("win:setBounds", (e, b) => { const w = fromWin(e); if (w) w.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }); });
ipcMain.handle("win:getBounds", (e) => fromWin(e)?.getBounds());
ipcMain.handle("win:ignore", (e, ignore, opts) => { fromWin(e)?.setIgnoreMouseEvents(!!ignore, ignore ? { forward: true, ...(opts || {}) } : undefined); });
ipcMain.handle("win:show", () => { showWin(); refreshTray(); });
ipcMain.handle("win:hide", () => { win?.hide(); refreshTray(); });
ipcMain.handle("win:onTop", (e, on) => { conf.onTop = !!on; saveConf(); win?.setAlwaysOnTop(!!on, "floating"); });
ipcMain.handle("win:focus", () => { if (win) { win.setIgnoreMouseEvents(false); win.focus(); win.webContents.focus(); } });
ipcMain.handle("screen:displays", () => [displayInfo(pickDisplay())]);
ipcMain.handle("screen:all", () => screen.getAllDisplays().map((d, i) => ({ ...displayInfo(d), name: displayName(d, i), current: d.id === pickDisplay().id })));
ipcMain.handle("screen:choose", (e, id) => setDisplay(id));
ipcMain.handle("screen:cursor", () => screen.getCursorScreenPoint());
ipcMain.handle("tray:set", (e, t) => { pageTray = t; refreshTray(); });
ipcMain.handle("menu:popup", (e, items) => new Promise((resolve) => {
  const m = Menu.buildFromTemplate(toTemplate(items, "kongi:menu-click"));
  m.popup({ window: fromWin(e), callback: () => resolve(true) });
}));
const shortcuts = new Map();
ipcMain.handle("shortcut:register", (e, accel, id) => {
  if (shortcuts.has(accel)) globalShortcut.unregister(accel);
  const ok = globalShortcut.register(accel, () => send("kongi:shortcut", id));
  if (ok) shortcuts.set(accel, id);
  return ok;
});
const KONGI_TEST = (() => { try { return String(require("./package.json").kongiTest || ""); } catch { return ""; } })();   // 시험판(kongi-test-build.yml)만 값이 있음
ipcMain.handle("program:info", () => ({ version: app.getVersion(), test: KONGI_TEST, autoStart: autoStart(), dataDir: DATA_DIR, displays: screen.getAllDisplays().length }));
ipcMain.handle("program:autoStart", (e, on) => setAutoStart(!!on));
ipcMain.handle("program:openDataDir", () => shell.openPath(DATA_DIR));
/* ----- 📎 PC 파일 붙이기(0.6.1, 수정 111) -----
   할 일에 이 PC 의 파일·폴더 경로를 붙이고 누르면 기본 프로그램으로 연다. 경로는 이 PC 의 할 일에만(동기화·그룹에 안 올림).
   실행 파일·바로 가기·스크립트는 붙이지도 열지도 않는다(잘못 눌러 프로그램이 실행되지 않게). */
const BLOCK_EXT = /\.(exe|com|bat|cmd|msi|msp|scr|pif|cpl|lnk|url|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|reg|jar|appref-ms|application|gadget|inf|scf|sys|dll)$/i;
function fileOk(p) { return typeof p === "string" && p.length < 1000 && path.isAbsolute(p) && !BLOCK_EXT.test(p); }
ipcMain.handle("file:pickLink", async (e, folder) => {
  const r = await dialog.showOpenDialog(win, { title: folder ? "할 일에 붙일 폴더" : "할 일에 붙일 파일", properties: folder ? ["openDirectory"] : ["openFile", "multiSelections"] });
  if (r.canceled) return { files: [] };
  const ok = r.filePaths.filter(fileOk);
  return { files: ok.map((p) => ({ path: p, name: path.basename(p) || p, dir: folder || undefined })), blocked: r.filePaths.length - ok.length };
});
ipcMain.handle("file:checkLink", (e, paths) => (Array.isArray(paths) ? paths.slice(0, 50).map((p) => { try { const st = fs.statSync(p); return { ok: fileOk(p), dir: st.isDirectory() }; } catch { return { ok: false, missing: true }; } }) : []));
ipcMain.handle("file:openLink", async (e, p) => {
  if (!fileOk(p)) return { error: "이 파일은 콩이에서 열 수 없어요(프로그램·바로 가기 파일은 막아 둠)" };
  if (!fs.existsSync(p)) return { error: "파일을 찾지 못했어요. 옮기거나 지웠는지 확인해 주세요." };
  const err = await shell.openPath(p);
  return err ? { error: "파일을 열지 못했어요. 이 파일을 여는 프로그램이 있는지 확인해 주세요." } : { ok: true };
});
ipcMain.handle("program:quit", () => quitApp());
// 인쇄 화면: 받은 HTML 을 저장 폴더의 print.html 로 두고 보통 창(테두리 있음)으로 연다. 인쇄 창에서 'Microsoft Print to PDF' 로 PDF 저장도 됨
ipcMain.handle("print:open", (e, html) => {
  const file = path.join(DATA_DIR, "print.html");
  fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(file, html, "utf8");
  const pw = new BrowserWindow({ width: 900, height: 1000, title: "콩이 인쇄", icon: iconImage(256), autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true, javascript: true } });
  pw.setMenu(null);
  pw.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  pw.webContents.on("will-navigate", (ev) => ev.preventDefault());
  pw.loadFile(file);
});
ipcMain.handle("open:external", (e, url) => { if (/^https?:/i.test(url)) shell.openExternal(url); });
// Windows 설정 열기(소리·카메라 개인정보) — 정해 둔 주소만
const WIN_SETTINGS = { sound: "ms-settings:sound", camera: "ms-settings:privacy-webcam", mic: "ms-settings:privacy-microphone" };
ipcMain.handle("open:winSettings", (e, k) => { if (WIN_SETTINGS[k]) shell.openExternal(WIN_SETTINGS[k]); });
// 말로 체크(0.3.12): 콩이 창에 초점을 주고 Win+H(Windows 받아쓰기)를 대신 눌러 준다. 정해진 키만 누르는 고정 명령
const WINH_PS = "$s='[DllImport(\"user32.dll\")] public static extern void keybd_event(byte b,byte c,uint f,UIntPtr e);';" +
  "Add-Type -MemberDefinition $s -Name K -Namespace W;" +
  "[W.K]::keybd_event(0x5B,0,0,[UIntPtr]::Zero);[W.K]::keybd_event(0x48,0,0,[UIntPtr]::Zero);" +
  "[W.K]::keybd_event(0x48,0,2,[UIntPtr]::Zero);[W.K]::keybd_event(0x5B,0,2,[UIntPtr]::Zero)";
ipcMain.handle("voice:start", () => new Promise((res) => {
  if (process.platform !== "win32") return res(false);
  if (win) { win.setIgnoreMouseEvents(false); win.focus(); win.webContents.focus(); }
  require("child_process").execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", WINH_PS],
    { windowsHide: true, timeout: 15000 }, (err) => res(!err));
}));

// 할 일 파일(아티팩트의 Claude 저장소 자리)
ipcMain.handle("data:read", () => readJson(DATA_FILE, {}));
ipcMain.handle("data:write", (e, key, value) => {
  const all = readJson(DATA_FILE, {});
  if (value == null) delete all[key]; else all[key] = value;
  all._savedAt = new Date().toISOString();
  writeJson(DATA_FILE, all);
  return true;
});
// 가져오기 파일 고르기
ipcMain.handle("data:pickImport", async (e) => {
  const r = await dialog.showOpenDialog(fromWin(e), {
    title: "콩이 할 일 가져오기", properties: ["openFile"],
    filters: [{ name: "콩이 할 일 파일", extensions: ["json", "txt"] }, { name: "모든 파일", extensions: ["*"] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  try { return fs.readFileSync(r.filePaths[0], "utf8"); } catch { return ""; }
});
ipcMain.handle("data:saveExport", async (e, name, text) => {
  const r = await dialog.showSaveDialog(fromWin(e), { title: "콩이 할 일 내보내기", defaultPath: path.join(app.getPath("documents"), name), filters: [{ name: "콩이 할 일 파일", extensions: ["json"] }] });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, text, "utf8");
  return true;
});

// 만든 파일(한글 QR 양식 등) 저장: 저장 창에서 고른 곳에 바이트 그대로
ipcMain.handle("file:saveBytes", async (e, name, bytes, kind, ext) => {
  const r = await dialog.showSaveDialog(fromWin(e), { title: "파일 저장", defaultPath: path.join(app.getPath("documents"), name), filters: [{ name: kind || "파일", extensions: [ext || "bin"] }] });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, Buffer.from(bytes));
  return r.filePath;
});
// 저장한 파일을 기본 프로그램(한글)으로 열기 · 폴더에서 보기 — 콩이가 저장한 .hwpx 만
ipcMain.handle("file:open", async (e, p, inFolder) => {
  if (typeof p !== "string" || !/\.hwpx$/i.test(p) || !fs.existsSync(p)) return "없음";
  if (inFolder) { shell.showItemInFolder(p); return ""; }
  return await shell.openPath(p);
});

app.on("second-instance", () => { showWin(); send("kongi:tray-open"); });
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => app.quit());

app.whenReady().then(() => {
  // 권한: 카메라(실물화상기 스캔)·마이크(설정의 마이크 시험 — 소리 크기만 보고 녹음·전송 안 함)와 클립보드만 허락
  const { session } = require("electron");
  const OK = new Set(["media", "clipboard-read", "clipboard-sanitized-write"]);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(OK.has(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => OK.has(perm));
  dailyBackup();
  // 처음 설치해 켰을 때는 자동 실행을 켜 둔다(트레이에서 끌 수 있음)
  if (!conf.autoStartSet) setAutoStart(true);
  createWindow();
  createTray();
  // 모니터를 빼거나 꽂으면, 또는 배율이 바뀌면 다시 맞춘다
  const refit = () => { const d = pickDisplay(); win?.setBounds(d.workArea); refreshTray(); send("kongi:display-changed", displayInfo(d)); };
  screen.on("display-added", refit); screen.on("display-removed", refit); screen.on("display-metrics-changed", refit);
  // 자동 업데이트: 켜고 30초 뒤 한 번, 그 뒤 3시간마다 보고 하루 지났으면 다시 확인
  setTimeout(updAuto, 30 * 1000); setInterval(updAuto, 3 * 3600 * 1000);
  if (process.argv.includes("--updated")) win.webContents.once("did-finish-load", () => setTimeout(() => send("kongi:updated", app.getVersion()), 3000));
});

/* ----- 자동 업데이트(0.5.9): 새 판이 나오면 콩이 말풍선으로 알리고, [설치]를 누르면 받아서 조용히 설치 → 다시 켜기 -----
   받는 곳: 공개 저장소 dasrim-max/kongi-download 릴리즈(설치 파일 + 확인값 KongiTodo-Setup.exe.sha256).
   확인값이 맞는 파일만 실행한다(다르거나 없으면 설치하지 않음). 판 확인은 GitHub API 대신 릴리즈 페이지 주소로(사용량 제한 없음). */
const UPD_BASE = (!app.isPackaged && process.env.KONGI_UPDATE_BASE) || "https://github.com/dasrim-max/kongi-download/releases";   // 개발 시험만 가짜 서버
const verNum = (v) => String(v || "0").split(".").map((x) => parseInt(x, 10) || 0).reduce((a, x) => a * 1000 + x, 0);
let updPending = null, updBusy = false;
// …/releases/latest 가 넘겨 주는 주소(…/releases/tag/v0.5.9)에서 판 번호만 읽는다(페이지는 받지 않음)
function updLatest() {
  const { net } = require("electron");
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error("새 판을 확인하지 못했어요. 인터넷 연결을 확인해 주세요."));
    const req = net.request({ url: UPD_BASE + "/latest", redirect: "manual", cache: "no-store" });
    const t = setTimeout(() => { req.abort(); fail(); }, 15000);
    req.on("redirect", (code, method, to) => {
      clearTimeout(t); req.abort();
      const m = String(to || "").match(/\/releases\/tag\/v([0-9]+\.[0-9]+\.[0-9]+)\/?$/);
      if (m) resolve(m[1]); else fail();
    });
    req.on("response", () => { clearTimeout(t); req.abort(); fail(); });
    req.on("error", () => { clearTimeout(t); fail(); });
    req.end();
  });
}
// 이번 판에서 바뀐 것(0.6.2~): 릴리즈에 함께 올린 KongiTodo-Changes.json({ "0.6.2": ["짧은 한 줄", …], … })에서
// 지금 판보다 새로운 판들의 줄만 모아 말풍선에 보인다. 못 받으면 빈 목록(말풍선은 그대로 뜸)
async function updChanges(latest, cur) {
  try {
    const { net } = require("electron");
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 10000);
    const r = await net.fetch(`${UPD_BASE}/download/v${latest}/KongiTodo-Changes.json`, { cache: "no-store", signal: ac.signal }).finally(() => clearTimeout(t));
    if (!r.ok) return [];
    const j = JSON.parse((await r.text()).slice(0, 100000));
    const out = [];
    for (const v of Object.keys(j || {}).sort((a, b) => verNum(b) - verNum(a))) {
      if (verNum(v) > verNum(latest) || verNum(v) <= verNum(cur) || !Array.isArray(j[v])) continue;
      for (const x of j[v]) { const line = String(x || "").replace(/\s+/g, " ").trim().slice(0, 80); if (line && !out.includes(line)) out.push(line); }
    }
    return out.slice(0, 12);
  } catch { return []; }
}
async function updCheck(manual) {
  const cur = app.getVersion();
  const latest = await updLatest();
  conf.updLast = Date.now(); saveConf();
  const newer = verNum(latest) > verNum(cur);
  if (newer) updPending = { version: latest, current: cur, notes: `${UPD_BASE}/tag/v${latest}`, changes: await updChanges(latest, cur) };
  if (newer && !manual) {
    const later = conf.updLater || {};
    if (later.v === latest && Date.now() < later.until) return { latest, current: cur, newer, later: true };
    send("kongi:update-available", updPending);
  }
  return { latest, current: cur, newer, notes: newer ? updPending.notes : "" };
}
function updAuto() {
  if (conf.updCheck === false || updBusy) return;
  if (conf.updLast && Date.now() - conf.updLast < 20 * 3600 * 1000 && updAuto.started) return;   // 켤 때 한 번, 그 뒤 하루 한 번
  updAuto.started = true;
  updCheck(false).catch(() => {});
}
// 막 받은 exe 는 백신(Windows Defender)이 검사하는 몇 초 동안 잠겨 "spawn EBUSY" 가 날 수 있다 → 1초마다 20번까지 다시 해 본다(수정 109)
// 오류 문구는 한글로(수정 110: "spawn EBUSY" 처럼 영어가 그대로 보이지 않게). 한글 문구는 그대로, 아니면 뜻을 풀어 쓰고 원래 코드는 괄호에
function koErr(err) {
  const m = String(err?.message || ""), code = String(err?.code || (m.match(/\b(E[A-Z]{3,})\b/) || [])[1] || "");
  if (/[가-힣]/.test(m)) return m;
  const KO = {
    EBUSY: "백신 프로그램이 설치 파일을 검사하는 중이라 실행하지 못했어요. 잠시 뒤 [다시 해 보기]를 눌러 주세요.",
    EPERM: "Windows 가 설치 파일 실행을 막았어요. 잠시 뒤 [다시 해 보기]를 누르거나, 받기 링크에서 직접 받아 설치해 주세요.",
    EACCES: "Windows 가 설치 파일 실행을 막았어요. 잠시 뒤 [다시 해 보기]를 누르거나, 받기 링크에서 직접 받아 설치해 주세요.",
    ENOENT: "받은 설치 파일을 찾지 못했어요(백신이 지웠을 수 있어요). [다시 해 보기]를 눌러 주세요.",
    ENOSPC: "PC 저장 공간이 모자라 설치 파일을 받지 못했어요.",
  };
  return (KO[code] || "설치하지 못했어요. 잠시 뒤 [다시 해 보기]를 누르거나, 받기 링크에서 직접 받아 설치해 주세요.") + (code ? ` (${code})` : "");
}
async function runInstaller(file) {
  for (let i = 0; ; i++) {
    try {
      const ch = require("child_process").spawn(file, ["/S"], { detached: true, stdio: "ignore", windowsHide: true });
      await new Promise((res, rej) => { ch.once("spawn", res); ch.once("error", rej); });
      ch.unref(); return;
    } catch (e) {
      const busy = /EBUSY|EACCES|EPERM/.test(String(e?.code || e?.message));
      if (!busy) throw e;
      if (i >= 19) throw new Error("백신 프로그램이 설치 파일을 아직 검사하고 있어요. 잠시 뒤 [다시 해 보기]를 눌러 주세요.");
      if (i === 0) send("kongi:update-progress", 100);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}
async function updDownload(version) {
  const { net } = require("electron");
  const crypto = require("crypto");
  const url = `${UPD_BASE}/download/v${version}/KongiTodo-Setup.exe`;
  const sr = await net.fetch(url + ".sha256", { cache: "no-store" });
  const want = sr.ok ? (await sr.text()).trim().toLowerCase().slice(0, 64) : "";
  if (!/^[0-9a-f]{64}$/.test(want)) throw new Error("이 판은 확인값이 없어 자동 설치할 수 없어요. 받기 링크에서 직접 받아 주세요.");
  const r = await net.fetch(url, { cache: "no-store" });
  if (!r.ok || !r.body) throw new Error("설치 파일을 받지 못했어요. 인터넷 연결을 확인해 주세요.");
  const total = +r.headers.get("content-length") || 0;
  // 지난번 받은 설치 파일은 지우고(백신이 잡고 있으면 그냥 둠), 매번 새 이름으로 받는다(수정 109: 잡혀 있는 파일을 덮어쓰지 않게)
  const tmp = app.getPath("temp");
  try { for (const n of fs.readdirSync(tmp)) if (/^KongiTodo-Setup-.*\.exe$/.test(n)) { try { fs.unlinkSync(path.join(tmp, n)); } catch {} } } catch {}
  const file = path.join(tmp, `KongiTodo-Setup-${version}-${Date.now().toString(36)}.exe`);
  const out = fs.createWriteStream(file), hash = crypto.createHash("sha256");
  const reader = r.body.getReader(); let got = 0, lastPct = -1;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      const b = Buffer.from(value); hash.update(b); got += b.length;
      if (!out.write(b)) await new Promise((res) => out.once("drain", res));
      const pct = total ? Math.floor((got / total) * 100) : -1;
      if (pct !== lastPct) { lastPct = pct; send("kongi:update-progress", pct); }
    }
  } finally { await new Promise((res) => { out.once("close", res); out.end(); }); }   // 'finish' 가 아니라 파일이 닫힌 뒤('close')에 실행해야 Windows 가 "사용 중(EBUSY)"이라 하지 않음
  if (hash.digest("hex") !== want) { try { fs.unlinkSync(file); } catch {} throw new Error("받은 파일이 원래 파일과 달라서 설치하지 않았어요. 잠시 뒤 다시 해 주세요."); }
  return file;
}
ipcMain.handle("update:check", async () => { try { return await updCheck(true); } catch (e) { return { error: /[가-힣]/.test(String(e?.message)) ? e.message : "새 판을 확인하지 못했어요. 인터넷 연결을 확인해 주세요." }; } });
ipcMain.handle("update:pending", () => (updPending && verNum(updPending.version) > verNum(app.getVersion()) ? updPending : null));
ipcMain.handle("update:later", (e, v) => { conf.updLater = { v: String(v), until: Date.now() + 24 * 3600 * 1000 }; saveConf(); return true; });
ipcMain.handle("update:setAuto", (e, on) => { conf.updCheck = !!on; saveConf(); if (on) updAuto(); return true; });
ipcMain.handle("update:info", () => ({ auto: conf.updCheck !== false, last: conf.updLast || 0, current: app.getVersion() }));
ipcMain.handle("update:install", async (e, version) => {
  if (updBusy) return { error: "이미 받는 중이에요" };
  if (!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(String(version)) || verNum(version) <= verNum(app.getVersion())) return { error: "설치할 새 판이 없어요" };
  const dry = !app.isPackaged && !!process.env.KONGI_UPDATE_DRYRUN;   // 개발 시험: 받고 확인만, 설치는 안 함
  if (process.platform !== "win32" && !dry) return { error: "Windows 에서만 자동 설치돼요" };
  updBusy = true;
  try {
    const file = await updDownload(version);
    send("kongi:update-progress", 100);
    if (dry) return { ok: true, dry: file };
    // 설치 파일을 조용히(/S) 실행하고 콩이는 끈다 → 설치가 끝나면 설치 파일이 콩이를 다시 켠다(--updated)
    await runInstaller(file);
    setTimeout(quitApp, 400);
    return { ok: true };
  } catch (err) { return { error: koErr(err) }; }
  finally { updBusy = false; }
});

/* ----- 말로 체크 음성 인식(Vosk, 0.4.0) -----
   한국어 음성 모델(공개, Apache 2.0)을 처음 한 번만 받아 이 컴퓨터에 둔다(설치 파일에 넣으면 너무 커짐).
   인식은 콩이 화면 안(WASM)에서 이 컴퓨터만으로 하고, 소리·이름은 밖으로 보내지 않는다. */
const VOICE_DIR = path.join(DATA_DIR, "voice");
const VOICE_FILE = path.join(VOICE_DIR, "ko-small-0.22.tar.gz");
const VOICE_URL = "https://alphacephei.com/vosk/models/vosk-model-small-ko-0.22.zip";
let voiceBusy = false;
function voiceInfo() {
  try { const st = fs.statSync(VOICE_FILE); return { ok: true, url: require("url").pathToFileURL(VOICE_FILE).href, size: st.size }; }
  catch { return { ok: false }; }
}
// zip(모델 누리집 형태) → tar.gz(콩이 음성 인식이 읽는 형태)
function zipToTarGz(zipBuf) {
  const { unzipSync } = require(path.join(__dirname, "app", "vendor", "fflate.js"));
  const files = unzipSync(new Uint8Array(zipBuf));
  const names = Object.keys(files).filter((n) => !n.endsWith("/"));
  if (!names.some((n) => /(^|\/)am\/final\.mdl$/.test(n)) || !names.some((n) => /(^|\/)conf\/model\.conf$/.test(n))) throw new Error("음성 모델 파일이 아니에요");
  const parts = [];
  const oct = (n, len) => n.toString(8).padStart(len - 1, "0") + "\0";
  const now = Math.floor(Date.now() / 1000);
  function entry(n, data, dir) {
    const name = Buffer.from(n, "utf8");
    if (name.length > 99) throw new Error("파일 이름이 너무 길어요: " + n);
    const h = Buffer.alloc(512), size = dir ? 0 : data.length;
    name.copy(h, 0); h.write(oct(dir ? 0o755 : 0o644, 8), 100); h.write(oct(0, 8), 108); h.write(oct(0, 8), 116);
    h.write(oct(size, 12), 124); h.write(oct(now, 12), 136);
    h.write("        ", 148); h.write(dir ? "5" : "0", 156); h.write("ustar\0", 257); h.write("00", 263);
    let sum = 0; for (const b of h) sum += b; h.write(oct(sum, 7) + " ", 148);
    parts.push(h);
    if (dir) return;
    parts.push(Buffer.from(data.buffer, data.byteOffset, data.length));
    const pad = (512 - (data.length % 512)) % 512; if (pad) parts.push(Buffer.alloc(pad));
  }
  // 폴더 항목을 먼저(풀 때 폴더가 있어야 파일을 넣을 수 있음)
  const dirs = new Set();
  for (const n of names) { const p = n.split("/"); for (let i = 1; i < p.length; i++) dirs.add(p.slice(0, i).join("/") + "/"); }
  for (const d of [...dirs].sort()) entry(d, null, true);
  for (const n of names) entry(n, files[n], false);
  parts.push(Buffer.alloc(1024));
  return require("zlib").gzipSync(Buffer.concat(parts), { level: 1 });
}
function voiceSave(zipBuf) {
  const gz = zipToTarGz(zipBuf);
  fs.mkdirSync(VOICE_DIR, { recursive: true });
  const tmp = VOICE_FILE + ".part"; fs.writeFileSync(tmp, gz); fs.renameSync(tmp, VOICE_FILE);
  return voiceInfo();
}
ipcMain.handle("voice:info", () => voiceInfo());
ipcMain.handle("voice:download", async () => {
  if (voiceBusy) return { ok: false, error: "받는 중이에요" };
  voiceBusy = true;
  try {
    const r = await require("electron").net.fetch(VOICE_URL);   // 크롬과 같은 네트워크(학교 프록시 설정을 따름)
    if (!r.ok) throw new Error("HTTP " + r.status);
    const total = +r.headers.get("content-length") || 0, chunks = []; let got = 0, last = 0;
    for await (const c of r.body) { chunks.push(Buffer.from(c)); got += c.length; if (Date.now() - last > 300) { last = Date.now(); send("kongi:voice-progress", got, total); } }
    send("kongi:voice-progress", got, total);
    return voiceSave(Buffer.concat(chunks));
  } catch (e) { return { ok: false, error: String(e?.message || e) }; }
  finally { voiceBusy = false; }
});
ipcMain.handle("voice:import", async () => {
  const r = await dialog.showOpenDialog(win, { title: "음성 모델 파일 고르기 (vosk-model-small-ko-0.22.zip)", filters: [{ name: "음성 모델(zip)", extensions: ["zip"] }], properties: ["openFile"] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
  try { return voiceSave(fs.readFileSync(r.filePaths[0])); } catch (e) { return { ok: false, error: String(e?.message || e) }; }
});
ipcMain.handle("voice:remove", () => { try { fs.rmSync(VOICE_DIR, { recursive: true, force: true }); } catch {} return voiceInfo(); });

/* ----- 📱 폰 · 동기화(0.5.0): 쌤허브 kongi-sync 서버 함수와 주고받기 -----
   규칙: docs/콩이-동기화-서버.md. 기기 출입증(kd1_…)은 이 파일(main)만 갖고 화면에는 주지 않는다.
   잠금 열쇠는 화면이 잠그고 여는 데 필요해서 화면에 준다(서버로는 가지 않음). 둘 다 Windows 보호 저장(safeStorage)으로 잠가 둔다. */
const SYNC_URL = (!app.isPackaged && process.env.KONGI_SYNC_URL) || "https://tcgjldvplpdymdcsdray.supabase.co/functions/v1/kongi-sync";   // packages/shared/config.js 의 SUPABASE_URL (개발 시험만 가짜 서버)
const SYNC_APIKEY = "sb_publishable_7W-w22VFn-o9WW-wMZgq5w_ZUcC8_mo";                   // 같은 곳의 SUPABASE_PUBLISHABLE_KEY(공개 키)
const SYNC_FILE = path.join(DATA_DIR, "kongi-sync.json");
function syncRead() {
  const raw = readJson(SYNC_FILE, {});
  const { safeStorage } = require("electron");
  const dec = (v) => { if (!v) return ""; try { return v.startsWith("ss:") ? safeStorage.decryptString(Buffer.from(v.slice(3), "base64")) : v.replace(/^pt:/, ""); } catch { return ""; } };
  return { token: dec(raw.token), key: dec(raw.key), deviceId: raw.deviceId || "", name: raw.name || "", groups: dec(raw.groups) };
}
function syncWrite(st) {
  const { safeStorage } = require("electron");
  const ok = safeStorage.isEncryptionAvailable();
  const enc = (v) => (!v ? "" : ok ? "ss:" + safeStorage.encryptString(v).toString("base64") : "pt:" + v);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(SYNC_FILE, JSON.stringify({ token: enc(st.token), key: enc(st.key), deviceId: st.deviceId || "", name: st.name || "", groups: enc(st.groups) }));
}
function pcName() { const h = String(require("os").hostname() || "").replace(/[^\w.-]/g, "").slice(0, 24); return ("학교 PC" + (h ? " · " + h : "")).slice(0, 40); }
ipcMain.handle("sync:state", () => { const st = syncRead(); return { linked: !!st.token, key: st.key || "", deviceId: st.deviceId, name: st.name || pcName() }; });
ipcMain.handle("sync:setKey", (e, key) => { if (key && !/^[A-Za-z0-9_-]{43}$/.test(key)) return false; const st = syncRead(); st.key = key || ""; syncWrite(st); return true; });
ipcMain.handle("sync:forget", (e, what) => { const st = syncRead(); if (what === "all" || what === "token") { st.token = ""; st.deviceId = ""; } if (what === "all") { st.key = ""; st.groups = ""; } syncWrite(st); return true; });
// 👥 그룹(0.6.0): 그룹 코드(= 그룹 열쇠의 원본)는 출입증처럼 Windows 보호 저장으로 잠가 둔다. 화면이 잠그고 열어야 해서 화면에 준다(서버로는 찾기 값만 감)
ipcMain.handle("sync:groups", () => { try { const v = JSON.parse(syncRead().groups || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } });
ipcMain.handle("sync:setGroups", (e, v) => { if (!v || typeof v !== "object") return false; const j = JSON.stringify(v); if (j.length > 200000) return false; const st = syncRead(); st.groups = j; syncWrite(st); return true; });
// body.action 만 허용된 것. 출입증이 있으면 붙인다(link_start/link_poll 은 출입증 없이). link_poll 이 출입증을 주면 여기서 저장하고 화면에는 빼서 돌려준다
const SYNC_ACTIONS = new Set(["link_start", "link_poll", "status", "pull", "push", "inbox_ack", "devices", "revoke", "items_clear",
  "group_create", "group_peek", "group_join", "group_list", "group_members", "group_rename_me", "group_leave", "group_pull", "group_push", "group_set", "group_member_set", "group_kick", "group_delete"]);
ipcMain.handle("sync:call", async (e, body) => {
  if (!body || !SYNC_ACTIONS.has(body.action)) return { ok: false, status: 400, data: { message: "할 수 없는 요청이에요" } };
  const st = syncRead();
  const noAuth = body.action === "link_start" || body.action === "link_poll";
  if (!noAuth && !st.token) return { ok: false, status: 401, data: { error: "not_linked", message: "쌤허브에 연결되어 있지 않아요" } };
  if (body.action === "link_start") body = { ...body, name: pcName(), kind: "pc" };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await require("electron").net.fetch(SYNC_URL, {
      method: "POST", signal: ctl.signal,
      headers: { "Content-Type": "application/json", apikey: SYNC_APIKEY, ...(noAuth ? {} : { Authorization: "Bearer " + st.token }) },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (body.action === "link_poll" && data?.status === "approved" && data.token) {
      st.token = data.token; st.deviceId = data.device_id || ""; st.name = pcName(); syncWrite(st);
      delete data.token;
    }
    if (r.status === 401 && !noAuth) { st.token = ""; syncWrite(st); }   // 끊긴 출입증: 다시 연결하게
    return { ok: r.ok, status: r.status, data };
  } catch { return { ok: false, status: 0, data: { message: "인터넷에 연결되지 않았어요. 연결되면 다시 할게요." } }; }
  finally { clearTimeout(t); }
});

/* ----- 📋 고른 프로그램에서 복사하면 콩이가 바로 받기(0.6.2) -----
   선생님이 고른 프로그램(예: 메신저)에서 글을 복사(Ctrl+C·전체 복사)하면, 그 글을 콩이에 붙여 넣은 것처럼 바로 할 일로 넣는다.
   - 켜 둔 동안만, 고른 프로그램에서 복사한 글만 본다(다른 프로그램에서 복사한 글은 읽지도 않음). 글은 이 PC 콩이에만.
   - 누가 복사했는지는 Windows 의 클립보드 번호·주인 창(user32)만 묻는 작은 PowerShell 이 알려 준다(0.4초마다, 글 내용은 안 읽음).
   - 수업모드에서는 화면이 받지 않는다(교실 화면에 뜨지 않게). */
const CLIP_MAX = 5;
let clipProc = null, clipPick = null, clipLast = { text: "", at: 0 }, clipBuf = "";
const clipConf = () => ({ on: !!conf.clipOn, apps: Array.isArray(conf.clipApps) ? conf.clipApps : [] });
const CLIP_PS = `$ErrorActionPreference='SilentlyContinue'
try { [Console]::OutputEncoding=[Text.Encoding]::UTF8 } catch {}
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class KongiClip {
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] public static extern IntPtr GetClipboardOwner();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
}
"@
$parent = [int]$env:KONGI_PARENT
$last = [KongiClip]::GetClipboardSequenceNumber()
[Console]::Out.WriteLine("ready"); [Console]::Out.Flush()
while ($true) {
  Start-Sleep -Milliseconds 400
  if (-not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { exit }
  $s = [KongiClip]::GetClipboardSequenceNumber()
  if ($s -eq $last) { continue }
  $last = $s
  $h = [KongiClip]::GetClipboardOwner()
  if ($h -eq [IntPtr]::Zero) { $h = [KongiClip]::GetForegroundWindow() }
  $p = [uint32]0; [void][KongiClip]::GetWindowThreadProcessId($h, [ref]$p)
  $n = ''; $d = ''
  $pr = Get-Process -Id $p -ErrorAction SilentlyContinue
  if ($pr) { $n = $pr.ProcessName; try { $d = $pr.MainModule.FileVersionInfo.FileDescription } catch {} }
  [Console]::Out.WriteLine("clip\`t$p\`t$n\`t$d"); [Console]::Out.Flush()
}
`;
function clipCmd() {
  if (!app.isPackaged && process.env.KONGI_CLIP_FAKE) return [process.execPath, [process.env.KONGI_CLIP_FAKE], { ELECTRON_RUN_AS_NODE: "1" }];   // 개발 시험: 가짜 알림
  if (process.platform !== "win32") return null;
  return ["powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(CLIP_PS, "utf16le").toString("base64")], {}];
}
function clipNeed() { const c = clipConf(); return !!clipPick || (c.on && c.apps.length > 0); }
function clipSync() {
  if (clipNeed()) { if (!clipProc) clipStart(); }
  else if (clipProc) { try { clipProc.kill(); } catch {} clipProc = null; }
}
function clipStart() {
  const c = clipCmd(); if (!c) return;
  const [cmd, args, env] = c;
  try {
    clipProc = require("child_process").spawn(cmd, args, { windowsHide: true, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, ...env, KONGI_PARENT: String(process.pid) } });
  } catch { clipProc = null; return; }
  const me = clipProc; clipBuf = "";
  me.stdout.setEncoding("utf8");
  me.stdout.on("data", (d) => {
    clipBuf += d; let i;
    while ((i = clipBuf.indexOf("\n")) >= 0) { const line = clipBuf.slice(0, i).replace(/\r$/, ""); clipBuf = clipBuf.slice(i + 1); clipLine(line); }
  });
  me.on("exit", () => { if (clipProc === me) { clipProc = null; setTimeout(clipSync, 5000); } });   // 꺼지면 5초 뒤 다시(필요할 때만)
  me.on("error", () => { if (clipProc === me) clipProc = null; });
}
function clipLine(line) {
  const [kind, pid, name, desc] = line.split("\t");
  if (kind !== "clip") return;
  const exe = String(name || "").trim(), label = String(desc || "").trim() || exe;
  if (!exe || +pid === process.pid || /^(KongiTodo|할 일 콩이|electron)$/i.test(exe)) return;   // 콩이 자신이 복사한 것은 무시
  if (clipPick) {   // [＋ 프로그램 고르기] 뒤 처음 복사한 프로그램을 고른다
    const p = clipPick; clipPick = null; clearTimeout(p.timer);
    const apps = clipConf().apps.filter((a) => a.exe.toLowerCase() !== exe.toLowerCase());
    if (apps.length >= CLIP_MAX) { send("kongi:clip-picked", { error: `프로그램은 ${CLIP_MAX}개까지 고를 수 있어요` }); clipSync(); return; }
    apps.push({ exe, label: label.slice(0, 40) }); conf.clipApps = apps; conf.clipOn = true; saveConf();
    send("kongi:clip-picked", { exe, label }); clipSync(); return;
  }
  const c = clipConf();
  if (!c.on || !c.apps.some((a) => a.exe.toLowerCase() === exe.toLowerCase())) return;
  let text = "";
  try { text = clipboard.readText(); } catch {}
  text = String(text || "").replace(/\r\n/g, "\n").trim();
  if (text.length < 2 || text.length > 4000) return;
  if (text === clipLast.text && Date.now() - clipLast.at < 10 * 60 * 1000) return;   // 같은 글을 또 복사하면 한 번만
  clipLast = { text, at: Date.now() };
  send("kongi:clip", { text, app: (c.apps.find((a) => a.exe.toLowerCase() === exe.toLowerCase()) || {}).label || label });
}
ipcMain.handle("clip:info", () => ({ ...clipConf(), max: CLIP_MAX, can: !!clipCmd(), picking: !!clipPick }));
ipcMain.handle("clip:setOn", (e, on) => { conf.clipOn = !!on; saveConf(); clipSync(); return clipConf(); });
ipcMain.handle("clip:remove", (e, exe) => { conf.clipApps = clipConf().apps.filter((a) => a.exe !== String(exe)); saveConf(); clipSync(); return clipConf(); });
ipcMain.handle("clip:pick", (e, on) => {
  if (clipPick) { clearTimeout(clipPick.timer); clipPick = null; }
  if (on) clipPick = { timer: setTimeout(() => { clipPick = null; send("kongi:clip-picked", { error: "1분 안에 복사하지 않아서 고르기를 멈췄어요" }); clipSync(); }, 60 * 1000) };
  clipSync();
  return !!clipCmd();
});
app.whenReady().then(() => setTimeout(clipSync, 3000));
app.on("will-quit", () => { try { clipProc?.kill(); } catch {} });
