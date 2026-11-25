// 이 기기에만 저장: 입력한 글(localStorage)과 찍은 장면·고른 사진(IndexedDB).
// 실수로 새로 고침해도 이어서 할 수 있게 하는 편의 기능이라, 저장이 막힌 기기에서도 앱은 그대로 동작한다.
const KEY = "weathercast:draft";
const DB = "weathercast", STORE = "files";

export function loadDraft() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } }
export function saveDraft(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 저장 불가 */ } }
export function clearDraft() { try { localStorage.removeItem(KEY); } catch { /* 무시 */ } }

let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((ok, fail) => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      } catch (e) { fail(e); }
    }).catch(() => null);
  }
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  if (!d) return null;
  return new Promise((ok) => {
    try {
      const t = d.transaction(STORE, mode), s = t.objectStore(STORE);
      const req = fn(s);
      t.oncomplete = () => ok(req?.result ?? true);
      t.onerror = t.onabort = () => ok(null);
    } catch { ok(null); }
  });
}
export const putFile = (key, value) => tx("readwrite", (s) => s.put(value, key));
export const getFile = (key) => tx("readonly", (s) => s.get(key));
export const delFile = (key) => tx("readwrite", (s) => s.delete(key));
export const clearFiles = () => tx("readwrite", (s) => s.clear());
