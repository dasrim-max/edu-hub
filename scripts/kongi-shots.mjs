// 콩이 메모 PC 안내 화면의 미리 보기 사진 두 장을 지금 화면으로 다시 찍는다.
//   apps/kongi-memo/img/preview-pc.png   ← PC 할 일 콩이 목록 칸(tools/kongi 원본 화면)
//   apps/kongi-memo/img/preview-memo.png ← 휴대폰 콩이 메모 화면(apps/kongi-memo)
// 정해 둔 견본 할 일만 쓰고(실제 교사 자료 없음), 서버는 부르지 않는다(콩이 메모의 서버 호출은 빈 응답으로 바꿔치기).
// 실행: node scripts/kongi-shots.mjs   (Playwright 와 Chromium 이 있어야 함)
// 자동 실행: GitHub → Actions → "콩이 미리 보기 사진" → [Run workflow] (.github/workflows/kongi-shots.yml)
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, normalize, resolve, sep } from "node:path";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = await import("playwright")); }

const ROOT = resolve(".");
const OUT = join(ROOT, "apps/kongi-memo/img");
// 사이트 주소 → 저장소 폴더(scripts/build-site.mjs 와 같은 연결, 필요한 것만)
const MOUNTS = [
  ["/kongi-memo/js/quick.mjs", "tools/kongi/quick.mjs"],
  ["/kongi-memo/js/deadline.mjs", "tools/kongi/deadline.mjs"],
  ["/kongi-memo/", "apps/kongi-memo/"],
  ["/kongi-pc/", "tools/kongi/"],
  ["/shared/", "packages/shared/"],
];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf" };

function fileOf(pathname) {
  for (const [url, dir] of MOUNTS) {
    if (pathname === url || (url.endsWith("/") && pathname.startsWith(url))) {
      const base = resolve(ROOT, dir.endsWith("/") ? dir : dir);
      let f = url.endsWith("/") ? normalize(join(base, pathname.slice(url.length))) : base;
      if (url.endsWith("/") && f !== base && !f.startsWith(base + sep)) return null;
      if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
      return existsSync(f) ? f : null;
    }
  }
  return null;
}

const server = createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400).end(); return; }
  const f = fileOf(p);
  if (!f) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
  createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${server.address().port}`;

// 견본 할 일: 날짜는 찍는 날 기준(지난 일정·오늘·곧·미정이 모두 보이게)
const ymd = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const SAMPLE = [
  { id: "s1", title: "수행평가 제출", due: ymd(-1), time: null, cat: "class" },
  { id: "s2", title: "학년협의회", due: ymd(0), time: "15:00", cat: "school" },
  { id: "s3", title: "현장체험학습 동의서 걷기", due: ymd(0), time: null, cat: "class" },
  { id: "s4", title: "겨울학기 평가 파일 올리기", due: ymd(2), time: null, cat: "school" },
  { id: "s5", title: "교실 화분 물 주기", due: null, time: null, cat: "class" },
].map((t, i) => ({ ...t, done: false, info: false, alerted: [], created: Date.now() - (10 - i) * 60_000 }));

const problems = [];
const watch = (page, name) => {
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(`${name}: ${m.text()}`); });
};

const browser = await chromium.launch();
try {
  // 1) PC 할 일 콩이: 목록 칸(폭 266px)
  {
    const ctx = await browser.newContext({ viewport: { width: 282, height: 1100 }, deviceScaleFactor: 2, locale: "ko-KR", timezoneId: "Asia/Seoul", colorScheme: "light" });
    await ctx.addInitScript((todos) => {
      // 아티팩트 실행기의 claude.use 자리: 아무것도 주지 않는다(저장은 이 기기, 바탕화면 기능 없음)
      window.claude = { use: async (name) => { const e = new Error("unavailable: " + name); e.code = "unavailable"; throw e; } };
      if (sessionStorage.getItem("kongi-shot")) return;
      sessionStorage.setItem("kongi-shot", "1");
      localStorage.clear();
      localStorage.setItem("kongi-todos-v1", JSON.stringify(todos));
      localStorage.setItem("kongi-settings-v1", JSON.stringify({ autoHide: false, periods: [] }));
      localStorage.setItem("kongi-cat", "");
    }, SAMPLE);
    const page = await ctx.newPage();
    watch(page, "PC 콩이");
    await page.goto(`${BASE}/kongi-pc/index.html`, { waitUntil: "networkidle" });
    await page.click("#pet");
    await page.waitForSelector("#panel:not([hidden]) #list li");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);   // 열리는 움직임이 끝나게
    // 맨 아래 저장 안내: Windows 프로그램에서 쌤허브에 연결했을 때의 문구로(이 화면은 브라우저라 "이 컴퓨터에만"이 나옴)
    await page.evaluate(() => { const n = document.querySelector("#saveNote"); if (n) n.textContent = "쌤허브 동기화 켜짐"; });
    await page.locator("#panel").screenshot({ path: join(OUT, "preview-pc.png"), animations: "disabled" });
    await ctx.close();
  }

  // 2) 휴대폰 콩이 메모(280×560): 견본 할 일을 이 기기 열쇠로 잠가 넣고 서버 호출은 빈 응답으로
  {
    const ctx = await browser.newContext({ viewport: { width: 280, height: 560 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      locale: "ko-KR", timezoneId: "Asia/Seoul", colorScheme: "light",
      userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" });
    await ctx.route(/\/functions\/v1\//, (route) => {
      let body = {}; try { body = JSON.parse(route.request().postData() || "{}"); } catch {}
      const r = body.action === "pull" ? { items: [], more: false, cursor: null } : body.action === "inbox_status" ? { waiting: [] } : {};
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(r) });
    });
    const page = await ctx.newPage();
    watch(page, "콩이 메모");
    // 먼저 같은 주소의 빈 화면에서 저장해 두고, 콩이 메모를 연다
    await page.goto(`${BASE}/kongi-memo/img/icon-192.png`);
    await page.evaluate(async (todos) => {
      localStorage.clear();
      const { local } = await import("/shared/local.js");
      const { seal, aadItem } = await import("/kongi-memo/js/kcrypto.js");
      const key = "A".repeat(42) + "A";   // 견본 열쇠(43글자)
      const s = local("kongi-memo");
      s.set("key", key);
      s.set("token", "kd1_sample");
      s.set("device", "00000000-0000-4000-8000-000000000000");
      s.set("tab", "all");
      s.set("bot", "0");
      const items = [];
      for (const t of todos) items.push({ id: t.id, cipher: await seal(key, t, aadItem(t.id)), edited_at: t.created, deleted: false });
      s.set("items", items);
    }, SAMPLE);
    await page.goto(`${BASE}/kongi-memo/?view=phone`, { waitUntil: "networkidle" });
    // 휴대폰 틀 안에 할 일이 더 보이게 위쪽 단추 줄(⋯)은 빼고 찍는다
    await page.addStyleTag({ content: ".km-bar{display:none!important}" });
    await page.waitForSelector("[data-view=phone]:not([hidden]) .km-item");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, "preview-memo.png"), animations: "disabled" });
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (problems.length) { console.error("화면 오류:\n" + problems.join("\n")); process.exit(1); }
console.log("찍음: apps/kongi-memo/img/preview-pc.png, apps/kongi-memo/img/preview-memo.png");
