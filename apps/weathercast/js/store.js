// 이 기기에만 저장: 쓰던 내용(작은 값)과 찍은 장면·고른 사진(큰 조각). 저장은 공통 모듈 /shared/local.js 가 맡는다.
// 실수로 새로 고침해도 이어서 할 수 있게 하는 편의 기능이라, 저장이 막힌 기기에서도 앱은 그대로 동작한다.
import { local } from "/shared/local.js";
import { APP_SLUG } from "./data.js";

export const store = local(APP_SLUG);
const work = store.draft("work");   // 방송 준비·날씨 자료·자막 등 입력한 내용

export const loadDraft = () => work.load();
export const saveDraft = (v) => work.save(v);
export const clearDraft = () => work.clear();

export const putFile = (key, value) => store.blobs.put(key, value);
export const getFile = (key) => store.blobs.get(key);
export const delFile = (key) => store.blobs.del(key);
export const clearFiles = () => store.blobs.clear();

/* ───────── 예전 저장 자리에서 옮기기(2026-11-26, v2.1) ─────────
 * v2.0 까지는 앱이 직접 저장했다: localStorage "weathercast:draft"·"weathercast:running"·"weathercast:avoid"·"weathercast:offline-ready",
 * IndexedDB "weathercast"(files). 앱을 열 때 한 번 새 자리(local)로 옮기고 옛 것을 지운다.
 * 새 자리에 이미 값이 있으면 새 값을 둔다. 큰 조각은 모두 옮겨졌을 때만 옛 저장소를 지운다(하나라도 실패하면 다음에 다시). */
const OLD_KEYS = { "weathercast:draft": "draft", "weathercast:running": "running", "weathercast:avoid": "avoid", "weathercast:offline-ready": "offline-ready" };
const OLD_DB = "weathercast", OLD_STORE = "files";

function moveSmall() {
  for (const [old, key] of Object.entries(OLD_KEYS)) {
    let raw = null;
    try { raw = localStorage.getItem(old); } catch { return; }   // 저장이 막힌 기기: 옮길 것도 없다
    if (raw == null) continue;
    let value = null;
    try { value = JSON.parse(raw); } catch { value = raw; }
    if (key === "draft") { if (value && loadDraft() == null) saveDraft(value); }
    else if (store.get(key) == null) store.set(key, value);
    try { localStorage.removeItem(old); } catch { /* 무시 */ }
  }
}

/** 옛 IndexedDB 가 있으면 열고, 없으면 만들지 않는다(null) */
function openOld() {
  return new Promise((ok) => {
    try {
      let created = false;
      const r = indexedDB.open(OLD_DB);
      r.onupgradeneeded = () => { created = true; };   // 없던 것: 새로 만들어진 빈 것은 지운다
      r.onsuccess = () => {
        const d = r.result;
        if (created || !d.objectStoreNames.contains(OLD_STORE)) { d.close(); if (created) try { indexedDB.deleteDatabase(OLD_DB); } catch { /* 무시 */ } ok(null); return; }
        ok(d);
      };
      r.onerror = r.onblocked = () => ok(null);
    } catch { ok(null); }
  });
}

/** 옛 저장소의 [키, 값] 모두 */
function readAll(d) {
  return new Promise((ok) => {
    try {
      const out = [], t = d.transaction(OLD_STORE, "readonly"), req = t.objectStore(OLD_STORE).openCursor();
      req.onsuccess = () => { const c = req.result; if (c) { out.push([c.key, c.value]); c.continue(); } };
      t.oncomplete = () => ok(out);
      t.onerror = t.onabort = () => ok(null);
    } catch { ok(null); }
  });
}

async function moveBig() {
  if (typeof indexedDB === "undefined") return;
  const d = await openOld();
  if (!d) return;
  const rows = await readAll(d);
  d.close();
  if (!rows) return;
  let allOk = true;
  for (const [key, value] of rows) {
    if (await store.blobs.get(key) != null) continue;   // 새 자리에 이미 있으면 그대로
    if (!(await store.blobs.put(key, value))) allOk = false;
  }
  if (allOk) try { indexedDB.deleteDatabase(OLD_DB); } catch { /* 무시 */ }
}

/** 앱을 열 때 한 번. 실패해도 앱은 계속 열린다 */
export async function migrateOldStorage() {
  try { moveSmall(); } catch { /* 무시 */ }
  try { await moveBig(); } catch { /* 무시 */ }
}
