// 콩이 메모 서비스 워커. 범위: /kongi-memo/
// 화면 파일(HTML·CSS·JS·글꼴·아이콘)만 저장해 아이콘으로 빨리 열고, 인터넷이 없어도 화면이 뜨게 한다.
// 인터넷이 되면 늘 새로 받아 저장한다(최신 유지). 서버 함수(Supabase) 요청·할 일·열쇠는 여기서 다루지 않는다.
const CACHE = "km-v11";
const SHELL = [
  "/kongi-memo/", "/kongi-memo/index.html", "/kongi-memo/manifest.webmanifest", "/kongi-memo/css/kongi-memo.css",
  ...["app.js", "api.js", "kcrypto.js", "quick.mjs", "deadline.mjs"].map((f) => `/kongi-memo/js/${f}`),
  "/kongi-memo/js/vendor/jsqr.min.js",
  "/kongi-memo/img/icon-192.png", "/kongi-memo/img/icon-180.png",
  ...["cat", "ham", "ghost", "kitty", "witch"].map((b) => `/kongi-memo/img/bots/${b}.svg`),
  "/shared/ui/js/theme.js", "/shared/ui/js/ui.js",
  // 폰 화면이 쓰는 공통 모듈(로그인 쪽 index.js 는 처음 연결할 때만 불러오므로 넣지 않는다)
  ...["config", "local", "dialog", "ui", "design", "app-styles"].map((f) => `/shared/${f}.js`),
  ...["tokens", "components", "app-window", "fonts", "skin-apple"].map((f) => `/shared/ui/css/${f}.css`),
  ...["Regular", "Bold", "Black"].map((w) => `/shared/ui/fonts/CookieRun-${w}.woff2`),
];
const OWN_SHARED = new Set(SHELL.filter((u) => /^\/shared\/[a-z-]+\.js$/.test(u)));
const isShell = (url) => {
  const u = new URL(url);
  return u.origin === self.location.origin && (u.pathname.startsWith("/kongi-memo/") || u.pathname.startsWith("/shared/ui/") || OWN_SHARED.has(u.pathname));
};

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("km-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

/** 인터넷 먼저(3초 넘게 걸리면 저장본), 받으면 저장본도 새로 */
async function networkFirst(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
  const timeout = new Promise((ok) => setTimeout(ok, 3000));
  try {
    const res = await Promise.race([net, timeout]);
    if (res) return res;
  } catch { /* 인터넷 안 됨 */ }
  const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === "navigate" ? await c.match("/kongi-memo/") : null);
  if (hit) return hit;
  return net;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || !isShell(req.url)) return;
  e.respondWith(networkFirst(req));
});
