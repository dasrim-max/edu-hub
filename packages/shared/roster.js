// 학생 실명 표: 이 컴퓨터(교사 컴퓨터·교실 모니터)와, 교사가 넣어 준 교실 태블릿에만 저장한다. 서버로는 절대 보내지 않는다(이 파일은 네트워크를 쓰지 않음).
// 서버에는 학년·반·번호·학생이 고른 별명만 있고, 교사 화면은 이 표로 학생 id → 실명을 바꿔 보여 준다. 설계: docs/학생-가명-설계.md
//
//   import { loadRoster, nameOf, hasRoster } from "/shared/roster.js";
//   await loadRoster(hub.user.id);        // 이 컴퓨터의 실명 표를 읽어 둔다(교사별로 따로). 없거나 막혀 있으면 빈 표
//   nameOf(student)                       // 실명 표에 있으면 "김민준", 없으면 "7번 · 파란고래"(별명 전이면 "7번")
//   student = { id, grade, class_no, number, nickname } — 앱은 학생을 id 로 기록하고, 보여 줄 때만 nameOf 를 부른다
//
// 실명 표를 고치는 것(학생 명단 화면): setNames, removeNames, clearRoster, exportBackup(비밀번호), importBackup(파일, 비밀번호)
// 실명 표가 바뀌면 window 에 "ss:roster" 이벤트가 난다(같은 컴퓨터의 다른 탭에도 BroadcastChannel 로 알림).
// 실명 표가 없을 때 안내: loadRoster 를 부른 교사 화면에서 nameOf 가 실명 표 없이 "7번 · 파란고래"를 돌려주면,
//   "이 컴퓨터에는 학생 실명 표가 없어요" 알림(학생 명단 열기 단추)을 아래에 한 번 띄운다(이 탭에서 한 번, 학생 명단 화면 제외). 앱이 할 일은 없다.
// 학년 말 자동 삭제: 3월 1일이 되면 그해 1월 31일까지 넣은 실명을 지운다(2월에 미리 넣은 새 학년 명단은 남김). 서버 명단도 같은 규칙.
import { studentLabel } from "./util.js";
import { PATHS } from "./config.js";

export { studentLabel };

const DB_NAME = "ss-roster", STORE = "rosters";
const enc = new TextEncoder(), dec = new TextDecoder();

let owner = null;                 // 지금 읽어 둔 실명 표의 교사 id
let byId = new Map();             // 학생 id → { id, grade, class_no, number, name }
let byNum = new Map();            // "학년-반-번호" → 같은 것(학생을 지웠다 다시 만들어도 같은 번호면 이어짐)
let persisted = true;             // 이 컴퓨터에 저장되는지(막혔으면 이 화면이 열려 있는 동안만)
let purged = 0;                   // 이번에 읽을 때 학년 말 자동 삭제로 지운 수(명단 화면 안내용)
const numKey = (e) => `${e.grade}-${e.class_no}-${e.number}`;

/* ───────── 찾기 ───────── */

/** 교사 화면에 보여 줄 학생 이름: 이 컴퓨터의 실명 표에 있으면 실명, 없으면 "7번 · 파란고래" */
export function nameOf(s) {
  if (!s) return "학생";
  const e = (s.id && byId.get(s.id)) || (s.number && byNum.get(numKey(s)));
  if (!e && owner && byId.size === 0) noRosterNotice();
  return e?.name || studentLabel(s);
}

/* ───────── 실명 표가 없을 때 안내(교사 화면, 탭마다 한 번) ───────── */

const NOTICE_KEY = "ss-roster-notice";
let noticed = false;
function noRosterNotice() {
  if (noticed) return;
  noticed = true;
  if (typeof document === "undefined" || location.pathname === PATHS.students) return;
  try { if (sessionStorage.getItem(NOTICE_KEY)) return; sessionStorage.setItem(NOTICE_KEY, "1"); } catch { /* 저장이 막혀도 이 화면에서 한 번만 */ }
  setTimeout(() => {
    if (byId.size) return;   // 그사이 실명 표가 들어왔으면 띄우지 않음
    let host = document.querySelector(".ss-toast-host");
    if (!host) {
      host = document.createElement("div");
      host.className = "ss-toast-host";
      host.setAttribute("role", "status");
      document.body.append(host);
    }
    const t = document.createElement("div");
    t.className = "ss-toast";
    t.append("이 컴퓨터에는 학생 실명 표가 없어 번호·별명으로 보여요.");
    const open = document.createElement("a");
    open.className = "ss-btn ss-btn--sm ss-btn--yellow";
    open.href = PATHS.students;
    open.target = "_blank";
    open.rel = "noopener";
    open.textContent = "학생 명단 열기";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "ss-btn ss-btn--sm";
    close.textContent = "닫기";
    const dismiss = () => { clearTimeout(timer); t.remove(); removeEventListener("ss:roster", onRoster); };
    const onRoster = () => { if (byId.size) dismiss(); };
    open.addEventListener("click", () => setTimeout(dismiss, 0));
    close.addEventListener("click", dismiss);
    addEventListener("ss:roster", onRoster);
    t.append(open, close);
    host.append(t);
    const timer = setTimeout(dismiss, 15000);
  }, 0);
}
/** 실명만(없으면 "") — 명단 화면의 실명 칸용 */
export function realNameOf(s) {
  const e = s && ((s.id && byId.get(s.id)) || (s.number && byNum.get(numKey(s))));
  return e?.name || "";
}
export const hasRoster = () => byId.size > 0;
export const rosterCount = () => byId.size;
/** 실명 표가 이 컴퓨터에 저장되는지(사생활 보호 창 등에서 막히면 false: 이 화면이 열려 있는 동안만 기억) */
export const rosterPersisted = () => persisted;
/** 반 하나의 실명 수(명단 화면 안내용) */
export const rosterCountIn = (grade, class_no) => [...byId.values()].filter((e) => e.grade === grade && e.class_no === class_no).length;
/** 방금 읽을 때 학년 말 자동 삭제로 지운 실명 수 */
export const rosterPurged = () => purged;

/* ───────── 학년 말 자동 삭제 ───────── */

/**
 * 이 날짜에 남겨 둘 실명의 기준: 이 시각보다 먼저 넣은 것은 지난 학년 것이라 지운다.
 * 3월 1일부터 다음 해 2월 말일까지는 "그 학년이 시작된 해의 2월 1일"(2월에 미리 넣은 새 학년 명단은 남김).
 * 예: 2027-02-20 → 2026-02-01, 2027-03-01 → 2027-02-01. 날짜는 이 컴퓨터의 시간(한국)
 */
export function yearEndCutoff(now = new Date()) {
  const y = now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1;
  return new Date(y, 1, 1);
}
/** 2월이면 true: 명단 화면에 "3월 1일에 지난 학년 명단이 지워져요"를 보여 준다 */
export const yearEndSoon = (now = new Date()) => now.getMonth() === 1;

/* ───────── 저장(IndexedDB) ───────── */

let dbp = null;
function db() {
  return (dbp ??= new Promise((ok, fail) => {
    try {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fail(r.error);
      r.onblocked = () => fail(new Error("blocked"));
    } catch (e) { fail(e); }
  }).catch(() => null));
}
async function idb(mode, fn) {
  const d = await db();
  if (!d) return { ok: false };
  return new Promise((done) => {
    try {
      const t = d.transaction(STORE, mode), req = fn(t.objectStore(STORE));
      t.oncomplete = () => done({ ok: true, value: req?.result });
      t.onerror = t.onabort = () => done({ ok: false });
    } catch { done({ ok: false }); }
  });
}

function setAll(entries) {
  byId = new Map(); byNum = new Map();
  for (const e of entries) {
    if (!e || typeof e.id !== "string" || typeof e.name !== "string" || !e.name) continue;
    const v = { id: e.id, grade: Number(e.grade), class_no: Number(e.class_no), number: Number(e.number), name: e.name, saved_at: typeof e.saved_at === "string" ? e.saved_at : new Date().toISOString() };
    byId.set(v.id, v);
    if (v.number) byNum.set(numKey(v), v);
  }
}
const allEntries = () => [...byId.values()];
/** 시험용: 저장 없이 실명 표를 채운다 */
export const _setRosterForTest = (entries) => setAll(entries);

let chan = null;
function announce(local = true) {
  try { window.dispatchEvent(new CustomEvent("ss:roster", { detail: { count: byId.size } })); } catch { /* 화면 없음 */ }
  if (local) try { chan?.postMessage({ owner }); } catch { /* 무시 */ }
}

/** 교사 id 의 실명 표를 읽어 둔다. 같은 교사면 다시 읽지 않는다(force 로 다시) */
export async function loadRoster(teacherId, { force = false } = {}) {
  if (!teacherId) throw new Error("loadRoster: 교사 id 가 필요해요");
  if (owner === teacherId && !force) return rosterCount();
  if (owner !== teacherId) { owner = teacherId; setAll([]); }
  const r = await idb("readonly", (s) => s.get(teacherId));
  persisted = r.ok;
  purged = 0;
  if (r.ok) {
    // 예전에 저장한 것(넣은 날이 없으면 표 전체를 저장한 날)도 같은 규칙으로 본다
    const at = r.value?.saved_at;
    const all = (r.value?.entries || []).map((e) => (e && !e.saved_at && at ? { ...e, saved_at: at } : e));
    const cut = yearEndCutoff().getTime();
    const keep = all.filter((e) => !(e?.saved_at && Date.parse(e.saved_at) < cut));
    purged = all.length - keep.length;
    setAll(keep);
    if (purged) await save(false);
  }
  if (!chan && typeof BroadcastChannel === "function") {
    chan = new BroadcastChannel("ss-roster");
    chan.onmessage = async (m) => { if (m.data?.owner === owner) { await loadRoster(owner, { force: true }); announce(false); } };
  }
  return rosterCount();
}

async function save(tell = true) {
  if (!owner) throw new Error("먼저 loadRoster 를 불러 주세요");
  const r = await idb("readwrite", (s) => s.put({ v: 1, saved_at: new Date().toISOString(), entries: allEntries() }, owner));
  persisted = r.ok;
  if (tell) announce();
  return r.ok;
}

/** 실명 넣기·고치기: [{ id, grade, class_no, number, name }]. 이름이 빈 것은 그 학생의 실명을 지운다. 저장되면 true */
export async function setNames(list) {
  const keep = allEntries().filter((e) => !list.some((x) => x.id === e.id));
  const now = new Date().toISOString();
  setAll([...keep, ...list.filter((x) => x.name).map((x) => ({ ...x, saved_at: now }))]);
  return save();
}
/** 학생을 지울 때 그 학생의 실명도 지운다 */
export async function removeNames(ids) {
  const drop = new Set(ids);
  setAll(allEntries().filter((e) => !drop.has(e.id)));
  return save();
}
/** 이 컴퓨터에서 이 교사의 실명 표를 모두 지운다(함께 쓰는 컴퓨터용) */
export async function clearRoster() {
  setAll([]);
  if (owner) await idb("readwrite", (s) => s.delete(owner));
  announce();
}
/** 서버 명단과 맞춰 본다: 서버에 없는 학생 id 인데 같은 학년-반-번호 학생이 있으면 그 id 로 옮겨 적는다(백업을 불러온 뒤 등) */
export async function relinkRoster(students) {
  let changed = false;
  const live = new Set(students.map((s) => s.id));
  const next = allEntries().map((e) => {
    if (live.has(e.id)) return e;
    const s = students.find((x) => x.grade === e.grade && x.class_no === e.class_no && x.number === e.number);
    if (!s || byId.has(s.id)) return e;
    changed = true;
    return { ...e, id: s.id };
  });
  if (changed) { setAll(next); await save(); }
  return changed;
}

/* ───────── 교실 태블릿 실명 표(설계 11-1) ─────────
 * 교사 화면이 그 반 "번호·이름"을 QR 주소의 # 뒤에 담아 보여 주고, 반 태블릿이 찍으면 /roster-in.html 이 이 태블릿에 저장한다.
 * # 뒤는 브라우저가 서버로 보내지 않으므로 실명이 서버를 지나가지 않는다. 학생 화면(initStudent)은 이 표로 친구 이름을 실명으로 보여 준다.
 * 교사 실명 표와 따로(교사 id 가 아니라 이 태블릿 하나에) 학년·반·번호로 저장한다. 학년 말 자동 삭제도 같은 규칙.
 */
const TABLET_KEY = "__tablet__";
export const TABLET_QR_MINUTES = 10;   // 이 시간이 지난 QR 은 받지 않는다(사진으로 찍어 두었다 쓰는 것 막기)
let tablet = new Map();                // "학년-반-번호" → { grade, class_no, number, name, saved_at }

/** 이 태블릿에 저장된 실명 표를 읽어 둔다(지난 학년 것은 지움). 반별 수 [{ grade, class_no, count }] 를 돌려준다 */
export async function loadTabletRoster() {
  const r = await idb("readonly", (st) => st.get(TABLET_KEY));
  const all = (r.ok && Array.isArray(r.value?.entries)) ? r.value.entries : [];
  const cut = yearEndCutoff().getTime();
  const keep = all.filter((e) => e && typeof e.name === "string" && e.name && !(e.saved_at && Date.parse(e.saved_at) < cut));
  tablet = new Map(keep.map((e) => [numKey(e), e]));
  if (keep.length !== all.length) await idb("readwrite", (st) => st.put({ v: 1, entries: keep }, TABLET_KEY));
  return tabletClasses();
}
/** 학생 화면용: 이 태블릿 실명 표에 있으면 실명, 없으면 "". 학년·반이 없으면 me 의 학년·반(같은 반) */
export function tabletNameOf(s, me) {
  if (!s || !s.number) return "";
  const e = tablet.get(`${s.grade ?? me?.grade}-${s.class_no ?? me?.class_no}-${s.number}`);
  return e?.name || "";
}
export function tabletClasses() {
  const m = new Map();
  for (const e of tablet.values()) { const k = `${e.grade}-${e.class_no}`; m.set(k, { grade: e.grade, class_no: e.class_no, count: (m.get(k)?.count || 0) + 1 }); }
  return [...m.values()].sort((a, b) => a.grade - b.grade || a.class_no - b.class_no);
}
/** 받은 반 명단을 이 태블릿에 넣는다(같은 반은 새것으로 바꾸고, 다른 반은 그대로). 저장되면 true */
export async function saveTabletClass({ grade, class_no, rows }) {
  const now = new Date().toISOString();
  for (const [k, e] of tablet) if (e.grade === grade && e.class_no === class_no) tablet.delete(k);
  for (const [number, name] of rows) tablet.set(`${grade}-${class_no}-${number}`, { grade, class_no, number, name, saved_at: now });
  const r = await idb("readwrite", (st) => st.put({ v: 1, entries: [...tablet.values()] }, TABLET_KEY));
  return r.ok;
}
/** 이 태블릿의 실명 표를 모두 지운다 */
export async function clearTabletRoster() {
  tablet = new Map();
  await idb("readwrite", (st) => st.delete(TABLET_KEY));
}

/**
 * QR 에 담을 글: "R2*학년*반*마감(36진수 초)*1:이름*2:이름*…" — **영문 대문자·숫자·기호만**(QR 영숫자 모드).
 * 한글을 그대로(UTF-8) 넣으면 일부 태블릿 카메라가 다른 글자 방식으로 읽어 이름이 깨진다(2026-12-04 시험에서 확인).
 * 그래서 이름의 한글 한 글자는 36진수 3자(가=000 … 힣), 그 밖의 글자(영문·공백 등)는 "$"+16진수 4자로 바꾼다.
 * 30명이면 QR 약 85칸(교실 TV 에서 찍힘). 주소의 # 뒤에 붙인다(# 뒤는 서버로 가지 않음)
 */
const HANGUL0 = 0xac00, HANGUL1 = 0xd7a3;
export function packName(name) {
  let out = "";
  for (const ch of String(name).normalize("NFC").trim().replace(/\s+/g, " ").slice(0, 30)) {
    const c = ch.codePointAt(0);
    if (c >= HANGUL0 && c <= HANGUL1) out += (c - HANGUL0).toString(36).toUpperCase().padStart(3, "0");
    else if (c <= 0xffff) out += "$" + c.toString(16).toUpperCase().padStart(4, "0");   // 이모지 등(4자 넘는 글자)은 뺀다
  }
  return out;
}
export function unpackName(code) {
  let out = "", i = 0;
  while (i < code.length) {
    if (code[i] === "$") { const c = parseInt(code.slice(i + 1, i + 5), 16); if (!/^[0-9A-F]{4}$/.test(code.slice(i + 1, i + 5))) return ""; out += String.fromCharCode(c); i += 5; }
    else { const t = code.slice(i, i + 3), c = parseInt(t, 36); if (!/^[0-9A-Z]{3}$/.test(t) || c > HANGUL1 - HANGUL0) return ""; out += String.fromCharCode(HANGUL0 + c); i += 3; }
  }
  return out.trim().slice(0, 30);
}
export function encodeTabletPayload({ grade, class_no, rows }, now = Date.now()) {
  const until = (Math.floor(now / 1000) + TABLET_QR_MINUTES * 60).toString(36).toUpperCase();
  const items = rows.map(([n, name]) => [n, packName(name)]).filter(([, p]) => p).map(([n, p]) => `${n}:${p}`);
  return ["R2", grade, class_no, until, ...items].join("*");
}
/** QR 글 → { grade, class_no, rows }. 시간이 지났으면 "expired", 모양이 이상하면 "bad" 오류. 주소에서 꺼낸 그대로(%인코딩) 줘도 된다 */
export function decodeTabletPayload(text, now = Date.now()) {
  let t = String(text || "");
  try { t = decodeURIComponent(t); } catch { /* 이미 풀린 글 */ }
  const [tag, g, c, until, ...items] = t.trim().toUpperCase().split("*");
  const grade = Number(g), class_no = Number(c), x = parseInt(until, 36) * 1000;
  const okInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (tag !== "R2" || !okInt(grade, 1, 6) || !okInt(class_no, 1, 30) || !/^[0-9A-Z]{1,8}$/.test(until || "") || items.length > 40) throw new Error("bad");
  const rows = [];
  for (const it of items) {
    const m = /^(\d{1,2}):([0-9A-Z$]{1,150})$/.exec(it);
    const name = m ? unpackName(m[2]) : "";
    if (m && okInt(Number(m[1]), 1, 30) && name) rows.push([Number(m[1]), name]);
  }
  if (x < now) throw new Error("expired");
  return { grade, class_no, rows };
}

/* ───────── 백업(비밀번호로 암호화) ───────── */
// PBKDF2-SHA256(31만 번)으로 비밀번호에서 키를 만들고 AES-GCM 256 으로 암호화한다. 비밀번호를 잊으면 아무도 열 수 없다(서버에도 없음).

const ITER = 310_000;
const b64 = (u8) => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function keyFrom(password, salt, iter) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** 실명 목록을 비밀번호로 암호화한 백업 글(JSON). 비밀번호는 4글자 이상 */
export async function encryptRoster(entries, password, { iter = ITER } = {}) {
  if (typeof password !== "string" || password.length < 4) throw new Error("비밀번호는 4글자 이상으로 정해 주세요.");
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = enc.encode(JSON.stringify({ v: 1, entries }));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(password, salt, iter), plain));
  return JSON.stringify({ kind: "ssroster", v: 1, kdf: { name: "PBKDF2", hash: "SHA-256", iter, salt: b64(salt) }, iv: b64(iv), data: b64(data) });
}
/** 백업 글 → 실명 목록. 비밀번호가 틀리면 "비밀번호가 맞지 않아요", 쌤허브 백업이 아니면 "실명 표 백업 파일이 아니에요" */
export async function decryptRoster(text, password) {
  let f;
  try { f = JSON.parse(text); } catch { f = null; }
  if (!f || f.kind !== "ssroster" || f.v !== 1 || f.kdf?.name !== "PBKDF2") throw new Error("쌤허브 실명 표 백업 파일이 아니에요.");
  const iter = Number(f.kdf.iter);
  if (!Number.isInteger(iter) || iter < 1000 || iter > 5_000_000) throw new Error("쌤허브 실명 표 백업 파일이 아니에요.");
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(f.iv) }, await keyFrom(String(password ?? ""), unb64(f.kdf.salt), iter), unb64(f.data));
  } catch { throw new Error("비밀번호가 맞지 않아요. 백업 파일을 만들 때 정한 비밀번호를 넣어 주세요."); }
  const o = JSON.parse(dec.decode(plain));
  return Array.isArray(o?.entries) ? o.entries : [];
}

/** 이 교사의 실명 표를 암호화한 백업 파일(Blob, 파일 이름은 화면이 정함) */
export async function exportBackup(password) {
  return new Blob([await encryptRoster(allEntries(), password)], { type: "application/json" });
}
/** 백업 파일을 불러와 이 컴퓨터의 실명 표에 더한다(같은 학생은 백업 쪽 이름으로). 불러온 수를 돌려준다 */
export async function importBackup(file, password) {
  const entries = await decryptRoster(await file.text(), password);
  const incoming = new Map(entries.map((e) => [e.id, e]));
  // 넣은 날은 백업에 적힌 그대로(지난 학년 백업을 불러와도 학년 말 규칙으로 지워진다)
  const cut = yearEndCutoff().getTime();
  const fresh = [...incoming.values()].filter((e) => !(e?.saved_at && Date.parse(e.saved_at) < cut));
  setAll([...allEntries().filter((e) => !incoming.has(e.id)), ...fresh]);
  await save();
  return fresh.length;
}
