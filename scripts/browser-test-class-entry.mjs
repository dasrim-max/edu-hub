// "학급으로 입장" 브라우저 시험(가짜 서버). 실제 DB·서버 함수는 부르지 않는다: Supabase REST·서버 함수 요청을 이 파일이 대신 답한다.
//   node scripts/build-site.mjs && node scripts/browser-test-class-entry.mjs [--shots 폴더]
// 학생 입장 화면(학급 QR: 자동·수동·이어 들어오기·오류, 학생별 QR 은 그대로), initStudent 의 me.kind, 학생 초대 창의 입장 방식·QR 새로 만들기를
// 휴대폰(390)·태블릿(820)·PC 크기에서 본다.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");   // 이 환경에 깔린 Playwright
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join as pathJoin } from "node:path";
import { PRIVACY_VERSION } from "../packages/shared/config.js";

const shotsArg = process.argv.indexOf("--shots");
const SHOTS = shotsArg > 0 ? process.argv[shotsArg + 1] : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const PORT = 8792, BASE = `http://localhost:${PORT}`;
const SB = "https://tcgjldvplpdymdcsdray.supabase.co";
const TEACHER = "11111111-1111-4111-8111-111111111111";
const LINK_TOKEN = "ab".repeat(24);
const ENTRY = "00000000-0000-4000-8000-00000000a99a";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

/* ───────── 가짜 서버 ───────── */
let st;   // 시험마다 바꾸는 상태
const reset = (o = {}) => { st = {
  entry: "class", mode: "auto", current: null, enterError: null, calls: [], rpcs: [], patches: [],
  link: { id: "c1", token: LINK_TOKEN, join_code: "ABCDEF", class_mode: "auto", expires_at: null, is_active: true, entry_mode: "student" },
  classEntry: true, noEntryCol: false, check: null, ...o }; };
reset();

function rest(route, req) {
  const url = new URL(req.url()), method = req.method();
  const table = url.pathname.replace("/rest/v1/", "");
  const body = req.postData() || "";
  const single = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
  const reply = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(single && Array.isArray(data) ? (data[0] ?? null) : data) });
  if (table.startsWith("rpc/")) {
    const fn = table.slice(4); st.rpcs.push(fn);
    if (fn === "renew_share_link") { st.link = { ...st.link, token: "cd".repeat(24), join_code: "GHJKLM" }; return reply(null); }
    if (fn === "issue_join_code") { st.link = { ...st.link, join_code: "NPQRST" }; return reply("NPQRST"); }
    return reply(null);
  }
  if (table === "profiles") return reply([{ id: TEACHER, display_name: "교사A", role: "teacher", teacher_status: "verified", homeroom_grade: 3, homeroom_class: 2, privacy_version: PRIVACY_VERSION, student_verify: null }]);
  if (table === "share_links") {
    const sel = url.searchParams.get("select") || "";
    if (st.noEntryCol && sel.includes("entry_mode")) return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "42703", message: "column share_links.entry_mode does not exist" }) });
    if (method === "PATCH") { const p = JSON.parse(body); st.patches.push(p); st.link = { ...st.link, ...p }; }
    const { entry_mode, ...base } = st.link;
    return reply([st.noEntryCol ? base : st.link]);
  }
  if (table === "apps") return reply([{ slug: "landgame", class_entry: st.classEntry }]);
  if (table === "lesson_flow_steps") return reply([{ app_slug: "landgame" }]);
  return reply([]);
}

function joinFn(route, req) {
  const b = JSON.parse(req.postData() || "{}");
  st.calls.push(b);
  const r = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
  if (b.action === "info") {
    if (st.entry === "student") return r({ ok: true, entry_mode: "student", class_mode: "auto", fixed: { grade: 3, class_no: 2 }, app_name: "샘플", level: "none", current: null });
    return r({ ok: true, entry_mode: "class", class_mode: st.mode, fixed: st.mode === "auto" ? { grade: 3, class_no: 2 } : null, app_name: "문제 땅따먹기", current: st.current });
  }
  if (b.action === "class_enter") {
    if (st.enterError) return r(st.enterError, 403);
    const gc = st.mode === "auto" ? { grade: 3, class_no: 2 } : { grade: b.grade, class_no: b.class_no };
    return r({ ok: true, session_token: "C".repeat(43), expires_at: new Date(Date.now() + 1e6).toISOString(),
      student: { kind: "class", id: null, ...gc, number: null, nickname: null, label: `${gc.grade}학년 ${gc.class_no}반` }, redirect: "/privacy.html?as=student&c=" + ENTRY });
  }
  if (b.action === "numbers") return r({ ok: true, numbers: [{ number: 1, ready: true }] });
  return r({ error: "bad_request" }, 400);
}
function sessionFn(route, req) {
  const b = JSON.parse(req.postData() || "{}");
  st.calls.push({ fn: "student-session", ...b });
  const r = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
  if (b.action === "check") return st.check ? r(...st.check) : r({ ok: true, student: { kind: "class", id: null, grade: 3, class_no: 2, number: null, nickname: null, label: "3학년 2반" }, app_style: null });
  return r({ ok: true });
}

async function newPage(browser, { size = "phone", teacher = false } = {}) {
  const viewport = size === "phone" ? { width: 390, height: 844 } : size === "tablet" ? { width: 820, height: 1180 } : { width: 1280, height: 900 };
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr/, (r) => r.abort());
  await ctx.route(`${SB}/rest/v1/**`, rest);
  await ctx.route(`${SB}/auth/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.route(`${SB}/realtime/**`, (r) => r.abort());
  await ctx.route(`${SB}/functions/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
  await ctx.route(`${SB}/functions/v1/student-join`, joinFn);
  await ctx.route(`${SB}/functions/v1/student-session`, sessionFn);
  if (teacher) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const session = { access_token: "x.y.z", token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r",
      user: { id: TEACHER, aud: "authenticated", role: "authenticated", email: "t@test.invalid", app_metadata: { provider: "kakao" }, user_metadata: {} } };
    await ctx.addInitScript((s) => { localStorage.setItem("sb-tcgjldvplpdymdcsdray-auth-token", s); }, JSON.stringify(session));
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: pathJoin(SHOTS, name + ".png"), fullPage: true }); };
/** 학생 화면 규칙: 글자 20px 이상, 단추 높이 52px 이상(보이는 것만) */
const studentRules = (page, view) => page.evaluate((v) => {
  const root = document.querySelector(`[data-view="${v}"]`);
  const h1 = parseFloat(getComputedStyle(root.querySelector("h1")).fontSize);
  const btns = [...root.querySelectorAll("button")].filter((b) => b.offsetParent);
  const sub = root.querySelector(".ss-stu__sub");
  return { h1, sub: sub ? parseFloat(getComputedStyle(sub).fontSize) : 99, minBtn: Math.min(...btns.map((b) => b.getBoundingClientRect().height)), overflow: document.documentElement.scrollWidth > innerWidth };
}, view);

/* ───────── 시험 ───────── */
const server = spawn(process.execPath, ["scripts/serve.mjs", "--port", String(PORT)], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch();
try {
  // 1. 학급 QR(자동: 담임 반) — 휴대폰·태블릿
  for (const size of ["phone", "tablet"]) {
    reset();
    const { ctx, page, errors } = await newPage(browser, { size });
    await page.goto(`${BASE}/join.html#t=${LINK_TOKEN}`);
    await page.waitForSelector('[data-view="class-go"]:not([hidden])', { timeout: 8000 });
    ok(`${size} 학급 QR: "3학년 2반으로 들어가요"`, (await page.textContent("#t-classgo")).replace(/\s+/g, "") === "3학년2반으로들어가요");
    ok(`${size} 학급 QR: 앱 이름 안내`, (await page.textContent("[data-classgo-app]")).includes("문제 땅따먹기"));
    ok(`${size} 학급 QR: 자동이면 학년·반 다시 고르기 없음`, !(await page.isVisible("[data-classgo-back]")));
    ok(`${size} 학급 QR: 번호·별명·그림 화면을 거치지 않음`, st.calls.every((c) => ["info", "class_enter"].includes(c.action)));
    const rules = await studentRules(page, "class-go");
    ok(`${size} 학생 화면 규칙(제목·안내 20px+, 단추 52px+, 가로 넘침 없음)`, rules.h1 >= 20 && rules.sub >= 20 && rules.minBtn >= 52 && !rules.overflow, JSON.stringify(rules));
    await shot(page, `${size}-01-학급QR-자동`);
    await Promise.all([page.waitForURL(/privacy\.html\?as=student/), page.click("[data-classgo]")]);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hub:student")));
    ok(`${size} 들어가기 → 앱으로, 학급 세션 저장(번호 없음)`, saved.kind === "class" && saved.id === null && saved.number === null && saved.grade === 3 && saved.class_no === 2, JSON.stringify(saved));
    ok(`${size} 서버로 간 입장 요청에 학생 정보 없음`, st.calls.filter((c) => c.action === "class_enter").every((c) => c.number == null && c.secret == null && c.nickname == null));
    ok(`${size} 오류 없음`, errors.length === 0, errors.join(" / "));
    await ctx.close();
  }

  // 2. 학급 QR(수동: 학생이 학년·반만 고름)
  {
    reset({ mode: "manual" });
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/join.html#t=${LINK_TOKEN}`);
    await page.waitForSelector('[data-view="class-pick"]:not([hidden])');
    await page.selectOption("#s-grade", "4"); await page.selectOption("#s-class", "1");
    await page.click("#class-form button[type=submit]");
    await page.waitForSelector('[data-view="class-go"]:not([hidden])');
    ok("수동: 고른 반으로 안내(4학년 1반)", (await page.textContent("[data-classgo-label]")) === "4학년 1반");
    ok("수동: 학년·반 다시 고르기 단추", await page.isVisible("[data-classgo-back]"));
    await shot(page, "phone-02-학급QR-수동");
    await Promise.all([page.waitForURL(/privacy\.html/), page.click("[data-classgo]")]);
    const call = st.calls.find((c) => c.action === "class_enter");
    ok("수동: 서버에 학년·반만", call.grade === 4 && call.class_no === 1 && call.number == null, JSON.stringify(call));
    ok("수동: 오류 없음", errors.length === 0, errors.join(" / "));
    await ctx.close();
  }

  // 3. 같은 기기에서 다시 찍음(이어 들어오기) · 오류 문구
  {
    reset({ current: { kind: "class", grade: 3, class_no: 2, label: "3학년 2반" }, enterError: { error: "class_not_allowed", message: "이 활동은 학급으로 들어갈 수 없어요. 선생님께 알려 주세요." } });
    const { ctx, page } = await newPage(browser);
    await page.goto(`${BASE}/join.html#t=${LINK_TOKEN}`);
    await page.waitForSelector('[data-view="class-go"]:not([hidden])');
    ok("이어 들어오기: 같은 반 화면 바로", (await page.textContent("[data-classgo-label]")) === "3학년 2반");
    await page.click("[data-classgo]");
    await page.waitForSelector('[data-view="class-go"] [data-error]:not([hidden])');
    ok("오류: 서버 문구를 그대로", (await page.textContent('[data-view="class-go"] [data-error]')).includes("학급으로 들어갈 수 없어요"));
    await shot(page, "phone-03-학급QR-오류");
    await ctx.close();
  }

  // 4. 학생별 QR 은 그대로(번호 고르기)
  {
    reset({ entry: "student" });
    const { ctx, page } = await newPage(browser);
    await page.goto(`${BASE}/join.html#t=${LINK_TOKEN}`);
    await page.waitForSelector('[data-view="number"]:not([hidden])');
    ok("학생별 QR: 번호 고르기 화면(그대로)", await page.isVisible("[data-numbers] [data-number='1']"));
    await ctx.close();
  }

  // 5. initStudent: 학급 세션이면 me.kind "class", 학생을 모름 · 허락 안 한 앱은 막힘
  {
    reset();
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/privacy.html`);
    await page.evaluate(() => localStorage.setItem("hub:student", JSON.stringify({ token: "C".repeat(43), kind: "class" })));
    const me = await page.evaluate(async (c) => { const { initStudent } = await import("/shared/index.js"); const m = await initStudent({ appSlug: "landgame", contentId: c, idle: false });
      return { kind: m.kind, id: m.id, number: m.number, nickname: m.nickname, grade: m.grade, class_no: m.class_no, label: m.label, call: typeof m.call }; }, ENTRY);
    ok("initStudent: me.kind class · id·번호·별명 null · 이름표 3학년 2반", me.kind === "class" && me.id === null && me.number === null && me.nickname === null && me.grade === 3 && me.class_no === 2 && me.label === "3학년 2반" && me.call === "function", JSON.stringify(me));
    st.check = [{ error: "class_not_allowed", message: "이 활동은 학급으로 들어와서는 참여할 수 없어요. 선생님께 확인해 주세요." }, 403];
    await page.evaluate(async (c) => { const { initStudent } = await import("/shared/index.js"); initStudent({ appSlug: "clickmoa", contentId: c, idle: false }); }, ENTRY);
    await page.waitForFunction(() => document.body.textContent.includes("학급으로 들어와서는"));
    ok("initStudent: 허락 안 한 앱이면 막힘 문구", true);
    st.check = [{ ok: true, student: { kind: "student", id: "s1", grade: 3, class_no: 2, number: 7, nickname: "파란고래", label: "7번 · 파란고래" } }];
    await page.goto(`${BASE}/privacy.html`);
    const me2 = await page.evaluate(async (c) => { const { initStudent } = await import("/shared/index.js"); const m = await initStudent({ appSlug: "x", contentId: c, idle: false }); return { kind: m.kind, id: m.id, label: m.label }; }, ENTRY);
    ok("initStudent: 학생별 입장은 그대로(kind student)", me2.kind === "student" && me2.id === "s1" && me2.label === "7번 · 파란고래", JSON.stringify(me2));
    ok("initStudent: 오류 없음", errors.length === 0, errors.join(" / "));
    await ctx.close();
  }

  // 6. 학생 초대 창: 입장 방식 · QR 새로 만들기 (PC·휴대폰)
  const openInviteOn = (page) => page.evaluate(async () => {
    const { getClient } = await import("/shared/index.js");
    const { openInvite } = await import("/shared/invite.js");
    const hub = { sb: await getClient(), user: { id: "11111111-1111-4111-8111-111111111111" }, profile: { homeroom_grade: 3, homeroom_class: 2 } };
    openInvite(hub, { appSlug: "landgame", contentId: "00000000-0000-4000-8000-00000000a99a", title: "문제 땅따먹기" });
  });
  for (const size of ["desktop", "phone"]) {
    reset();
    const { ctx, page, errors } = await newPage(browser, { size, teacher: true });
    await page.goto(`${BASE}/privacy.html`);
    await openInviteOn(page);
    await page.waitForSelector(".ss-invite input[name^='ss-inv-entry']");
    ok(`${size} 초대: 입장 방식 고르기(학생별 기본)`, await page.isChecked(".ss-invite input[value='student'][name^='ss-inv-entry']"));
    await shot(page, `${size}-04-초대-학생별`);
    await page.check(".ss-invite input[value='class'][name^='ss-inv-entry']");
    await page.waitForSelector(".ss-invite__classnote");
    ok(`${size} 초대: 학급으로 → entry_mode 저장`, st.patches.some((p) => p.entry_mode === "class"));
    ok(`${size} 초대: 학급 안내(3학년 2반 기록) + QR 새로 만들기`, (await page.textContent(".ss-invite__classnote")).includes("3학년 2반 기록") && await page.isVisible(".ss-invite__classnote button"));
    ok(`${size} 초대: 반 입력 방식 문구(학년·반 고르기)`, (await page.textContent(".ss-invite")).includes("학생이 학년·반 고르기"));
    ok(`${size} 초대: 가로 넘침 없음`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
    await shot(page, `${size}-05-초대-학급으로`);
    const before = await page.inputValue(".ss-invite input[readonly]");
    await page.click(".ss-invite__classnote button");
    await page.waitForSelector("text=QR을 새로 만들까요?");
    await page.locator(".ss-modal__foot .ss-btn--main", { hasText: "새로 만들기" }).click();
    await page.waitForFunction((b) => document.querySelector(".ss-invite input[readonly]")?.value !== b, before);
    ok(`${size} 초대: QR 새로 만들기 → 새 주소·새 참여 코드`, st.rpcs.includes("renew_share_link") && (await page.textContent(".ss-code-big")) === "GHJKLM");
    ok(`${size} 초대: 오류 없음`, errors.length === 0, errors.join(" / "));
    await ctx.close();
  }
  {
    reset({ classEntry: false });
    const { ctx, page } = await newPage(browser, { size: "desktop", teacher: true });
    await page.goto(`${BASE}/privacy.html`);
    await openInviteOn(page);
    await page.waitForSelector(".ss-invite");
    ok("초대: 허락 안 한 앱은 입장 방식 칸 없음(지금 앱들 그대로)", (await page.$$(".ss-invite input[name^='ss-inv-entry']")).length === 0);
    await ctx.close();
  }
  {
    reset({ noEntryCol: true });
    const { ctx, page, errors } = await newPage(browser, { size: "desktop", teacher: true });
    await page.goto(`${BASE}/privacy.html`);
    await openInviteOn(page);
    await page.waitForSelector(".ss-invite");
    ok("초대: DB 변경 전(entry_mode 칸 없음)에도 창이 열림", (await page.$$(".ss-invite input[name^='ss-inv-entry']")).length === 0 && (await page.textContent(".ss-code-big")) === "ABCDEF", errors.join(" / "));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
