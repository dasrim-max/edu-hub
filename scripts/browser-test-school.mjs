// 내 정보 "소속 학교"(나이스에서 찾아 고르기 · 별명 학교) 브라우저 시험(가짜 서버). 실제 DB·나이스는 부르지 않는다.
//   node scripts/build-site.mjs && node scripts/browser-test-school.mjs [--shots 폴더]
// 미등록 → 찾기(빈 칸·결과 없음·오류) → 고르기 → 바꾸기·취소 → 별명 고르기·바꾸기·끄기(남이 정한 별명은 못 끔) → 지우기 확인 창,
// 교사 인증 직후 안내(건너뛰기 주소), 불러오기 오류 + 다시 시도, 휴대폰 화면을 본다.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join as pathJoin } from "node:path";
import { PRIVACY_VERSION } from "../packages/shared/config.js";

const shotsArg = process.argv.indexOf("--shots");
const SHOTS = shotsArg > 0 ? process.argv[shotsArg + 1] : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const PORT = 8794, BASE = `http://localhost:${PORT}`;
const SB = "https://tcgjldvplpdymdcsdray.supabase.co";
const TEACHER = "11111111-1111-4111-8111-111111111111";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

const SCHOOLS = [
  { code: "7531001", name: "다솔초등학교", region: "경기도", kind: "초등학교", address: "경기도 어딘가로 1", office: "경기도교육청" },
  { code: "7010001", name: "다솔중학교", region: "서울특별시", kind: "중학교", address: "서울 어딘가로 2", office: "서울특별시교육청" },
];
let st;
const reset = () => { st = { school: null, alias: null, failGet: false, failSearch: false, calls: [], n: 0, nick: "햇살반", patches: [] }; };

function fn(route, req) {
  const b = JSON.parse(req.postData() || "{}");
  st.calls.push(b);
  const r = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
  const me = () => ({ school: st.school, alias: st.alias });
  switch (b.action) {
    case "get": return st.failGet ? r({ error: "server_error", message: "처리하지 못했어요. 잠시 후 다시 해 주세요." }, 500) : r(me());
    case "search":
      if (st.failSearch) return r({ error: "neis_failed", message: "나이스 학교 정보를 불러오지 못했어요. 잠시 후 다시 해 주세요." }, 502);
      return r({ schools: SCHOOLS.filter((s) => s.name.includes(b.q)), limited: false });
    case "set": { const s = SCHOOLS.find((x) => x.code === b.code); st.school = { code: s.code, name: s.name, region: s.region }; st.alias = null; return r(me()); }
    case "clear": st.school = null; st.alias = null; return r(me());
    case "alias_suggest": st.n++; return r({ choices: [`반짝별 학교`, `푸른고래 학교`, `용감한수달 학교`].map((a) => st.n > 1 ? a.replace(" 학교", `${st.n} 학교`) : a) });
    case "alias_set": st.alias = { alias: b.alias, mine: true }; return r(me());
    case "alias_clear":
      if (st.alias && !st.alias.mine) return r({ error: "alias_not_mine", message: "별명은 정한 선생님만 끌 수 있어요. 다른 별명으로 바꾸는 것은 할 수 있어요." }, 403);
      st.alias = null; return r(me());
  }
  return r({ error: "bad_action" }, 400);
}

function rest(route, req) {
  const table = new URL(req.url()).pathname.replace("/rest/v1/", "");
  const single = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
  const reply = (data) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(single && Array.isArray(data) ? (data[0] ?? null) : data) });
  if (table === "profiles" && req.method() === "PATCH") { const b = JSON.parse(req.postData() || "{}"); st.patches.push(b); if ("homeroom_nickname" in b) st.nick = b.homeroom_nickname; return reply(null); }
  if (table === "profiles") return reply([{ id: TEACHER, display_name: "교사A", role: "teacher", teacher_status: "verified", homeroom_grade: 3, homeroom_class: 2, homeroom_nickname: st.nick, palette: null, home_layout: null, privacy_version: PRIVACY_VERSION, privacy_agreed_at: "2026-12-01T00:00:00Z" }]);
  if (req.method() === "GET") return reply([]);
  return reply(null);
}

async function newPage(browser, { mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr/, (r) => r.abort());
  await ctx.route(`${SB}/rest/v1/**`, rest);
  await ctx.route(`${SB}/auth/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.route(`${SB}/realtime/**`, (r) => r.abort());
  await ctx.route(`${SB}/functions/v1/teacher-school`, fn);
  await ctx.route(`${SB}/functions/v1/hub-files`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"total":0,"quota":2147483648,"apps":[]}' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const session = { access_token: "x.y.z", token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r",
    user: { id: TEACHER, aud: "authenticated", role: "authenticated", email: "t@test.invalid", app_metadata: { provider: "kakao" }, user_metadata: {} } };
  await ctx.addInitScript((s) => { localStorage.setItem("sb-tcgjldvplpdymdcsdray-auth-token", s); }, JSON.stringify(session));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR|status of (4|5)0/.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (SHOTS) await page.locator("#school").screenshot({ path: pathJoin(SHOTS, name + ".png") }); };
const text = (page, sel) => page.textContent(sel);

const server = spawn(process.execPath, ["scripts/serve.mjs", "--port", String(PORT)], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch();
try {
  {
    reset();
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/me.html`);
    await page.waitForSelector("[data-school-body]:not([hidden])");
    ok("미등록: 학교 미등록 + 찾기 칸 열림 + 별명 칸 없음", (await text(page, "[data-school-name]")) === "학교 미등록" && await page.isVisible("[data-school-find]") && await page.isHidden("[data-alias-box]") && await page.isHidden("[data-school-clear]"));
    ok("인증 직후 안내는 평소엔 없음", await page.isHidden("[data-school-welcome]"));
    await shot(page, "school-empty");
    await page.fill("#school-q", "다");
    await page.click("[data-school-find] button[type=submit]");
    ok("한 글자: 두 글자 이상 안내(서버 안 부름)", (await text(page, "[data-school-results]")).includes("두 글자 이상") && !st.calls.some((c) => c.action === "search"));
    await page.fill("#school-q", "없는학교");
    await page.click("[data-school-find] button[type=submit]");
    await page.waitForSelector("[data-school-results] .ss-empty");
    ok("결과 없음 안내", (await text(page, "[data-school-results]")).includes("찾는 학교가 없어요"));
    st.failSearch = true;
    await page.click("[data-school-find] button[type=submit]");
    await page.waitForSelector("[data-school-results] .ss-errbox");
    ok("나이스 오류 안내", (await text(page, "[data-school-results]")).includes("나이스 학교 정보를 불러오지 못했어요"));
    st.failSearch = false;
    await page.fill("#school-q", "다솔");
    await page.press("#school-q", "Enter");
    await page.waitForSelector("[data-school-results] .ss-row");
    ok("결과 2개: 이름·지역·학교급·주소", (await page.locator("[data-school-results] .ss-row").count()) === 2 && (await text(page, "[data-school-results]")).includes("경기도 · 초등학교 · 경기도 어딘가로 1"));
    await shot(page, "school-results");
    await page.locator("[data-school-results] .ss-row", { hasText: "다솔초등학교" }).locator("button").click();
    await page.waitForFunction(() => document.querySelector("[data-school-name]").textContent === "다솔초등학교");
    ok("등록: 코드로 저장 요청, 찾기 칸 닫힘, 별명 칸 보임", st.calls.at(-1).action === "set" && st.calls.at(-1).code === "7531001" && await page.isHidden("[data-school-find]") && await page.isVisible("[data-alias-box]"));
    ok("별명 없음 안내", (await text(page, "[data-alias-now]")).includes("별명 없음") && await page.isHidden("[data-alias-clear]"));
    // 바꾸기 → 취소
    await page.click("[data-school-change]");
    ok("바꾸기: 찾기 칸 + 취소", await page.isVisible("[data-school-find]") && await page.isVisible("[data-school-cancel]"));
    await page.click("[data-school-cancel]");
    ok("취소: 찾기 칸 닫힘", await page.isHidden("[data-school-find]"));
    // 별명
    await page.click("[data-alias-pick]");
    await page.waitForSelector("[data-alias-choices] .ss-btn");
    ok("별명 후보 3개 + 다른 별명 보기", (await page.locator("[data-alias-choices] .ss-btn").count()) === 4);
    await shot(page, "school-alias-choices");
    await page.locator("[data-alias-choices] .ss-btn", { hasText: "다른 별명 보기" }).click();
    await page.waitForFunction(() => document.querySelector("[data-alias-choices]").textContent.includes("반짝별2 학교"));
    ok("다른 별명 보기: 새 후보", true);
    await page.locator("[data-alias-choices] .ss-btn", { hasText: "푸른고래2 학교" }).click();
    await page.waitForFunction(() => document.querySelector("[data-alias-now]").textContent === "푸른고래2 학교");
    ok("별명 정함: 내가 정한 별명 + 바꾸기·끄기 단추", (await text(page, "[data-alias-who]")).includes("내가 정한") && (await text(page, "[data-alias-pick]")) === "별명 바꾸기" && await page.isVisible("[data-alias-clear]"));
    await shot(page, "school-set");
    await page.click("[data-alias-clear]");
    await page.click(".ss-modal__foot .ss-btn--main:visible");
    await page.waitForFunction(() => document.querySelector("[data-alias-now]").textContent.includes("별명 없음"));
    ok("별명 끄기(확인 창 거침)", st.calls.at(-1).action === "alias_clear");
    // 남이 정한 별명은 못 끔
    st.alias = { alias: "반짝별 학교", mine: false };
    await page.reload();
    await page.waitForSelector("[data-school-body]:not([hidden])");
    ok("같은 학교 선생님이 정한 별명 표시", (await text(page, "[data-alias-who]")).includes("같은 학교 선생님이 정한"));
    await page.click("[data-alias-clear]");
    await page.click(".ss-modal__foot .ss-btn--main:visible");
    await page.waitForFunction(() => [...document.querySelectorAll(".ss-toast")].some((t) => t.textContent.includes("정한 선생님만")));
    ok("남이 정한 별명 끄기: 서버 문구 안내", (await text(page, "[data-alias-now]")) === "반짝별 학교");
    // 지우기: 확인 창 취소 → 그대로, 확인 → 미등록
    await page.click("[data-school-clear]");
    await page.click(".ss-modal__foot button:visible:text-is(\"취소\")");
    ok("지우기 취소: 그대로", (await text(page, "[data-school-name]")) === "다솔초등학교" && !st.calls.some((c) => c.action === "clear"));
    await page.click("[data-school-clear]");
    ok("지우기 확인 창은 빨간 단추", (await page.locator(".ss-modal__foot .ss-btn--danger:visible").count()) === 1);
    await page.click(".ss-modal__foot .ss-btn--danger:visible");
    await page.waitForFunction(() => document.querySelector("[data-school-name]").textContent === "학교 미등록");
    ok("지우기: 학교 미등록", st.calls.at(-1).action === "clear");
    // 우리 반 별명
    await page.waitForSelector("[data-nick-field]:not([hidden])");
    ok("우리 반 별명: 저장된 값", (await page.inputValue("#p-nick")) === "햇살반");
    await page.fill("#p-nick", "꿈<b>반");
    await page.click('#basic-form button[type="submit"]');
    await page.waitForFunction(() => [...document.querySelectorAll(".ss-toast")].some((t) => t.textContent.includes("10글자까지")));
    ok("반 별명: 기호는 안내하고 저장 안 함", !st.patches.some((p) => "homeroom_nickname" in p));
    await page.fill("#p-nick", "  무지개   반 ");
    await page.click('#basic-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelector("#p-nick").value === "무지개 반");
    ok("반 별명: 띄어쓰기 정리해 저장", st.nick === "무지개 반");
    await page.check("#p-nick-only");
    await page.click('#basic-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelectorAll(".ss-toast").length > 0);
    await page.waitForTimeout(200);
    ok("반 별명만 보이기 저장", st.patches.at(-1).homeroom_nick_only === true);
    await page.fill("#p-nick", "");
    ok("별명을 비우면 별명만 보이기 잠김", await page.isDisabled("#p-nick-only"));
    await page.fill("#p-nick", "무지개 반");
    await page.selectOption("#p-grade", "");
    ok("담임 아님: 반 별명 칸 잠김", await page.isDisabled("#p-nick"));
    await page.click('#basic-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelector("#p-nick").value === "");
    ok("담임 아님으로 저장: 반 별명·별명만 보이기 모두 끔", st.nick === null && st.patches.at(-1).homeroom_nick_only === false && !(await page.isChecked("#p-nick-only")));
    if (SHOTS) await page.locator("#basic-form").screenshot({ path: pathJoin(SHOTS, "class-nick.png") });
    ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
  {
    // 교사 인증 직후 안내 + 건너뛰기 주소(밖 주소는 막음)
    reset();
    const { ctx, page } = await newPage(browser);
    await page.goto(`${BASE}/me.html?welcome=school&next=${encodeURIComponent("/flow.html?x=1")}#school`);
    await page.waitForSelector("[data-school-body]:not([hidden])");
    ok("인증 직후 안내 + 건너뛰기 = 원래 가려던 곳", await page.isVisible("[data-school-welcome]") && (await page.getAttribute("[data-school-skip]", "href")) === "/flow.html?x=1");
    await shot(page, "school-welcome");
    await page.goto(`${BASE}/me.html?welcome=school&next=${encodeURIComponent("https://evil.example/")}#school`);
    await page.waitForSelector("[data-school-body]:not([hidden])");
    ok("건너뛰기: 밖 주소는 홈으로", (await page.getAttribute("[data-school-skip]", "href")) === "/home.html");
    await ctx.close();
  }
  {
    // 불러오기 오류 + 다시 시도
    reset(); st.failGet = true;
    const { ctx, page } = await newPage(browser);
    await page.goto(`${BASE}/me.html`);
    await page.waitForSelector("[data-school-error]:not([hidden])");
    ok("불러오기 오류 안내", (await text(page, "[data-school-error]")).includes("처리하지 못했어요"));
    st.failGet = false;
    await page.click("[data-school-error] button");
    await page.waitForSelector("[data-school-body]:not([hidden])");
    ok("다시 시도로 열림", await page.isHidden("[data-school-error]"));
    await ctx.close();
  }
  {
    // 휴대폰: 가로 넘침 없음
    reset(); st.school = { code: "7531001", name: "다솔초등학교", region: "경기도" }; st.alias = { alias: "용감한해바라기 학교", mine: true };
    const { ctx, page } = await newPage(browser, { mobile: true });
    await page.goto(`${BASE}/me.html`);
    await page.waitForSelector("[data-school-body]:not([hidden])");
    await page.click("[data-school-change]");
    await page.fill("#school-q", "다솔"); await page.press("#school-q", "Enter");
    await page.waitForSelector("[data-school-results] .ss-row");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok("휴대폰: 가로 넘침 없음", over <= 0, `넘침 ${over}px`);
    await shot(page, "school-mobile");
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
