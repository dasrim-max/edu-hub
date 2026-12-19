// 선생님 그림 안내(/guide-students.html)에 넣는 "실제 화면 사진"을 찍는다(가짜 서버·가짜 학생, 실제 DB·서버 함수는 부르지 않음).
//   node scripts/build-site.mjs && node scripts/guide-shots.mjs      → apps/portal/img/guide/*.png
// 화면이 바뀌면 다시 찍어 안내 사진을 맞춘다. 사진에는 "여기를 눌러요" 표시(파란 테두리 + 번호)를 이 스크립트가 그려 넣는다
// (표시는 사진에만 있고 실제 화면에는 없다). 학생 실명은 예시 이름(김민준 등)이다.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { PRIVACY_VERSION } from "../packages/shared/config.js";

const OUT = "apps/portal/img/guide";
mkdirSync(OUT, { recursive: true });
const PORT = 8795, BASE = `http://localhost:${PORT}`;
const SB = "https://tcgjldvplpdymdcsdray.supabase.co";
const T = "11111111-1111-4111-8111-111111111111";
const NAMES = ["김민준", "이서연", "박지호", "최하은", "정우진", "강서윤"];
const NICKS = ["파란고래", "노란펭귄", "졸린판다", "용감한수달", null, null];
const students = NAMES.map((_, i) => ({ id: `a0000000-0000-4000-8000-00000000000${i + 1}`, grade: 3, class_no: 2, number: i + 1,
  nickname: NICKS[i], has_secret: !!NICKS[i], secret_fails: i === 3 ? 3 : 0, locked_at: i === 3 ? "2026-12-19T00:00:00Z" : null }));
const profile = { id: T, display_name: "김선생", role: "teacher", teacher_status: "verified", homeroom_grade: 3, homeroom_class: 2,
  homeroom_nickname: null, homeroom_nick_only: false, palette: null, home_layout: null, privacy_version: PRIVACY_VERSION,
  privacy_agreed_at: "2026-12-01T00:00:00Z", student_verify: "picture", fav_apps: [], school_code: null };
const link = { id: "c1", token: "ab".repeat(24), join_code: "K7QM4P", class_mode: "auto", expires_at: null, is_active: true, entry_mode: "student" };

function rest(route, req) {
  const url = new URL(req.url()), table = url.pathname.replace("/rest/v1/", "");
  const single = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
  const reply = (d) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(single && Array.isArray(d) ? (d[0] ?? null) : d) });
  if (table === "rpc/student_verify_default") return reply("picture");
  if (table.startsWith("rpc/")) return reply(null);
  if (table === "profiles") return reply([profile]);
  if (table === "students") return reply(students);
  if (table === "share_links") return reply([link]);
  if (table === "apps") return reply([]);
  return reply([]);
}
const join = (route, req) => {
  const b = JSON.parse(req.postData() || "{}");
  const r = (d) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(d) });
  if (b.action === "info") return r({ ok: true, entry_mode: "student", class_mode: "auto", fixed: { grade: 3, class_no: 2 }, app_name: "섬피스 바다모험", level: "picture", current: null });
  if (b.action === "numbers") return r({ ok: true, numbers: students.map((s) => ({ number: s.number, ready: !!s.nickname })) });
  if (b.action === "start" && b.number === 5) return r({ ok: true, need: "setup", nickname: true, picture: true, nicknames: ["씩씩한토끼", "파란별", "행복한오리", "똑똑한여우", "귀여운문어", "날쌘사슴"] });
  if (b.action === "start") return r({ ok: true, need: "picture" });
  return r({ ok: true });
};

async function page(browser, { phone = false, teacher = true } = {}) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 760 } : { width: 1280, height: 860 }, deviceScaleFactor: 2, locale: "ko-KR" });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|cloudflareinsights/, (r) => r.abort());
  await ctx.route(`${SB}/rest/v1/**`, rest);
  await ctx.route(`${SB}/auth/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.route(`${SB}/realtime/**`, (r) => r.abort());
  await ctx.route(`${SB}/functions/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
  await ctx.route(`${SB}/functions/v1/student-join`, join);
  if (teacher) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const s = { access_token: "x.y.z", token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r",
      user: { id: T, aud: "authenticated", role: "authenticated", email: "t@test.invalid", app_metadata: { provider: "kakao" }, user_metadata: {} } };
    await ctx.addInitScript((v) => { localStorage.setItem("sb-tcgjldvplpdymdcsdray-auth-token", v); }, JSON.stringify(s));
  }
  const p = await ctx.newPage();
  return { ctx, p };
}

/** 사진에만: 고른 요소에 파란 테두리와 번호 동그라미를 그린다 */
async function mark(p, marks) {
  await p.evaluate((list) => {
    document.querySelectorAll(".gs-mark").forEach((e) => e.remove());
    list.forEach(([sel, n], i) => {
      const el = document.querySelector(sel); if (!el) return;
      const r = el.getBoundingClientRect();
      const box = document.createElement("div"); box.className = "gs-mark";
      Object.assign(box.style, { position: "absolute", left: `${r.left + scrollX - 6}px`, top: `${r.top + scrollY - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px`,
        border: "4px solid #0071e3", borderRadius: "14px", boxShadow: "0 0 0 6px rgba(0,113,227,.18)", zIndex: 99999, pointerEvents: "none" });
      const dot = document.createElement("div"); dot.className = "gs-mark"; dot.textContent = n ?? String(i + 1);
      Object.assign(dot.style, { position: "absolute", left: `${r.right + scrollX - 12}px`, top: `${r.top + scrollY - 24}px`, width: "32px", height: "32px", borderRadius: "50%",
        background: "#0071e3", color: "#fff", font: "700 18px/32px sans-serif", textAlign: "center", zIndex: 100000, pointerEvents: "none" });
      document.body.append(box, dot);
    });
  }, marks);
}
const shot = (target, name) => target.screenshot({ path: `${OUT}/${name}.png` });

const server = spawn(process.execPath, ["scripts/serve.mjs", "--port", String(PORT)], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({ args: ["--lang=ko-KR"], env: { ...process.env, LANG: "ko_KR.UTF-8", LANGUAGE: "ko" } });   // 파일 고르기 단추 등 브라우저 글자도 한국어로
try {
  // 1. 내 정보: 담임 학년·반
  {
    const { ctx, p } = await page(browser);
    await p.goto(`${BASE}/me.html`);
    await p.waitForSelector("#p-grade", { timeout: 10000 });
    await p.waitForTimeout(500);
    // 선생님이 고른 모습으로(사진용)
    await p.fill("#p-name", "김선생");
    await p.selectOption("#p-grade", "3");
    await p.selectOption("#p-class", "2").catch(() => {});
    const panel = p.locator("section.ss-panel", { has: p.locator("#p-grade") }).first();
    await panel.scrollIntoViewIfNeeded();
    await mark(p, [["#p-grade", "1"], ["#p-class", "2"]]);
    await shot(panel, "1-homeroom");
    await ctx.close();
  }
  // 2~5. 학생 명단
  {
    const { ctx, p } = await page(browser);
    await p.goto(`${BASE}/students.html`);
    await p.waitForFunction(() => document.querySelectorAll("[data-rows] tr").length >= 6, null, { timeout: 10000 });
    // 실명 표를 이 브라우저에 넣어 둔다(붙여 넣기 화면으로)
    await p.fill("#p-text", "번호\t이름\n" + NAMES.map((n, i) => `${i + 1}\t${n}`).join("\n"));
    await p.waitForTimeout(300);
    // 사진용: 이 브라우저(헤드리스)는 파일 단추를 영어로 그리므로, 한국어 크롬과 같은 글로 바꿔 보여 준다
    await p.evaluate(() => document.querySelectorAll('section[aria-labelledby="h-paste"] input[type="file"]').forEach((f) => {
      const t = document.createElement("span"); t.className = f.className; t.textContent = "파일 선택  선택된 파일 없음";
      f.replaceWith(t); }));
    const paste = p.locator('section[aria-labelledby="h-paste"]');
    await paste.scrollIntoViewIfNeeded();
    await mark(p, [["#p-text", "1"], ["[data-paste-go]", "2"]]);
    await shot(paste, "2-paste");
    await p.click("[data-paste-go]");
    await p.waitForTimeout(800);
    const verify = p.locator('section[aria-labelledby="h-verify"]');
    await verify.scrollIntoViewIfNeeded();
    await mark(p, [['#verify-form input[value="picture"]', "✓"]]);
    await shot(verify, "3-verify");
    const roster = p.locator('section[aria-labelledby="h-roster"]');
    await roster.scrollIntoViewIfNeeded();
    await mark(p, [["[data-export]", "1"]]);
    await shot(roster, "4-backup");
    await mark(p, [["[data-tablet-qr]", "1"]]);
    await shot(roster, "5-tablet");
    const list = p.locator('section[aria-labelledby="h-list"]');
    await list.scrollIntoViewIfNeeded();
    await mark(p, []);
    await shot(list, "8-list");
    // 6. 학생 초대 창(QR)
    await p.evaluate(async () => {
      const { getClient } = await import("/shared/index.js");
      const { openInvite } = await import("/shared/invite.js");
      const hub = { sb: await getClient(), user: { id: "11111111-1111-4111-8111-111111111111" }, profile: { homeroom_grade: 3, homeroom_class: 2 } };
      openInvite(hub, { appSlug: "islands", contentId: "00000000-0000-4000-8000-00000000a99a", title: "섬피스 바다모험" });
    });
    await p.waitForSelector(".ss-invite__qr", { timeout: 10000 });
    await p.waitForTimeout(400);
    await p.evaluate(() => { const i = document.querySelector(".ss-invite input[readonly]"); if (i) i.value = "https://ssamhub.com/join.html#t=…"; });
    await mark(p, [[".ss-invite__qr", "1"], [".ss-code-big", "2"]]);
    await shot(p.locator(".ss-modal"), "6-invite");
    await ctx.close();
  }
  // 7. 학생 입장(휴대폰): 번호 → 별명 → 비밀 그림
  {
    const { ctx, p } = await page(browser, { phone: true, teacher: false });
    await p.goto(`${BASE}/join.html#t=${"ab".repeat(24)}`);
    await p.waitForSelector('[data-view="number"]:not([hidden]) [data-number="5"]', { timeout: 10000 });
    await mark(p, [['[data-number="5"]', "👆"]]);
    await shot(p, "7a-number");
    await mark(p, []);
    await p.click('[data-number="5"]');
    await p.waitForSelector('[data-view="nick"]:not([hidden])');
    await p.click('[data-nick="파란별"]');
    await mark(p, [['[data-nick="파란별"]', "1"], ["[data-nick-next]", "2"]]);
    await shot(p, "7b-nick");
    await mark(p, []);
    await p.click("[data-nick-next]");
    await p.waitForSelector('[data-view="pic"]:not([hidden])');
    await mark(p, [['[data-pic="2"]', "1"], ['[data-pic="7"]', "2"]]);
    await shot(p, "7c-picture");
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(`사진을 ${OUT} 에 찍었어요`);
