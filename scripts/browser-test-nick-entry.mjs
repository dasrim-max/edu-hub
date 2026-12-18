// "별명으로 입장" 브라우저 시험(가짜 서버). 실제 DB·서버 함수는 부르지 않는다: Supabase REST·서버 함수 요청을 이 파일이 대신 답한다.
//   node scripts/build-site.mjs && node scripts/browser-test-nick-entry.mjs [--shots 폴더]
// 학생 입장 화면(별명 QR: 자동·수동·같은 기기 이어 들어오기·별명 겹침, 학생별 QR 은 그대로), initStudent 의 me.nick,
// 학생 초대 창의 입장 방식 "별명으로"를 휴대폰(390)·태블릿(820)·PC 크기에서 본다.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");   // 이 환경에 깔린 Playwright
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join as pathJoin } from "node:path";
import { PRIVACY_VERSION } from "../packages/shared/config.js";

const shotsArg = process.argv.indexOf("--shots");
const SHOTS = shotsArg > 0 ? process.argv[shotsArg + 1] : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const PORT = 8793, BASE = `http://localhost:${PORT}`;
const SB = "https://tcgjldvplpdymdcsdray.supabase.co";
const TEACHER = "11111111-1111-4111-8111-111111111111";
const LINK_TOKEN = "ab".repeat(24);
const ENTRY = "00000000-0000-4000-8000-00000000a99a";
const NICKS = ["초록거북", "노란펭귄", "빨간여우", "하얀곰", "보라고래", "파란다람쥐"];

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

/* ───────── 가짜 서버 ───────── */
let st;
const reset = (o = {}) => { st = {
  entry: "nick", mode: "auto", current: null, taken: false, resumeGone: false, calls: [], rpcs: [], patches: [],
  link: { id: "n1", token: LINK_TOKEN, join_code: "ABCDEF", class_mode: "auto", expires_at: null, is_active: true, entry_mode: "student" },
  classEntry: false, nickEntry: true, check: null, ...o }; };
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
    return reply(null);
  }
  if (table === "profiles") return reply([{ id: TEACHER, display_name: "교사A", role: "teacher", teacher_status: "verified", homeroom_grade: 3, homeroom_class: 2, privacy_version: PRIVACY_VERSION, student_verify: null }]);
  if (table === "share_links") {
    if (method === "PATCH") { const p = JSON.parse(body); st.patches.push(p); st.link = { ...st.link, ...p }; }
    return reply([st.link]);
  }
  if (table === "apps") return reply([{ slug: "islands", class_entry: st.classEntry, nick_entry: st.nickEntry }]);
  return reply([]);
}

const studentOf = (nickname, gc) => ({ kind: "student", id: "tmp-1", ...gc, number: null, nickname, label: nickname, nick: true });
function joinFn(route, req) {
  const b = JSON.parse(req.postData() || "{}");
  st.calls.push(b);
  const r = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
  const gc = st.mode === "auto" ? { grade: 3, class_no: 2 } : { grade: b.grade, class_no: b.class_no };
  if (b.action === "info") {
    if (st.entry === "student") return r({ ok: true, entry_mode: "student", class_mode: "auto", fixed: { grade: 3, class_no: 2 }, app_name: "샘플", level: "none", current: null });
    return r({ ok: true, entry_mode: "nick", class_mode: st.mode, fixed: st.mode === "auto" ? { grade: 3, class_no: 2 } : null, app_name: "섬피스 바다모험", current: st.current });
  }
  if (b.action === "nicknames") return r({ ok: true, nicknames: NICKS });
  if (b.action === "nick_enter") {
    const done = (nickname) => r({ ok: true, session_token: "N".repeat(43), expires_at: new Date(Date.now() + 1e6).toISOString(),
      ends_at: new Date(Date.now() + 3600e3).toISOString(), student: studentOf(nickname, gc), redirect: "/privacy.html?as=student&c=" + ENTRY });
    if (b.resume === true) {
      if (st.resumeGone) return r({ error: "nick_gone", message: "이 기기에서 쓰던 별명이 없어요. 별명을 새로 골라 주세요." }, 404);
      return done(st.current.nickname);
    }
    if (st.taken) { st.taken = false; return r({ error: "nickname_taken", message: "방금 친구가 고른 별명이에요. 다른 별명을 골라 주세요.", nicknames: ["하늘고래", ...NICKS.slice(1)] }, 409); }
    return done(b.nickname);
  }
  if (b.action === "numbers") return r({ ok: true, numbers: [{ number: 1, ready: true }] });
  return r({ error: "bad_request" }, 400);
}
function sessionFn(route, req) {
  const b = JSON.parse(req.postData() || "{}");
  st.calls.push({ fn: "student-session", ...b });
  const r = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
  if (b.action === "check") return st.check ? r(...st.check) : r({ ok: true, student: studentOf("초록거북", { grade: 3, class_no: 2 }), app_style: null });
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
const studentRules = (page, view) => page.evaluate((v) => {
  const root = document.querySelector(`[data-view="${v}"]`);
  const h1 = parseFloat(getComputedStyle(root.querySelector("h1")).fontSize);
  const btns = [...root.querySelectorAll("button")].filter((b) => b.offsetParent);
  const sub = root.querySelector(".ss-stu__sub");
  return { h1, sub: sub ? parseFloat(getComputedStyle(sub).fontSize) : 99, minBtn: Math.min(...btns.map((b) => b.getBoundingClientRect().height)), overflow: document.documentElement.scrollWidth > innerWidth };
}, view);
const isKey = (k) => typeof k === "string" && /^[A-Za-z0-9_-]{43}$/.test(k);

/* ───────── 시험 ───────── */
const server = spawn(process.execPath, ["scripts/serve.mjs", "--port", String(PORT)], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch();
try {
  // 1. 별명 QR(자동: 담임 반) — 휴대폰·태블릿
  for (const size of ["phone", "tablet"]) {
    reset();
    const { ctx, page, errors } = await newPage(browser, { size });
    await page.goto(`${BASE}/join.html#t=${LINK_TOKEN}`);
    await page.waitForSelector('[data-view="nick"]:not([hidden]) [data-nick]', { timeout: 8000 });
    ok(`${size} 별명 QR: 명단·번호 없이 바로 별명 고르기`, st.calls.every((c) => ["info", "nicknames"].includes(c.action)));
    ok(`${size} 별명 QR: 별명 6개`, (await page.$$("[data-nicks] [data-nick]")).length === 6);
    const sub = await page.textContent("[data-nick-sub]");
    ok(`${size} 별명 QR: 안내(반 · 별명만 보임 · 1시간)`, sub.includes("3학년 2반") && sub.includes("별명만") && sub.includes("1시간") && !sub.includes("번 ·"), sub);
    const rules = await studentRules(page, "nick");
    ok(`${size} 학생 화면 규칙(제목·안내 20px+, 단추 52px+, 가로 넘침 없음)`, rules.h1 >= 20 && rules.sub >= 20 && rules.minBtn >= 52 && !rules.overflow, JSON.stringify(rules));
    await shot(page, `${size}-01-별명QR-고르기`);
    await page.click("[data-nick='노란펭귄']");
    await Promise.all([page.waitForURL(/privacy\.html\?as=student/), page.click("[data-nick-next]")]);
    const call = st.calls.find((c) => c.action === "nick_enter");
    ok(`${size} 다음 → 서버에 별명·기기 열쇠만(번호·그림 없음)`, call.nickname === "노란펭귄" && isKey(call.device_key) && call.number == null && call.secret == null, JSON.stringify(call));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hub:student")));
    ok(`${size} 별명 학생으로 저장(번호 없음, nick)`, saved.kind === "student" && saved.nick === true && saved.number === null && saved.nickname === "노란펭귄", JSON.stringify(saved));
    const keys = new Set(st.calls.map((c) => c.device_key));
    ok(`${size} 기기 열쇠는 한 기기에 하나`, keys.size === 1 && (await page.evaluate(() => localStorage.getItem("hub:nickDevice"))) === [...keys][0]);
    ok(`${size} 오류 없음`, errors.length === 0, errors.join(" / "));
    await ctx.close();
  }

  // 2. 수동(학생이 학년·반 고름) + 별명 겹침
  {
    reset({ mode: "manual", taken: true });
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/join.html#t=${LINK_TOKEN}`);
    await page.waitForSelector('[data-view="class-pick"]:not([hidden])');
    await page.selectOption("#s-grade", "4"); await page.selectOption("#s-class", "1");
    await page.click("#class-form button[type=submit]");
    await page.waitForSelector('[data-view="nick"]:not([hidden]) [data-nick]');
    ok("수동: 고른 반으로 안내(4학년 1반)", (await page.textContent("[data-nick-sub]")).includes("4학년 1반"));
    await page.click("[data-nick='초록거북']");
    await page.click("[data-nick-next]");
    await page.waitForSelector('[data-view="nick"] [data-error]:not([hidden])');
    ok("겹침: 문구 + 새 별명 목록", (await page.textContent('[data-view="nick"] [data-error]')).includes("친구가 고른") && await page.isVisible("[data-nick='하늘고래']"));
    await shot(page, "phone-02-별명QR-겹침");
    await page.click("[data-nick='하늘고래']");
    await Promise.all([page.waitForURL(/privacy\.html/), page.click("[data-nick-next]")]);
    const call = st.calls.filter((c) => c.action === "nick_enter").pop();
    ok("수동: 서버에 학년·반 + 별명", call.grade === 4 && call.class_no === 1 && call.nickname === "하늘고래", JSON.stringify(call));
    ok("수동: 오류 없음", errors.length === 0, errors.join(" / "));
    await ctx.close();
  }

  // 3. 같은 기기에서 다시 찍음: "초록거북 맞나요?" → 이어 들어오기 / 1시간 지남 → 새로 고르기
  for (const gone of [false, true]) {
    reset({ current: { id: "tmp-1", grade: 3, class_no: 2, number: null, nickname: "초록거북", label: "초록거북", can_resume: true }, resumeGone: gone });
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/join.html#t=${LINK_TOKEN}`);
    await page.waitForSelector('[data-view="confirm"]:not([hidden])');
    ok(`이어 들어오기${gone ? "(지남)" : ""}: "초록거북" 맞나요`, (await page.textContent("[data-prev-label]")) === "초록거북" && (await page.textContent("[data-prev-class]")) === "3학년 2반");
    if (!gone) await shot(page, "phone-03-별명QR-이어들어오기");
    if (!gone) {
      await Promise.all([page.waitForURL(/privacy\.html/), page.click("[data-yes]")]);
      ok("이어 들어오기: resume 로 같은 별명", st.calls.some((c) => c.action === "nick_enter" && c.resume === true) && (await page.evaluate(() => JSON.parse(localStorage.getItem("hub:student")).nickname)) === "초록거북");
    } else {
      await page.click("[data-yes]");
      await page.waitForSelector('[data-view="nick"]:not([hidden]) [data-nick]');
      ok("1시간이 지났으면 별명 새로 고르기", true);
    }
    ok(`이어 들어오기${gone ? "(지남)" : ""}: 오류 없음`, errors.length === 0, errors.join(" / "));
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

  // 5. initStudent: 별명 학생이면 me.nick, 이름표는 별명만 · 허락 안 한 앱은 막힘
  {
    reset();
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/privacy.html`);
    await page.evaluate(() => localStorage.setItem("hub:student", JSON.stringify({ token: "N".repeat(43), kind: "student", nick: true })));
    const me = await page.evaluate(async (c) => { const { initStudent, labelFor } = await import("/shared/index.js"); const m = await initStudent({ appSlug: "islands", contentId: c, idle: false });
      return { kind: m.kind, id: m.id, number: m.number, nickname: m.nickname, label: m.label, nick: m.nick, mine: labelFor({ id: "tmp-1" }, m), friend: labelFor({ id: "x", number: null, nickname: "노란펭귄" }, m) }; }, ENTRY);
    ok("initStudent: me.nick · 학생 id 있음 · 번호 null · 이름표 별명만", me.kind === "student" && me.nick === true && me.id === "tmp-1" && me.number === null && me.label === "초록거북", JSON.stringify(me));
    ok("labelFor: 자기 줄 ★ 나 · 친구 별명 학생은 별명만", me.mine === "★ 나" && me.friend === "노란펭귄", JSON.stringify(me));
    st.check = [{ error: "nick_not_allowed", message: "이 활동은 별명으로 들어와서는 참여할 수 없어요. 선생님께 확인해 주세요." }, 403];
    await page.evaluate(async (c) => { const { initStudent } = await import("/shared/index.js"); initStudent({ appSlug: "clickmoa", contentId: c, idle: false }); }, ENTRY);
    await page.waitForFunction(() => document.body.textContent.includes("별명으로 들어와서는"));
    ok("initStudent: 허락 안 한 앱이면 막힘 문구", true);
    st.check = [{ ok: true, student: { kind: "student", id: "s1", grade: 3, class_no: 2, number: 7, nickname: "파란고래", label: "7번 · 파란고래" } }];
    await page.goto(`${BASE}/privacy.html`);
    const me2 = await page.evaluate(async (c) => { const { initStudent } = await import("/shared/index.js"); const m = await initStudent({ appSlug: "x", contentId: c, idle: false }); return { nick: m.nick, label: m.label }; }, ENTRY);
    ok("initStudent: 명단 학생은 me.nick false(그대로)", me2.nick === false && me2.label === "7번 · 파란고래", JSON.stringify(me2));
    ok("initStudent: 오류 없음", errors.length === 0, errors.join(" / "));
    await ctx.close();
  }

  // 6. 학생 초대 창: 입장 방식 "별명으로" (PC·휴대폰)
  const openInviteOn = (page) => page.evaluate(async () => {
    const { getClient } = await import("/shared/index.js");
    const { openInvite } = await import("/shared/invite.js");
    const hub = { sb: await getClient(), user: { id: "11111111-1111-4111-8111-111111111111" }, profile: { homeroom_grade: 3, homeroom_class: 2 } };
    openInvite(hub, { appSlug: "islands", contentId: "00000000-0000-4000-8000-00000000a99a", title: "섬피스 바다모험" });
  });
  for (const size of ["desktop", "phone"]) {
    reset();
    const { ctx, page, errors } = await newPage(browser, { size, teacher: true });
    await page.goto(`${BASE}/privacy.html`);
    await openInviteOn(page);
    await page.waitForSelector(".ss-invite input[name^='ss-inv-entry']");
    ok(`${size} 초대: 학생별 기본 · 별명으로 고를 수 있음 · 학급으로는 허락 안 함(막힘)`,
      await page.isChecked(".ss-invite input[value='student'][name^='ss-inv-entry']")
      && await page.isEnabled(".ss-invite input[value='nick'][name^='ss-inv-entry']")
      && await page.isDisabled(".ss-invite input[value='class'][name^='ss-inv-entry']"));
    await page.check(".ss-invite input[value='nick'][name^='ss-inv-entry']");
    await page.waitForSelector(".ss-invite__classnote");
    ok(`${size} 초대: 별명으로 → entry_mode 저장`, st.patches.some((p) => p.entry_mode === "nick"));
    const note = await page.textContent(".ss-invite__classnote");
    ok(`${size} 초대: 안내(명단 없이 · 3학년 2반 · 1시간 · 지워져요) + QR 새로 만들기`, note.includes("명단 없이") && note.includes("3학년 2반") && note.includes("1시간") && note.includes("지워져요") && await page.isVisible(".ss-invite__classnote button"), note);
    ok(`${size} 초대: 반 입력 방식 문구(학년·반 고르기)`, (await page.textContent(".ss-invite")).includes("학생이 학년·반 고르기"));
    ok(`${size} 초대: 가로 넘침 없음`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
    await shot(page, `${size}-04-초대-별명으로`);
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
    reset({ nickEntry: false });
    const { ctx, page } = await newPage(browser, { size: "desktop", teacher: true });
    await page.goto(`${BASE}/privacy.html`);
    await openInviteOn(page);
    await page.waitForSelector(".ss-invite");
    ok("초대: 둘 다 허락 안 한 앱은 입장 방식 칸 없음(지금 앱들 그대로)", (await page.$$(".ss-invite input[name^='ss-inv-entry']")).length === 0);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
