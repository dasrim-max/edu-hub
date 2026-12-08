// 앱 요청 게시판(/requests.html) 브라우저 시험(가짜 서버). 실제 DB·서버 함수는 부르지 않는다.
//   node scripts/build-site.mjs && node scripts/browser-test-requests.mjs [--shots 폴더]
// 요청 3가지(새 앱 제안·기존 앱 고치기·오류 신고)의 목록(개발 반영 칸·추천 모으는 중)·2단 탭·분류·찾기·추천·취소·
// 요청 쓰기(빈 칸 안내, 앱 고르기 이름 찾기)·지우기·관리자 상태·빈 상태·오류 상태·휴대폰을 본다.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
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

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };
const ago = (d) => new Date(Date.now() - d * 86400e3).toISOString();

function makeDb(role = "teacher") {
  return {
    role, failList: false, seq: 0,
    rows: [
      { id: "r1", kind: "new", app_slug: null, category: "lesson", title: "모둠 발표 타이머", features: ["모둠마다 발표 시간 재기", "끝나기 30초 전 알림"], device: null, status: "open", created_at: ago(12), votes: 132, voted: false, mine: true },
      { id: "r2", kind: "new", app_slug: null, category: "class", title: "1인 1역 관리판", features: ["역할 자동으로 돌리기"], device: null, status: "dev", created_at: ago(20), votes: 40, voted: true, mine: false },
      { id: "r3", kind: "new", app_slug: null, category: "study", title: "받아쓰기 채점", features: ["문제 읽어 주기", "자동 채점", "틀린 낱말 다시 풀기"], device: null, status: "open", created_at: ago(5), votes: 87, voted: false, mine: false },
      { id: "r4", kind: "new", app_slug: null, category: "game", title: "구구단 달리기", features: ["맞히면 앞으로"], device: null, status: "open", created_at: ago(3), votes: 64, voted: false, mine: false },
      { id: "r5", kind: "new", app_slug: null, category: "lesson", title: "발표자 뽑기", features: ["뽑힌 학생 빼고 뽑기"], device: null, status: "open", created_at: ago(1), votes: 3, voted: false, mine: true },
      { id: "r6", kind: "new", app_slug: null, category: "game", title: "감춘 앱", features: ["시험"], device: null, status: "hidden", created_at: ago(2), votes: 1, voted: false, mine: false },
      { id: "r7", kind: "improve", app_slug: "moaboard", category: null, title: "모둠별로 보드 나누기", features: ["모둠마다 칸 따로"], device: null, status: "open", created_at: ago(8), votes: 31, voted: false, mine: false },
      { id: "r8", kind: "improve", app_slug: "weather", category: null, title: "단계 고르기", features: ["쉬움·보통·어려움"], device: null, status: "open", created_at: ago(2), votes: 21, voted: false, mine: false },
      { id: "r9", kind: "bug", app_slug: "weather", category: null, title: "시작 단추가 안 눌려요", features: ["첫 화면에서 반응 없음"], device: "tablet", status: "check", created_at: ago(1), votes: 0, voted: false, mine: true },
    ],
  };
}
let db = makeDb();
// 관리자 앱 등록 표: 앱이 많아도 이름으로 찾는지 보려고 14개
const APPS = [
  { slug: "moaboard", name: "모아보드", category: "classroom", is_active: true, sort_order: 1, shot: null, icon: "📋" },
  { slug: "weather", name: "날씨 만들기 게임", category: "game", is_active: true, sort_order: 2, shot: null, icon: "🌦" },
  { slug: "old-app", name: "꺼진 앱", category: "learning", is_active: false, sort_order: 3, shot: null, icon: "x" },
  ...Array.from({ length: 11 }, (_, i) => ({ slug: `app${i}`, name: `연습 앱 ${i + 1}`, category: "learning", is_active: true, sort_order: 10 + i, shot: null, icon: "📘" })),
];

function rest(route, req) {
  const url = new URL(req.url()), method = req.method();
  const table = url.pathname.replace("/rest/v1/", "");
  const body = req.postData() || "";
  const single = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
  const reply = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(single && Array.isArray(data) ? (data[0] ?? null) : data) });
  const fail = (message) => route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "P0001", message }) });
  if (table.startsWith("rpc/")) {
    const fn = table.slice(4), a = body ? JSON.parse(body) : {};
    if (fn === "app_requests_list") {
      if (db.failList) return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
      return reply(db.rows.filter((r) => r.status !== "hidden" || db.role === "admin"));
    }
    if (fn === "app_request_vote") {
      const r = db.rows.find((x) => x.id === a.p_id);
      if (r.mine) return fail("내 요청에는 추천이 이미 들어가 있어요.");
      if (a.p_on && !r.voted) { r.voted = true; r.votes++; } else if (!a.p_on && r.voted) { r.voted = false; r.votes--; }
      return reply(r.votes);
    }
    if (fn === "app_request_create") {
      const id = "n" + (++db.seq);
      db.last = a;
      const bug = a.p_kind === "bug";
      db.rows.push({ id, kind: a.p_kind, app_slug: a.p_app, category: a.p_category, title: a.p_title, features: a.p_features, device: a.p_device, status: "open", created_at: new Date().toISOString(), votes: bug ? 0 : 1, voted: !bug, mine: true });
      return reply(id);
    }
    if (fn === "app_request_delete") { db.rows = db.rows.filter((x) => x.id !== a.p_id); return reply(null); }
    if (fn === "admin_set_app_request_status") {
      if (db.role !== "admin") return fail("관리자만 상태를 바꿀 수 있어요.");
      db.rows.find((x) => x.id === a.p_id).status = a.p_status; return reply(null);
    }
    return reply(null);
  }
  if (table === "profiles") return reply([{ id: TEACHER, display_name: "교사A", role: db.role, teacher_status: "verified", homeroom_grade: 3, homeroom_class: 2, palette: null, home_layout: null, privacy_version: PRIVACY_VERSION, privacy_agreed_at: "2026-12-01T00:00:00Z" }]);
  if (table === "apps") return reply(APPS);
  if (method === "GET") return reply([]);
  return reply(null);
}

async function newPage(browser, { mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr/, (r) => r.abort());
  await ctx.route(`${SB}/rest/v1/**`, rest);
  await ctx.route(`${SB}/auth/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.route(`${SB}/realtime/**`, (r) => r.abort());
  await ctx.route(`${SB}/functions/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const session = { access_token: "x.y.z", token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r",
    user: { id: TEACHER, aud: "authenticated", role: "authenticated", email: "t@test.invalid", app_metadata: { provider: "kakao" }, user_metadata: {} } };
  await ctx.addInitScript((s) => { localStorage.setItem("sb-tcgjldvplpdymdcsdray-auth-token", s); }, JSON.stringify(session));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR|status of 400/.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: pathJoin(SHOTS, name + ".png"), fullPage: true }); };
const titles = (page, sel) => page.$$eval(`${sel} .ss-req__title`, (els) => els.map((e) => e.textContent));

const server = spawn(process.execPath, ["scripts/serve.mjs", "--port", String(PORT)], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch();
try {
  // 1. 교사: 목록·분류·추천·쓰기·지우기
  {
    db = makeDb("teacher");
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/requests.html`);
    await page.waitForSelector("[data-req-list] .ss-req__card");
    ok("개발 반영 칸: 새 앱 100 넘음 + 개발 중 + 고치기 30 넘음", JSON.stringify(await titles(page, "[data-req-done]")) === JSON.stringify(["모둠 발표 타이머", "1인 1역 관리판", "모둠별로 보드 나누기"]));
    ok("추천 모으는 중: 추천 많은 순(새 앱·고치기 함께)", JSON.stringify(await titles(page, "[data-req-list]")) === JSON.stringify(["받아쓰기 채점", "구구단 달리기", "단계 고르기", "발표자 뽑기"]));
    ok("전체 탭에 오류 신고는 안 나옴", !(await page.textContent("[data-req-boards]")).includes("시작 단추가 안 눌려요"));
    ok("숨긴 요청은 교사에게 안 보임", !(await page.textContent("main")).includes("감춘 앱"));
    ok("남은 추천 안내(새 앱 목표 100)", (await page.textContent("[data-req-list]")).includes("13개 더 모이면 개발 반영 (목표 100)"));
    ok("남은 추천 안내(고치기 목표 30)", (await page.textContent("[data-req-list]")).includes("9개 더 모이면 개발 반영 (목표 30)"));
    const imp = page.locator("[data-req-list] .ss-req__card", { hasText: "단계 고르기" });
    ok("고치기 카드: 앱 이름·고치기 배지·앱 분류", (await imp.locator(".ss-req__head").textContent()).includes("날씨 만들기 게임") && (await imp.locator(".ss-req__head .ss-badge").textContent()) === "고치기" && (await imp.locator(".ss-req__meta").textContent()).includes("게임용"));
    ok("내 요청 추천 단추는 눌리지 않음", await page.locator("[data-req-done] .ss-req__card", { hasText: "모둠 발표 타이머" }).locator(".ss-req__vote").isDisabled());
    ok("개발 반영된 내 요청은 지우기 없음", (await page.locator("[data-req-done] .ss-req__card", { hasText: "모둠 발표 타이머" }).locator(".ss-req__own").count()) === 0);
    ok("관리자 상태 고르기는 교사에게 없음", (await page.locator(".ss-req__own .ss-select").count()) === 0);
    await shot(page, "requests-teacher");
    // 2단 탭
    await page.click("[data-req-kinds] [data-kind=improve]");
    ok("1단 탭: 기존 앱 고치기만", JSON.stringify(await titles(page, "[data-req-list]")) === JSON.stringify(["단계 고르기"]) && JSON.stringify(await titles(page, "[data-req-done]")) === JSON.stringify(["모둠별로 보드 나누기"]));
    await page.click("[data-req-cats] [data-cat=class]");
    ok("2단 분류: 고치기 + 학급 운영(앱 분류로)", JSON.stringify(await titles(page, "[data-req-done]")) === JSON.stringify(["모둠별로 보드 나누기"]) && (await titles(page, "[data-req-list]")).length === 0);
    await page.click("[data-req-cats] [data-cat=all]");
    await page.click("[data-req-kinds] [data-kind=bug]");
    ok("내 오류 신고: 내 신고만, 처리 상태", JSON.stringify(await titles(page, "[data-req-list]")) === JSON.stringify(["시작 단추가 안 눌려요"]) && (await page.textContent("[data-req-list]")).includes("확인 중"));
    ok("내 오류 신고: 분류 줄 대신 안내", (await page.isHidden("[data-req-tools]")) && !(await page.isHidden("[data-req-bugnote]")));
    ok("오류 신고 카드에는 추천 단추 없음", (await page.locator("[data-req-list] button.ss-req__vote").count()) === 0);
    await shot(page, "requests-bugs");
    await page.click("[data-req-kinds] [data-kind=all]");
    await page.fill("[data-req-find]", "날씨");
    ok("찾기: 앱 이름으로", JSON.stringify(await titles(page, "[data-req-list]")) === JSON.stringify(["단계 고르기"]));
    await page.fill("[data-req-find]", "없는말");
    ok("찾기: 빈 상태", (await page.textContent("[data-req-empty]")).includes("조건에 맞는 요청이 없어요"));
    await page.fill("[data-req-find]", "");
    const card = page.locator("[data-req-list] .ss-req__card", { hasText: "받아쓰기 채점" });
    await card.locator(".ss-req__vote").click();
    await page.waitForFunction(() => [...document.querySelectorAll("[data-req-list] .ss-req__card")].some((c) => c.textContent.includes("받아쓰기") && c.querySelector(".ss-req__vote[aria-pressed=true]")));
    ok("추천: 88·추천함", (await card.locator(".ss-req__vote").textContent()).includes("88") && (await card.locator(".ss-req__vote").textContent()).includes("추천함"));
    await card.locator(".ss-req__vote").click();
    await page.waitForFunction(() => [...document.querySelectorAll("[data-req-list] .ss-req__card")].some((c) => c.textContent.includes("받아쓰기") && c.querySelector(".ss-req__vote[aria-pressed=false]")));
    ok("추천 취소: 87", (await card.locator(".ss-req__vote").textContent()).includes("87"));
    // 새 앱 제안
    await page.click("[data-req-start=new]");
    await page.click(".ss-modal__foot .ss-btn--main");
    ok("새 앱: 빈 칸 안내", (await page.textContent(".ss-modal")).includes("앱 이름을 적어 주세요"));
    await shot(page, "requests-new");
    await page.fill("#rq-title", "독서 기록장");
    await page.selectOption("#rq-cat", "study");
    await page.fill("#rq-feats", "읽은 책 한 줄 느낌\n\n반 전체 읽은 권수 막대");
    await page.click(".ss-modal__foot .ss-btn--main");
    await page.waitForFunction(() => document.querySelector("[data-req-list]").textContent.includes("독서 기록장"));
    ok("새 앱: 목록에 나오고 빈 줄은 빠짐", db.last.p_kind === "new" && db.last.p_app === null && JSON.stringify(db.last.p_features) === JSON.stringify(["읽은 책 한 줄 느낌", "반 전체 읽은 권수 막대"]));
    // 기존 앱 고치기: 앱 고르기(이름 찾기) → 내용 쓰기
    await page.click("[data-req-start=improve]");
    await page.waitForSelector(".ss-modal .ss-req__apppick .ss-appcard");
    ok("앱 고르기: 켜진 앱만(13개)", (await page.locator(".ss-modal .ss-req__apppick .ss-appcard").count()) === 13);
    await page.fill("#rq-app-find", "모아");
    ok("앱 고르기: 이름 찾기", (await page.locator(".ss-modal .ss-req__apppick .ss-appcard").count()) === 1);
    await shot(page, "requests-pick");
    await page.fill("#rq-app-find", "없는앱");
    ok("앱 고르기: 찾는 앱 없음 안내", (await page.textContent(".ss-modal")).includes("찾는 앱이 없어요"));
    await page.fill("#rq-app-find", "모아 보드");
    await page.press("#rq-app-find", "Enter");
    await page.waitForSelector("#rq-title");
    ok("앱 고르기: 띄어 써도 찾고 Enter 로 고름", (await page.textContent(".ss-req__picked")).includes("모아보드"));
    await page.fill("#rq-title", "카드에 음성 녹음");
    await page.fill("#rq-feats", "학생이 말로 올리기");
    await page.click(".ss-modal__foot .ss-btn--main");
    await page.waitForFunction(() => document.querySelector("[data-req-list]").textContent.includes("카드에 음성 녹음"));
    ok("고치기: 앱과 함께 올라감", db.last.p_kind === "improve" && db.last.p_app === "moaboard" && db.last.p_category === null);
    // 오류 신고
    await page.click("[data-req-start=bug]");
    await page.waitForSelector(".ss-modal .ss-req__apppick .ss-appcard");
    await page.click(".ss-modal .ss-req__apppick .ss-appcard >> nth=1");
    await page.fill("#rq-title", "점수가 안 나와요");
    await page.click(".ss-modal__foot .ss-btn--main");
    ok("오류: 기기 고르기 안내", (await page.textContent(".ss-modal")).includes("쓴 기기를 골라 주세요"));
    ok("오류: 개인정보 적지 말라는 안내", (await page.textContent(".ss-modal")).includes("학생 이름이나 개인정보는 적지 말아 주세요"));
    await page.selectOption("#rq-dev", "board");
    await page.fill("#rq-feats", "끝까지 풀어도\n점수 칸이 비어요");
    await page.click(".ss-modal__foot .ss-btn--main");
    await page.waitForFunction(() => document.querySelector("[data-req-list]").textContent.includes("점수가 안 나와요"));
    ok("오류: 보낸 뒤 내 오류 신고 탭으로, 자세히는 한 칸", db.last.p_kind === "bug" && db.last.p_app === "weather" && db.last.p_device === "board" && JSON.stringify(db.last.p_features) === JSON.stringify(["끝까지 풀어도 점수 칸이 비어요"]) && (await page.getAttribute("[data-req-kinds] [data-kind=bug]", "aria-selected")) === "true");
    await page.click("[data-req-kinds] [data-kind=all]");
    // 내 요청 지우기
    const mine = page.locator("[data-req-list] .ss-req__card", { hasText: "발표자 뽑기" });
    await mine.locator(".ss-req__own .ss-btn").click();
    await page.click(".ss-modal__foot .ss-btn--danger");
    await page.waitForFunction(() => !document.querySelector("[data-req-list]").textContent.includes("발표자 뽑기"));
    ok("지우기: 내 요청 지움", !db.rows.some((r) => r.id === "r5"));
    ok("교사 화면 오류 없음", errors.length === 0, errors.join("\n"));
    await ctx.close();
  }
  // 2. 관리자: 숨김 칸·상태 바꾸기
  {
    db = makeDb("admin");
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/requests.html`);
    await page.waitForSelector("[data-req-list] .ss-req__card");
    ok("관리자: 숨긴 요청 칸", !(await page.isHidden("[data-req-hidden-sec]")) && (await page.textContent("[data-req-hidden]")).includes("감춘 앱"));
    const c = page.locator("[data-req-list] .ss-req__card", { hasText: "구구단 달리기" });
    await c.locator(".ss-req__own .ss-select").selectOption("dev");
    await page.waitForFunction(() => document.querySelector("[data-req-done]").textContent.includes("구구단 달리기"));
    ok("관리자: 개발 중으로 바꾸면 개발 반영 칸으로", db.rows.find((r) => r.id === "r4").status === "dev");
    await page.click("[data-req-kinds] [data-kind=bug]");
    const opts = await page.locator("[data-req-list] .ss-req__card", { hasText: "시작 단추가" }).locator(".ss-req__own .ss-select option").allTextContents();
    ok("관리자: 오류 신고 상태는 접수됨·확인 중·고쳤어요·숨김", JSON.stringify(opts) === JSON.stringify(["접수됨", "확인 중", "고쳤어요", "숨김"]));
    await shot(page, "requests-admin");
    ok("관리자 화면 오류 없음", errors.length === 0, errors.join("\n"));
    await ctx.close();
  }
  // 3. 빈 상태·오류 상태·휴대폰
  {
    db = makeDb("teacher"); db.rows = [];
    const { ctx, page, errors } = await newPage(browser, { mobile: true });
    await page.goto(`${BASE}/requests.html`);
    await page.waitForSelector("[data-req-empty] .ss-empty");
    ok("빈 상태: 아직 요청이 없어요", (await page.textContent("[data-req-empty]")).includes("아직 요청이 없어요"));
    ok("빈 상태: 개발 반영 칸 숨김", await page.isHidden("[data-req-done-sec]"));
    db = makeDb("teacher");
    await page.reload();
    await page.waitForSelector("[data-req-list] .ss-req__card");
    ok("휴대폰: 가로로 넘치지 않음", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await shot(page, "requests-phone");
    db.failList = true;
    await page.reload();
    await page.waitForSelector("[data-req-state] .ss-errbox");
    ok("오류 상태: 다시 시도 단추", (await page.textContent("[data-req-state]")).includes("다시 시도"));
    db.failList = false;
    await page.click("[data-req-state] .ss-errbox .ss-btn");
    await page.waitForSelector("[data-req-list] .ss-req__card");
    ok("오류 → 다시 시도로 불러옴", (await page.locator("[data-req-state] .ss-errbox").count()) === 0);
    ok("휴대폰 화면 오류 없음", errors.length === 0, errors.join("\n"));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
