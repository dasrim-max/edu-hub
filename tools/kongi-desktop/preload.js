// 아티팩트의 claude.use(...) 를 Windows 프로그램 기능으로 바꿔 주는 다리.
// 콩이 화면 코드(kongi.js)는 아티팩트와 같은 것을 쓰고, 여기서 주는 것만 다르다.
//   desktop  → Electron 창·트레이·단축키·메뉴·모니터
//   db, user → 이 컴퓨터의 파일(%APPDATA%\KongiTodo\kongi-data.json)
//   dictation, sample → 없음(받아쓰기는 Win+H 안내, 그리기는 이 컴퓨터 스티커만)
"use strict";
const { contextBridge, ipcRenderer, webUtils } = require("electron");

const inv = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
const listeners = { tray: new Map(), menu: new Map(), shortcut: new Map() };
let nextId = 1;
ipcRenderer.on("kongi:tray-click", (e, id) => { try { listeners.tray.get(id)?.(); } catch {} });
ipcRenderer.on("kongi:menu-click", (e, id) => { try { listeners.menu.get(id)?.(); } catch {} });
ipcRenderer.on("kongi:shortcut", (e, id) => { try { listeners.shortcut.get(id)?.(); } catch {} });

function strip(items, map) {
  map.clear();
  return (items || []).map((m) => {
    if (m.type === "separator") return { type: "separator" };
    const id = nextId++;
    if (typeof m.click === "function") map.set(id, m.click);
    return { id, label: String(m.label || ""), enabled: m.enabled !== false };
  });
}

const desktop = {
  window: {
    // 아티팩트는 창 설정을 바꾸면 창을 다시 만들기도 한다. 프로그램은 처음부터 투명한 바탕화면 창이므로 늘 "바로 적용"
    setOptions: async (o) => { if (o && "alwaysOnTop" in o) await inv("win:onTop", !!o.alwaysOnTop); return { applied: "now" }; },
    setBounds: (b) => inv("win:setBounds", b),
    getBounds: () => inv("win:getBounds"),
    setIgnoreMouseEvents: (ignore, opts) => inv("win:ignore", !!ignore, opts && opts.forward ? { forward: true } : undefined),
    show: () => inv("win:show"),
    hide: () => inv("win:hide"),
  },
  screen: {
    getAllDisplays: () => inv("screen:displays"),   // 고른 모니터 하나만 준다(콩이는 그 모니터에만)
    getCursorScreenPoint: () => inv("screen:cursor"),
  },
  permissions: {
    state: async () => ({ overlay: "granted", shortcuts: "granted", "menu-bar": "granted" }),
    request: async () => ({ overlay: "granted", shortcuts: "granted", "menu-bar": "granted" }),
    manage: async () => {},
  },
  tray: { set: (t) => inv("tray:set", { toolTip: t && t.toolTip, menu: strip(t && t.menu, listeners.tray) }) },
  Menu: { popup: (items) => inv("menu:popup", strip(items, listeners.menu)) },
  globalShortcut: {
    register: async (accel, cb) => { const id = nextId++; listeners.shortcut.set(id, cb); const ok = await inv("shortcut:register", accel, id); if (!ok) throw new Error("단축키를 다른 프로그램이 쓰고 있어요: " + accel); },
  },
  app: { dock: { setIcon: async () => {} } },
};

// Claude 저장소 자리: 이 컴퓨터 파일. 문서 이름(todos, skin)마다 칸 하나
let cache = null;
const readAll = () => (cache ||= inv("data:read").then((v) => v || {}, () => ({})));
function doc(name) {
  return {
    async set(value) { const all = await readAll(); all[name] = value; await inv("data:write", name, value); },
    async delete() { const all = await readAll(); delete all[name]; await inv("data:write", name, null); },
    onSnapshot(cb, onErr) {
      readAll().then((all) => {
        const v = all[name];
        cb({ exists: v != null, data: () => (v == null ? undefined : JSON.parse(JSON.stringify(v))), metadata: { fromCache: false } });
      }, (e) => onErr && onErr(e));
      return () => {};
    },
  };
}
const db = { collection: () => ({ doc }) };
const user = { id: async () => "this-pc" };

contextBridge.exposeInMainWorld("claude", {
  use: async (name) => {
    if (name === "desktop") return desktop;
    if (name === "db") return db;
    if (name === "user") return user;
    const e = new Error("이 프로그램에서는 쓸 수 없어요: " + name); e.code = "unavailable"; throw e;
  },
});

// 프로그램에만 있는 것(설정 화면의 모니터·자동 실행·가져오기 등)
contextBridge.exposeInMainWorld("kongiApp", {
  info: () => inv("program:info"),
  setAutoStart: (on) => inv("program:autoStart", !!on),
  displays: () => inv("screen:all"),
  chooseDisplay: (id) => inv("screen:choose", id),
  openDataDir: () => inv("program:openDataDir"),
  pickImport: () => inv("data:pickImport"),
  saveExport: (name, text) => inv("data:saveExport", name, text),
  saveBytes: (name, bytes, kind, ext) => inv("file:saveBytes", name, bytes, kind, ext),
  openFile: (path, inFolder) => inv("file:open", path, !!inFolder),
  openExternal: (url) => inv("open:external", url),
  openWinSettings: (k) => inv("open:winSettings", String(k)),   // "sound" | "camera" | "mic"
  focusWin: () => inv("win:focus"),
  voiceStart: () => inv("voice:start"),   // Win+H(Windows 받아쓰기) 켜기 — 성공하면 true
  // 콩이 음성 인식(Vosk): 모델 정보·받기·파일에서 넣기·지우기
  voiceInfo: () => inv("voice:info"),
  voiceDownload: () => inv("voice:download"),
  voiceImport: () => inv("voice:import"),
  voiceRemove: () => inv("voice:remove"),
  // 📱 폰 · 동기화(쌤허브 kongi-sync). 출입증은 프로그램 안에만, 화면은 상태·열쇠만 받음
  syncState: () => inv("sync:state"),
  syncCall: (body) => inv("sync:call", body),
  syncSetKey: (key) => inv("sync:setKey", key),
  syncForget: (what) => inv("sync:forget", what),
  // 📎 PC 파일 붙이기(0.6.1): 경로는 이 PC 에만. 끌어 놓은 파일의 경로는 webUtils 로(Electron 32~ 는 File.path 없음)
  pickFiles: (folder) => inv("file:pickLink", !!folder),
  openLink: (p) => inv("file:openLink", p),
  pathOf: (file) => { try { return webUtils.getPathForFile(file) || ""; } catch { return ""; } },
  fileCheck: (paths) => inv("file:checkLink", paths),
  syncGroups: () => inv("sync:groups"),
  syncSetGroups: (v) => inv("sync:setGroups", v),
  // 📋 고른 프로그램에서 복사하면 바로 받기(0.6.2)
  clipInfo: () => inv("clip:info"),
  clipSetOn: (on) => inv("clip:setOn", !!on),
  clipRemove: (exe) => inv("clip:remove", String(exe)),
  clipPick: (on) => inv("clip:pick", !!on),
  onClip: (cb) => ipcRenderer.on("kongi:clip", (e, d) => cb(d)),
  onClipPicked: (cb) => ipcRenderer.on("kongi:clip-picked", (e, d) => cb(d)),
  // 자동 업데이트(0.5.9)
  updateCheck: () => inv("update:check"),
  updatePending: () => inv("update:pending"),
  updateLater: (v) => inv("update:later", String(v)),
  updateSetAuto: (on) => inv("update:setAuto", !!on),
  updateInfo: () => inv("update:info"),
  updateInstall: (v) => inv("update:install", String(v)),
  onUpdateAvailable: (cb) => ipcRenderer.on("kongi:update-available", (e, info) => cb(info)),
  onUpdateProgress: (cb) => ipcRenderer.on("kongi:update-progress", (e, pct) => cb(pct)),
  onUpdated: (cb) => ipcRenderer.on("kongi:updated", (e, v) => cb(v)),
  onVoiceProgress: (cb) => ipcRenderer.on("kongi:voice-progress", (e, got, total) => cb(got, total)),
  openPrint: (html) => inv("print:open", String(html)),   // 인쇄 화면(QR 라벨 등)을 새 창으로
  quit: () => inv("program:quit"),
  onDisplayChanged: (cb) => ipcRenderer.on("kongi:display-changed", (e, d) => cb(d)),
  onTrayOpen: (cb) => ipcRenderer.on("kongi:tray-open", () => cb()),
  onProgramChanged: (cb) => ipcRenderer.on("kongi:program-changed", () => cb()),
});
