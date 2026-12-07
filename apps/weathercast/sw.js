// 기상캐스터 스튜디오 오프라인 저장(서비스 워커). 범위: /weathercast/
// - 앱 화면(HTML·CSS·JS·글꼴): 인터넷이 되면 늘 새로 받아 저장하고(최신 유지), 안 되면 저장해 둔 것을 쓴다
// - 배경 지우기 엔진·모델(버전이 고정된 주소): 한 번 받으면 저장해 둔 것을 쓴다
// 영상·사진·입력한 글은 여기서 다루지 않는다(이 기기 저장: /shared/local.js, store.js).
const CACHE = "wc-v1.0";   // 저장 칸 이름. 바꾸면 태블릿마다 배경 지우기 파일(10MB)을 다시 받으므로 저장 방식이 바뀔 때만 바꾼다
const SHELL = [
  "/weathercast/", "/weathercast/index.html", "/weathercast/manifest.webmanifest",
  "/weathercast/css/weathercast.css",
  ...["app", "art", "boot", "broadcast", "camera", "data", "guard", "offline", "record", "stage", "store"].map((f) => `/weathercast/js/${f}.js`),
  "/weathercast/img/icon-192.png", "/weathercast/img/icon-512.png",
  "/shared/ui/js/theme.js", "/shared/ui/js/ui.js",
  // 공통 앱 입구·이 기기 저장(단독 실행에 필요한 것만. 로그인·Supabase 쪽 index.js 는 교사·학생일 때만 불러오므로 넣지 않는다)
  ...["app", "config", "embed", "util", "local", "dialog", "ui", "design", "app-styles"].map((f) => `/shared/${f}.js`),
  ...["tokens", "components", "app-window", "fonts", "skin-apple"].map((f) => `/shared/ui/css/${f}.css`),
  ...["Regular", "Bold", "Black"].map((w) => `/shared/ui/fonts/CookieRun-${w}.woff2`),
];
// 주소에 버전이 고정되어 바뀌지 않는 것: 한 번 받으면 저장본을 쓴다
const PINNED = ["https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/", "https://storage.googleapis.com/mediapipe-models/"];
const isPinned = (url) => PINNED.some((p) => url.startsWith(p));
const OWN_SHARED = new Set(SHELL.filter((u) => /^\/shared\/[a-z-]+\.js$/.test(u)));
const isShell = (url) => {
  const u = new URL(url);
  return u.origin === self.location.origin && (u.pathname.startsWith("/weathercast/") || u.pathname.startsWith("/shared/ui/") || OWN_SHARED.has(u.pathname));
};

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 하나가 실패해도 나머지는 저장한다
    await Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("wc-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

/** 인터넷 먼저(4초 넘게 걸리면 저장본), 받으면 저장본도 새로 */
async function networkFirst(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
  const timeout = new Promise((ok) => setTimeout(ok, 4000));
  try {
    const res = await Promise.race([net, timeout]);
    if (res) return res;
  } catch { /* 인터넷 안 됨 */ }
  const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === "navigate" ? await c.match("/weathercast/") : null);
  if (hit) return hit;
  return net;   // 저장본도 없으면 끝까지 기다린다
}

/** 저장본 먼저, 없으면 받아서 저장 */
async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (isPinned(req.url)) e.respondWith(cacheFirst(req));
  else if (isShell(req.url)) e.respondWith(networkFirst(req));
});

// 화면이 "배경 지우기 파일을 미리 받아 둬" 라고 보내면 받아 둔다(촬영 탭에 가기 전에 인터넷이 끊겨도 되게)
self.addEventListener("message", (e) => {
  if (e.data?.type !== "warm") return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    let ok = true;
    for (const u of e.data.urls || []) {
      if (!isPinned(u) || await c.match(u)) continue;
      try { const res = await fetch(u); if (res.ok) await c.put(u, res); else ok = false; } catch { ok = false; }
    }
    // 화면 파일도 모두 저장되었는지
    for (const u of SHELL) if (!(await c.match(u, { ignoreSearch: true }))) ok = false;
    e.source?.postMessage({ type: "warmed", ok });
  })());
});
