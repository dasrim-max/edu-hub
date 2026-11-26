// 이 기기에만 잠깐 저장하는 공통 도구: 작은 값(localStorage)·쓰던 글(draft)·사진/영상 조각(IndexedDB).
// 저장이 막힌 기기(사생활 보호 창, 저장 공간 가득 참, 학교 PC 정책)에서도 오류 없이 이 화면이 열려 있는 동안은 메모리에 두고 계속 동작한다.
// 서버에 올리는 값이 아니다(올릴 것은 서버 함수·공통 파일 모듈). 앱마다 키 이름이 겹치지 않게 앱 slug 로 나뉜다.
//
//   import { local } from "/shared/local.js";
//   const store = local("moaboard");
//   store.set("view", "grid");  store.get("view", "list");  store.remove("view");
//   const d = store.draft("card-" + boardId);  d.save({ text });  const saved = d.load();  d.clear();
//   await store.blobs.put("clip1", blob);  const b = await store.blobs.get("clip1");  await store.blobs.del("clip1");  await store.blobs.clear();

const PREFIX = "hub:local:";

/** 저장소(localStorage 처럼 getItem/setItem/removeItem 이 있는 것)를 감싸 JSON 값을 안전하게 읽고 쓴다. 시험을 위해 저장소를 넘길 수 있다 */
export function makeStore(getStorage, appSlug) {
  const mem = new Map();   // 저장이 막혀도 이 화면이 열려 있는 동안은 값이 유지되게
  const k = (key) => `${PREFIX}${appSlug}:${key}`;
  const storage = () => { try { return getStorage(); } catch { return null; } };
  const api = {
    /** 값 읽기. 없거나 깨졌으면 fallback */
    get(key, fallback = null) {
      try {
        const raw = storage()?.getItem(k(key));
        if (raw != null) return JSON.parse(raw);
      } catch { /* 깨진 값·접근 불가: 메모리 값으로 */ }
      return mem.has(key) ? mem.get(key) : fallback;
    },
    /** 값 쓰기(JSON 으로 바꿀 수 있는 값). 기기에 저장되면 true, 막혀서 메모리에만 두었으면 false */
    set(key, value) {
      mem.set(key, value);
      try { storage().setItem(k(key), JSON.stringify(value)); return true; } catch { return false; }
    },
    remove(key) {
      mem.delete(key);
      try { storage()?.removeItem(k(key)); } catch { /* 무시 */ }
    },
    /** 쓰던 글 이어서: draft("이름").save(값) / load() / clear(). 저장한 시각을 함께 둔다 */
    draft(name) {
      const key = `draft:${name}`;
      return {
        save: (value) => api.set(key, { at: Date.now(), value }),
        load: () => api.get(key, null)?.value ?? null,
        savedAt: () => api.get(key, null)?.at ?? null,
        clear: () => api.remove(key),
      };
    },
  };
  return api;
}

/** 사진·영상 같은 큰 조각을 IndexedDB 에 둔다. 모두 오류 없이: 안 되면 put 은 false, get 은 null */
function makeBlobs(appSlug) {
  const NAME = `hub-local-${appSlug}`, STORE = "files";
  let dbp = null;
  const db = () => (dbp ??= new Promise((ok, fail) => {
    try {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fail(r.error);
      r.onblocked = () => fail(new Error("blocked"));
    } catch (e) { fail(e); }
  }).catch(() => null));
  const run = async (mode, fn, value = false) => {
    const d = await db();
    if (!d) return null;
    return new Promise((ok) => {
      try {
        const t = d.transaction(STORE, mode), req = fn(t.objectStore(STORE));
        t.oncomplete = () => ok(value ? (req?.result ?? null) : true);
        t.onerror = t.onabort = () => ok(null);
      } catch { ok(null); }
    });
  };
  return {
    put: async (key, blob) => (await run("readwrite", (s) => s.put(blob, key))) != null,
    get: (key) => run("readonly", (s) => s.get(key), true),
    del: async (key) => (await run("readwrite", (s) => s.delete(key))) != null,
    clear: async () => (await run("readwrite", (s) => s.clear())) != null,
  };
}

const cache = new Map();
/** 앱 하나의 저장 도구 묶음. 같은 slug 면 같은 것을 돌려준다 */
export function local(appSlug) {
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(String(appSlug))) throw new Error("local(appSlug): 앱 slug 가 필요해요");
  if (!cache.has(appSlug)) {
    const store = makeStore(() => localStorage, appSlug);
    store.blobs = makeBlobs(appSlug);
    cache.set(appSlug, store);
  }
  return cache.get(appSlug);
}
