// 학생 가명 방식 브라우저 시험(가짜 서버). 실제 DB·서버 함수는 부르지 않는다: Supabase REST·서버 함수 요청을 이 파일이 대신 답한다.
//   node scripts/build-site.mjs && node scripts/browser-test-pseudonym.mjs [--shots 폴더]
// 교사 학생 명단(붙여 넣기·실명 표·백업·다시 정하기·풀기·상태 3종·휴대폰)과 학생 입장((나) 처음 정하기·확인·잠김, (다), 빈·오류 상태)을 본다.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");   // 이 환경에 깔린 Playwright
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join as pathJoin } from "node:path";
import { PRIVACY_VERSION } from "../packages/shared/config.js";
import { encodeTabletPayload } from "../packages/shared/roster.js";

const shotsArg = process.argv.indexOf("--shots");
const SHOTS = shotsArg > 0 ? process.argv[shotsArg + 1] : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const PORT = 8791, BASE = `http://localhost:${PORT}`;
const SB = "https://tcgjldvplpdymdcsdray.supabase.co";
const TEACHER = "11111111-1111-4111-8111-111111111111";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

/* ───────── 가짜 서버 ───────── */
function makeDb() {
  return {
    profile: { id: TEACHER, display_name: "교사A", role: "admin", teacher_status: "verified", homeroom_grade: 3, homeroom_class: 2, palette: null, home_layout: null, privacy_version: PRIVACY_VERSION, privacy_agreed_at: "2026-12-01T00:00:00Z", student_verify: null },
    students: [],
    verifyDefault: "picture",
    rpcs: [],
    failStudents: false,
    sentToServer: [],          // 서버로 간 요청 본문(실명이 새지 않는지 본다)
  };
}
let db = makeDb(), seq = 0;
const uuid = () => `a0000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

function rest(route, req) {
  const url = new URL(req.url()), method = req.method();
  const table = url.pathname.replace("/rest/v1/", "");
  const body = req.postData() || "";
  db.sentToServer.push(url.href + " " + body);
  const single = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
  const reply = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(single && Array.isArray(data) ? (data[0] ?? null) : data) });
  if (table.startsWith("rpc/")) {
    const fn = table.slice(4), args = body ? JSON.parse(body) : {};
    db.rpcs.push(fn);
    if (fn === "student_verify_default") return reply(db.verifyDefault);
    if (fn === "admin_set_student_verify_default") { db.verifyDefault = args.p_level; return reply(args.p_level); }
    if (fn === "reset_student") { const s = db.students.find((x) => x.id === args.p_id); Object.assign(s, { nickname: null, has_secret: false, secret_fails: 0, locked_at: null }); return reply(null); }
    if (fn === "unlock_student") { const s = db.students.find((x) => x.id === args.p_id); Object.assign(s, { secret_fails: 0, locked_at: null }); return reply(null); }
    return reply(null);
  }
  if (table === "profiles") {
    if (method === "PATCH") { Object.assign(db.profile, JSON.parse(body)); return reply([db.profile]); }
    return reply([db.profile]);
  }
  if (table === "students") {
    if (db.failStudents && method === "GET") return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    if (method === "GET") return reply([...db.students].sort((a, b) => a.grade - b.grade || a.class_no - b.class_no || a.number - b.number));
    if (method === "POST") {
      // 실제 DB 처럼: 번호 겹침 규칙은 부분 인덱스라 on_conflict 를 받지 못하고(42P10), 겹치는 번호는 23505
      if (url.searchParams.has("on_conflict")) return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "42P10", message: "there is no unique or exclusion constraint matching the ON CONFLICT specification" }) });
      const rows = [].concat(JSON.parse(body)), added = [];
      if (rows.some((r) => db.students.some((s) => s.grade === r.grade && s.class_no === r.class_no && s.number === r.number)))
        return route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ code: "23505", message: "duplicate key value violates unique constraint \"students_class_number\"" }) });
      for (const r of rows) {
        const s = { id: uuid(), grade: r.grade, class_no: r.class_no, number: r.number, nickname: null, has_secret: false, secret_fails: 0, locked_at: null };
        db.students.push(s); added.push(s);
      }
      return reply(added, 201);
    }
    if (method === "DELETE") {
      const id = url.searchParams.get("id")?.replace("eq.", "");
      const g = url.searchParams.get("grade")?.replace("eq.", ""), c = url.searchParams.get("class_no")?.replace("eq.", "");
      db.students = db.students.filter((s) => !(id ? s.id === id : String(s.grade) === g && String(s.class_no) === c));
      return reply([]);
    }
  }
  return reply([]);
}

// 학생 입장 서버 함수(student-join) 흉내: 설계의 응답 모양 그대로
const join = { level: "picture", mode: "auto", numbers: [], students: {}, failNumbers: false, calls: [] };
function joinFn(route, req) {
  const b = JSON.parse(req.postData() || "{}");
  join.calls.push(b);
  db.sentToServer.push("student-join " + JSON.stringify(b));
  const r = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
  const st = join.students[b.number];
  const pub = (s) => ({ id: s.id, grade: 3, class_no: 2, number: s.number, nickname: s.nickname, label: s.nickname ? `${s.number}번 · ${s.nickname}` : `${s.number}번` });
  const session = (s) => r({ ok: true, session_token: "T".repeat(43), expires_at: new Date(Date.now() + 1e6).toISOString(), student: pub(s), redirect: "/sample/?as=student&c=x" });
  switch (b.action) {
    case "info": return r({ ok: true, class_mode: join.mode, fixed: join.mode === "auto" ? { grade: 3, class_no: 2 } : null, app_name: "샘플", level: join.level, current: join.current ?? null });
    case "numbers":
      if (join.failNumbers) return r({ error: "network", message: "인터넷 연결을 확인해 주세요." }, 500);
      return r({ ok: true, numbers: join.numbers.map((n) => ({ number: n, ready: !!join.students[n]?.nickname })) });
    case "nicknames": return r({ ok: true, nicknames: ["노란펭귄", "용감한수달", "졸린판다", "멋진기린", "반짝별님", "푸른해달"] });
    case "start":
      if (st.locked) return r({ error: "locked", message: "잠겼어요" }, 423);
      if (!st.nickname || (join.level === "picture" && !st.secret)) return r({ ok: true, need: "setup", nickname: !st.nickname, picture: join.level === "picture" && !st.secret, nicknames: ["파란고래", "씩씩한토끼", "행복한오리", "똑똑한여우", "귀여운문어", "날쌘사슴"], student: pub(st) });
      if (join.level === "picture") return r({ ok: true, need: "picture", student: pub(st) });
      return session(st);
    case "setup":
      if (b.nickname) st.nickname = b.nickname;
      if (b.secret) st.secret = b.secret.join("-");
      return session(st);
    case "enter":
      if (st.locked) return r({ error: "locked" }, 423);
      if (b.secret.join("-") === st.secret) { st.fails = 0; return session(st); }
      st.fails = (st.fails || 0) + 1;
      if (st.fails >= 3) { st.locked = true; return r({ error: "locked", message: "잠겼어요" }, 423); }
      return r({ error: "wrong_secret", left: 3 - st.fails, message: `비밀 그림이 맞지 않아요. ${3 - st.fails}번 더 틀리면 잠겨요.` }, 403);
  }
  return r({ error: "bad_request" }, 400);
}

async function newPage(browser, { mobile = false, teacher = true } = {}) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|cdn\.sheetjs/, (r) => r.abort());
  await ctx.route(`${SB}/rest/v1/**`, rest);
  await ctx.route(`${SB}/auth/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.route(`${SB}/realtime/**`, (r) => r.abort());
  // 나중에 건 route 가 먼저 받는다: 일반 답을 먼저, student-join 을 나중에
  await ctx.route(`${SB}/functions/v1/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
  await ctx.route(`${SB}/functions/v1/student-join`, joinFn);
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
const rowsText = (page) => page.$$eval("[data-rows] tr", (trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent.trim()).join(" | ")));

/* ───────── 시험 ───────── */
const server = spawn(process.execPath, ["scripts/serve.mjs", "--port", String(PORT)], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch();
try {
  // 1. 교사 학생 명단: 빈 상태 → 붙여 넣기 → 실명은 이 컴퓨터에만
  {
    const { ctx, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/students.html`);
    await page.waitForSelector("[data-list-msg]:not([hidden]) .ss-empty", { timeout: 8000 }).catch(async (e) => { console.log(page.url(), errors, (await page.textContent("body")).slice(0, 300)); throw e; });
    ok("명단: 빈 상태", (await page.textContent("[data-list-msg]")).includes("이 반에는 학생이 없어요"));
    ok("명단: 실명 표 없음 안내", await page.isVisible("[data-roster-off]"));
    ok("명단: 담임 반(3학년 2반)으로 시작", (await page.textContent("[data-paste-class]")) === "3학년 2반");
    await shot(page, "01-명단-빈상태");
    await page.fill("#p-text", "번호\t이름\n1\t김민준\n2\t이서연\n3\n2\t중복\n40\t큰번호");
    ok("붙여 넣기: 미리보기", (await page.textContent("[data-paste-summary]")).includes("3명을 읽었어요"), await page.textContent("[data-paste-summary]"));
    ok("붙여 넣기: 오류 줄 표시", (await page.textContent("[data-paste-errors]")).includes("6행"));
    await page.click("[data-paste-go]");
    await page.waitForFunction(() => document.querySelectorAll("[data-rows] tr").length === 3);
    const rows = await rowsText(page);
    ok("등록: 표에 실명(이 컴퓨터)", rows[0].startsWith("1번 | 김민준") && rows[1].startsWith("2번 | 이서연") && rows[2].startsWith("3번 | —"), rows.join(" / "));
    ok("등록: 서버로 간 요청에 실명 없음", !db.sentToServer.some((s) => /김민준|이서연|%EA%B9%80/.test(s)));
    ok("등록: 서버에는 번호만", db.students.length === 3 && db.students.every((s) => !("name" in s)));
    ok("실명 표 있음 · 2명", (await page.textContent("[data-roster-on]")).includes("2명"));
    await shot(page, "02-명단-등록후");

    // 번호만 만들기
    await page.selectOption("#n-to", "5");
    await page.click("#nums-form button");
    await page.waitForFunction(() => document.querySelectorAll("[data-rows] tr").length === 5);
    ok("번호만 만들기(1~5번, 없는 것만)", db.students.length === 5);

    // 새로 고침해도 실명은 이 컴퓨터(IndexedDB)에 남는다
    await page.reload();
    await page.waitForFunction(() => document.querySelectorAll("[data-rows] tr").length === 5);
    ok("다시 열어도 실명 유지(IndexedDB)", (await rowsText(page))[0].includes("김민준"));

    // 백업 내보내기
    await page.click("[data-export]");
    await page.fill("#bk-pw", "우리반2026"); await page.fill("#bk-pw2", "다른비번");
    await page.click(".ss-modal__foot .ss-btn--main");
    ok("백업: 비밀번호 불일치 오류", (await page.textContent(".ss-modal .ss-alert--error")).includes("달라요"));
    await page.fill("#bk-pw2", "우리반2026");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click(".ss-modal__foot .ss-btn--main")]);
    const file = await dl.path();
    const text = readFileSync(file, "utf8");
    ok("백업: 파일 이름 .ssroster", dl.suggestedFilename().endsWith(".ssroster"), dl.suggestedFilename());
    ok("백업: 파일 안에 실명이 그대로 없음", !text.includes("김민준") && JSON.parse(text).kind === "ssroster");

    // 이 컴퓨터에서 지우기 → 이름표로
    await page.click("[data-roster-clear]");
    await page.click(".ss-modal__foot .ss-btn--danger");
    await page.waitForSelector("[data-roster-off]:not([hidden])");
    ok("지우기: 실명 칸 비움", (await rowsText(page))[0].startsWith("1번 | —"));

    // 불러오기: 틀린 비밀번호 → 오류, 맞으면 복원
    await page.setInputFiles("#import-file", file);
    await page.fill("#im-pw", "틀린비번");
    await page.click(".ss-modal__foot .ss-btn--main");
    await page.waitForSelector(".ss-modal .ss-alert--error:not([hidden])");
    ok("불러오기: 틀린 비밀번호 오류", (await page.textContent(".ss-modal .ss-alert--error")).includes("비밀번호가 맞지 않아요"));
    await page.fill("#im-pw", "우리반2026");
    await page.click(".ss-modal__foot .ss-btn--main");
    await page.waitForSelector("[data-roster-on]:not([hidden])");
    ok("불러오기: 실명 복원", (await rowsText(page))[1].startsWith("2번 | 이서연"));

    // 실명 고치기(이 컴퓨터만)
    await page.click('[data-edit]');
    await page.fill("[data-edit-input]", "김민준A");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("[data-rows] tr td:nth-child(2)").textContent === "김민준A");
    ok("실명 고치기: 서버로 안 감", !db.sentToServer.some((s) => s.includes("김민준A") || s.includes("%EA%B9%80%EB%AF%BC%EC%A4%80A")));

    // 별명·잠금 상태: 서버 쪽에서 학생이 정했다고 치고 새로 고침
    Object.assign(db.students[0], { nickname: "파란고래", has_secret: true, secret_fails: 3, locked_at: new Date().toISOString() });
    Object.assign(db.students[1], { nickname: "노란펭귄", has_secret: false });
    await page.click("[data-reload]");
    await page.waitForSelector("[data-unlock]");
    const r2 = await rowsText(page);
    ok("상태: 잠김·비밀 그림 아직·아직 안 들어옴", r2[0].includes("잠김") && r2[1].includes("비밀 그림 아직") && r2[2].includes("아직 안 들어옴"), r2.join(" / "));
    await shot(page, "03-명단-상태");
    await page.click("[data-unlock]");
    await page.waitForFunction(() => !document.querySelector("[data-unlock]"));
    ok("풀기: unlock_student 호출", db.rpcs.includes("unlock_student") && !db.students[0].locked_at);
    await page.click('[data-reset]');
    await page.click(".ss-modal__foot .ss-btn--main");
    await page.waitForFunction(() => document.querySelector("[data-rows] tr td:nth-child(3)").textContent === "—");
    ok("다시 정하기: reset_student 호출", db.rpcs.includes("reset_student") && !db.students[0].nickname);

    // 확인 방식 고르기
    await page.check('[name="verify"][value="none"]');
    await page.waitForFunction(() => true);
    await new Promise((r) => setTimeout(r, 300));
    ok("확인 방식: 교사 선택 저장", db.profile.student_verify === "none");

    // 학년 말 자동 삭제: 지난 학년(2026년 1월)에 넣은 실명은 다시 열 때 지워지고 안내가 뜬다
    await page.evaluate(([tid, oldId]) => new Promise((done) => {
      const r = indexedDB.open("ss-roster", 1);
      r.onsuccess = () => {
        const t = r.result.transaction("rosters", "readwrite"), st = t.objectStore("rosters"), g = st.get(tid);
        g.onsuccess = () => { const v = g.result; for (const e of v.entries) if (e.id === oldId) e.saved_at = "2026-01-20T09:00:00+09:00"; st.put(v, tid); };
        t.oncomplete = () => { r.result.close(); done(); };
      };
    }), [TEACHER, db.students[1].id]);
    await page.reload();
    await page.waitForSelector("[data-purged]:not([hidden])");
    const r3 = await rowsText(page);
    ok("학년 말: 지난 학년 실명만 지움", (await page.textContent("[data-purged]")).includes("1명") && r3[1].startsWith("2번 | —") && r3[0].startsWith("1번 | 김민준A"), r3.join(" / "));
    ok("학년 말: 12월에는 2월 안내 숨김", await page.isHidden("[data-year-end]"));
    // 교실 태블릿에 실명 넣기 QR: 이 반 실명만, 서버로 안 감
    const before = db.sentToServer.length;
    await page.click("[data-tablet-qr]");
    await page.waitForSelector(".ss-modal svg.ss-invite__qr--big");
    ok("태블릿 QR: 큰 QR·남은 시간·학교 태블릿 안내", (await page.textContent(".ss-modal")).includes("학교 태블릿으로만 촬영할 수 있습니다") && (await page.textContent(".ss-modal")).includes("남은 시간 9분") || (await page.textContent(".ss-modal")).includes("남은 시간 10분"));
    ok("태블릿 QR: 서버 요청 없음", db.sentToServer.length === before);
    await shot(page, "04-명단-태블릿QR");
    await page.click(".ss-modal__foot .ss-btn--main");
    ok("명단: 화면 오류 없음", errors.length === 0, errors.join("\n"));
    await ctx.close();
  }
  // 2. 휴대폰·오류 상태
  {
    const { ctx, page } = await newPage(browser, { mobile: true });
    await page.goto(`${BASE}/students.html`);
    await page.waitForFunction(() => document.querySelector("[data-shown]")?.textContent);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    ok("휴대폰(390px): 가로로 넘치지 않음", wide);
    await shot(page, "04-명단-휴대폰");
    db.failStudents = true;
    await page.reload();
    await page.waitForSelector("[data-list-msg]:not([hidden]) .ss-alert--error");
    ok("명단: 오류 상태 + 다시 시도", (await page.textContent("[data-list-msg]")).includes("다시 시도"));
    await shot(page, "05-명단-오류");
    db.failStudents = false;
    await ctx.close();
  }

  // 3. 학생 입장 (나): 처음 정하기
  {
    join.numbers = [1, 2, 3, 7]; join.students = { 7: { id: "s7", number: 7 }, 1: { id: "s1", number: 1, nickname: "파란고래", secret: "0-1" }, 2: { id: "s2", number: 2 }, 3: { id: "s3", number: 3 } };
    const { ctx, page, errors } = await newPage(browser, { mobile: true, teacher: false });
    await page.goto(`${BASE}/join.html#c=ABCDEF`);
    await page.waitForSelector('[data-view="number"]:not([hidden]) .ss-stu__num', { timeout: 8000 }).catch(async (e) => { console.log(page.url(), errors, (await page.textContent("body")).replace(/\s+/g, " ").slice(0, 400)); throw e; });
    ok("입장: 담임 반이면 번호 화면 바로", (await page.textContent("[data-number-class]")) === "3학년 2반");
    const nums = await page.$$eval(".ss-stu__num", (bs) => bs.map((b) => [b.textContent, b.disabled]));
    ok("번호: 명단에 있는 번호만 누를 수 있음", nums.find((n) => n[0] === "7")[1] === false && nums.find((n) => n[0] === "5")[1] === true);
    const big = await page.$eval(".ss-stu__num", (b) => { const r = b.getBoundingClientRect(); return [r.height, parseFloat(getComputedStyle(b).fontSize)]; });
    ok("번호 단추: 터치 52px 이상·글자 20px 이상", big[0] >= 52 && big[1] >= 20, big.join(","));
    await shot(page, "10-학생-번호");
    await page.click('[data-number="7"]');
    await page.waitForSelector('[data-view="nick"]:not([hidden])');
    ok("처음: 별명 6개 제안", (await page.$$("[data-nick]")).length === 6);
    ok("처음: 이름 입력 칸 없음", (await page.$$('input[type="text"], #s-name')).length === 0);
    await page.click("[data-more-nicks]");
    await page.waitForFunction(() => document.querySelector("[data-nick]")?.textContent === "노란펭귄");
    ok("다른 별명 보기", true);
    await page.click('[data-nick="용감한수달"]');
    await shot(page, "11-학생-별명");
    await page.click("[data-nick-next]");
    await page.waitForSelector('[data-view="pic"]:not([hidden])');
    ok("비밀 그림 12개", (await page.$$("[data-pic]")).length === 12);
    const pic = await page.$eval(".ss-stu__pic", (b) => b.getBoundingClientRect().height);
    ok("그림 단추 52px 이상", pic >= 52, String(pic));
    await shot(page, "12-학생-비밀그림");
    await page.click('[data-pic="3"]'); await page.click('[data-pic="8"]');
    await page.waitForFunction(() => document.querySelector("[data-pic-title]").textContent.includes("한 번 더"));
    await page.click('[data-pic="8"]'); await page.click('[data-pic="3"]');      // 순서가 다르면
    await page.waitForSelector('[data-view="pic"] [data-error]:not([hidden])');
    ok("확인: 순서가 다르면 다시", (await page.textContent('[data-view="pic"] [data-error]')).includes("달라요"));
    await page.click('[data-pic="3"]'); await page.click('[data-pic="8"]');
    await page.waitForFunction(() => document.querySelector("[data-pic-title]").textContent.includes("한 번 더"));
    await page.click('[data-pic="3"]'); await page.click('[data-pic="8"]');
    await page.waitForURL(/\/sample\/\?as=student/);
    const setupCall = join.calls.find((c) => c.action === "setup");
    ok("정하기: 별명·그림 순서가 서버로", setupCall.nickname === "용감한수달" && setupCall.secret.join("-") === "3-8");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("hub:student")));
    ok("이 기기 저장: 실명 없이 번호·별명", saved.number === 7 && saved.nickname === "용감한수달" && !("name" in saved));
    ok("학생 입장: 화면 오류 없음", errors.length === 0, errors.join("\n"));
    await ctx.close();
  }
  // 4. (나) 다음부터: 틀리면 남은 횟수, 3번이면 잠김
  {
    const { ctx, page } = await newPage(browser, { mobile: true, teacher: false });
    await page.goto(`${BASE}/join.html#c=ABCDEF`);
    await page.click('[data-number="1"]');
    await page.waitForSelector('[data-view="pic"]:not([hidden])');
    ok("다음부터: 바로 비밀 그림", (await page.textContent("[data-pic-title]")).includes("순서대로 눌러요"));
    for (let i = 0; i < 2; i++) { await page.click('[data-pic="5"]'); await page.click('[data-pic="6"]'); await page.waitForFunction((n) => document.querySelector('[data-view="pic"] [data-error]').textContent.includes(`${n}번 더`), 2 - i); }
    ok("틀리면 남은 횟수 안내", (await page.textContent('[data-view="pic"] [data-error]')).includes("1번 더"));
    await shot(page, "13-학생-틀림");
    await page.click('[data-pic="5"]'); await page.click('[data-pic="6"]');
    await page.waitForSelector('[data-view="locked"]:not([hidden])');
    ok("3번 틀리면 잠김 화면", true);
    await shot(page, "14-학생-잠김");
    await ctx.close();
  }
  // 5. (다) 확인 없음: 번호만 / 수동 반 / 빈·오류 상태
  {
    join.level = "none"; join.mode = "manual";
    const { ctx, page } = await newPage(browser, { mobile: true, teacher: false });
    await page.goto(`${BASE}/join.html#c=ABCDEF`);
    await page.waitForSelector('[data-view="class-pick"]:not([hidden])');
    ok("수동 반: 학년·반 고르기", true);
    await page.selectOption("#s-grade", "3"); await page.selectOption("#s-class", "2");
    await page.click("#class-form button");
    await page.waitForSelector('[data-number="2"]');
    await page.click('[data-number="2"]');
    await page.waitForSelector('[data-view="nick"]:not([hidden])');
    await page.click('[data-nick="파란고래"]'); await page.click("[data-nick-next]");
    await page.waitForURL(/\/sample\//);
    ok("(다): 별명만 정하고 비밀 그림 없이 입장", !join.calls.filter((c) => c.action === "setup").at(-1).secret);
    await page.goto(`${BASE}/join.html#c=ABCDEF`);
    await page.click("#class-form button");
    await page.click('[data-number="3"]');
    join.students[3].nickname = "졸린판다";
    await ctx.close();
    const p2 = await newPage(browser, { mobile: true, teacher: false });
    await p2.page.goto(`${BASE}/join.html#c=ABCDEF`);
    await p2.page.click("#class-form button");
    await p2.page.click('[data-number="3"]');
    await p2.page.waitForURL(/\/sample\//);
    ok("(다): 정한 학생은 번호만 누르면 입장", true);
    join.numbers = [];
    await p2.page.goto(`${BASE}/join.html#c=ABCDEF`);
    await p2.page.click("#class-form button");
    await p2.page.waitForSelector('[data-numbers] .ss-empty');
    ok("번호: 빈 상태", (await p2.page.textContent("[data-numbers]")).includes("아직 번호가 없어요"));
    join.failNumbers = true;
    await p2.page.click("[data-back-class]"); await p2.page.click("#class-form button");
    await p2.page.waitForSelector('[data-numbers] .ss-errbox');
    ok("번호: 오류 상태 + 다시 시도", (await p2.page.textContent("[data-numbers]")).includes("다시 시도"));
    await shot(p2.page, "15-학생-번호-오류");
    await p2.ctx.close();
  }
  // 6. 교실 태블릿: QR 로 실명 넣기 → 입장 확인 화면에 실명 → 지우기
  {
    const { ctx, page, errors } = await newPage(browser, { mobile: true, teacher: false });
    const text = encodeTabletPayload({ grade: 3, class_no: 2, rows: [[1, "김민준"], [2, "이서연"]] });
    await page.goto(`${BASE}/roster-in.html#${text}`);
    await page.waitForSelector('[data-view="done"]:not([hidden])');
    ok("태블릿: 실명 2명 넣음", (await page.textContent("[data-done-title]")).includes("실명 2명"));
    ok("태블릿: 주소에서 명단 지움", !page.url().includes("#"));
    await shot(page, "20-태블릿-넣기");
    join.level = "picture"; join.mode = "auto"; join.numbers = [1, 2]; join.students = { 1: { id: "s1", number: 1, nickname: "파란고래", secret: "0-1" } };
    join.current = { id: "s1", grade: 3, class_no: 2, number: 1, nickname: "파란고래", label: "1번 · 파란고래", can_resume: false };
    await page.goto(`${BASE}/join.html#c=ABCDEF`);
    await page.waitForSelector('[data-view="confirm"]:not([hidden])');
    ok("태블릿: 입장 확인 화면에 실명", (await page.textContent("[data-prev-label]")) === "김민준");
    join.current = null;
    await page.goto(`${BASE}/roster-in.html#R2*3*2*1*1:0G035O5Q8`);
    await page.waitForSelector('[data-view="fail"]:not([hidden])');
    ok("태블릿: 시간 지난 QR", (await page.textContent("[data-fail-title]")).includes("지났어요"));
    await page.goto(`${BASE}/roster-in.html`);
    await page.waitForSelector('[data-view="status"]:not([hidden])');
    ok("태블릿: 상태 보기", (await page.textContent("[data-status-text]")).includes("3학년 2반 2명"));
    await page.click("[data-clear]");
    await page.click(".ss-modal__foot .ss-btn--danger");
    await page.waitForFunction(() => document.querySelector("[data-status-text]").textContent.includes("실명 표가 없어요"));
    ok("태블릿: 실명 지우기", true);
    ok("태블릿: 화면 오류 없음", errors.length === 0, errors.join("\n"));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
