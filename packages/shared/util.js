// 브라우저·Node 어디서나 도는 순수 함수(시험 가능). DOM과 네트워크를 쓰지 않는다.

/** 사이트 안 경로인지 검사한다. "//evil.com", "/\evil.com", 공백·제어문자, "https://..." 는 모두 거부 */
export function isSafeRelativePath(p) {
  return typeof p === "string" && p.length <= 500 && /^\/(?![\/\\])[^\s\u0000-\u001f]*$/.test(p);
}

/** 로그인 뒤 돌아갈 주소(next)를 사이트 안 경로로만 허용한다(열린 리다이렉트 방지) */
export function sanitizeNext(next, fallback = "/") {
  return isSafeRelativePath(next) ? next : fallback;
}

/** 학생 입장 링크. 토큰은 서버가 만든 추측 불가 값이며, 서버·접속 기록·Referer에 남지 않도록 # 뒤에 둔다 */
export function studentLink(origin, token) {
  return `${origin}/join.html#t=${encodeURIComponent(token)}`;
}

/** 이름 정규화: 유니코드 NFC, 앞뒤 공백 제거, 연속 공백은 하나로 (서버 입장 비교와 같은 규칙) */
export function normName(s) {
  return String(s ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
}

/** CSV 글을 행 배열로. 큰따옴표·쉼표·줄바꿈·BOM 처리 */
export function parseCsv(text) {
  const t = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const leadInt = (v) => { const m = /^\s*(\d{1,2})/.exec(String(v ?? "")); return m ? Number(m[1]) : NaN; };

/**
 * 명단 행(배열의 배열)을 학생 목록으로. 처음 5행 안에서 "학년·반·이름" 머리글을 찾는다.
 * 반환: { students:[{grade,class_no,name}], errors:[{line,reason}], duplicates }
 */
export function rosterFromRows(rows, { maxRows = 1000 } = {}) {
  const out = { students: [], errors: [], duplicates: 0 };
  const norm = (v) => String(v ?? "").replace(/\s/g, "");
  let head = -1, gi = -1, ci = -1, ni = -1;
  for (let r = 0; r < Math.min(5, rows.length); r++) {
    const cells = rows[r].map(norm);
    const g = cells.indexOf("학년"), c = cells.indexOf("반"), n = cells.indexOf("이름");
    if (g >= 0 && c >= 0 && n >= 0) { head = r; gi = g; ci = c; ni = n; break; }
  }
  if (head < 0) { out.errors.push({ line: 1, reason: "첫 줄에 학년·반·이름 머리글이 필요합니다(양식을 내려받아 쓰세요)" }); return out; }
  const seen = new Set();
  for (let r = head + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    if (row.every((v) => String(v ?? "").trim() === "")) continue;
    const line = r + 1;
    if (out.students.length + out.errors.length >= maxRows) { out.errors.push({ line, reason: `한 번에 ${maxRows}행까지 올릴 수 있습니다` }); break; }
    const grade = leadInt(row[gi]), class_no = leadInt(row[ci]), name = normName(row[ni]);
    if (!(grade >= 1 && grade <= 6)) { out.errors.push({ line, reason: "학년은 1~6" }); continue; }
    if (!(class_no >= 1 && class_no <= 30)) { out.errors.push({ line, reason: "반은 1~30" }); continue; }
    if (name.length < 1 || name.length > 50) { out.errors.push({ line, reason: "이름은 1~50자" }); continue; }
    const k = `${grade}|${class_no}|${name}`;
    if (seen.has(k)) { out.duplicates++; continue; }
    seen.add(k);
    out.students.push({ grade, class_no, name });
  }
  return out;
}

/** 참여 코드 입력 정리(소문자·공백·하이픈 허용) */
export function normJoinCode(c) {
  const v = String(c ?? "").toUpperCase().replace(/[\s-]/g, "");
  return /^[A-HJ-NP-Z2-9]{6}$/.test(v) ? v : null;
}

export const isUuid = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const isSlug = (v) => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v);

/** 로그인 세션과 profiles 행으로 상태를 정한다 */
export function classifyState(session, profile) {
  if (!session) return "signed_out";
  if (!profile) return "no_profile";
  if (profile.teacher_status === "suspended") return "suspended";
  if (profile.teacher_status === "verified") return "verified";
  return "unverified";
}

/** 유휴 시간(ms)으로 자동 로그아웃 단계를 정한다: "active" | "warn" | "expired" */
export function idlePhase(idleMs, timeoutMs, warnMs) {
  if (idleMs >= timeoutMs) return "expired";
  if (idleMs >= timeoutMs - warnMs) return "warn";
  return "active";
}

export function validateActivity({ appSlug, contentId, title, url }) {
  if (!isSlug(appSlug)) return "appSlug 형식 오류";
  if (!isUuid(contentId)) return "contentId 형식 오류";
  const t = String(title ?? "").trim();
  if (t.length < 1 || t.length > 100) return "title은 1~100자";
  if (!isSafeRelativePath(url)) return "url은 사이트 안 경로여야 함";
  return null;
}

/** 앱 버전 배지 글자: "1.0" → "v1.0", "v2.1" 그대로. 비었거나 이상하면 "" (배지를 그리지 않음) */
export function versionLabel(v) {
  const t = String(v ?? "").trim();
  if (!/^v?\d+(\.\d+){0,2}([-+][0-9a-z.]{1,12})?$/i.test(t)) return "";
  return /^v/i.test(t) ? "v" + t.slice(1) : "v" + t;
}

/** 앱 이름표의 "앱 첫 화면" 링크 주소. appHome 은 앱 기준 상대 주소(예: "./")나 사이트 안 경로.
 *  같은 사이트만 허용하고, 지금 주소의 launch=hub·flow= 를 이어 붙여 이름표·수업 흐름 위젯이 유지되게 한다. 이상하면 null */
export function appHomeHref(appHome, current) {
  if (typeof appHome !== "string" || !appHome.trim() || /[\s\\]/.test(appHome.trim()) || /^[a-z][a-z0-9+.-]*:/i.test(appHome.trim()) || appHome.trim().startsWith("//")) return null;
  let cur, u;
  try { cur = new URL(current); u = new URL(appHome.trim(), cur); } catch { return null; }
  if (u.origin !== cur.origin) return null;
  for (const k of ["launch", "flow"]) if (cur.searchParams.has(k) && !u.searchParams.has(k)) u.searchParams.set(k, cur.searchParams.get(k));
  return u.pathname + u.search + u.hash;
}

/**
 * 학생용 서버 함수의 응답(studentCall 의 { status, data })을 해석한다(me.call 이 쓴다).
 *  성공: { ok: true, data }
 *  실패: { ok: false, error: { code, status, message }, expired }  — expired 면 입장 시간이 끝난 것(자동 로그아웃)
 * message 는 서버가 준 한국어 문구, 없으면 상태에 맞는 기본 문구("무엇이 문제 + 어떻게 하면 되는지").
 */
export function interpretStudentResponse({ status, data } = {}) {
  const d = data && typeof data === "object" ? data : {};
  if (status >= 200 && status < 300 && !d.error) return { ok: true, data: d };
  const code = typeof d.error === "string" ? d.error : status === 0 ? "network" : status === 401 ? "session_expired" : "failed";
  const fallback = status === 0 || code === "network" ? "인터넷 연결을 확인해 주세요."
    : status === 401 ? "입장 시간이 끝났어요. 다시 들어와 주세요."
    : status === 403 ? "이 활동은 지금 참여할 수 없어요. 선생님께 확인해 주세요."
    : "처리하지 못했어요. 잠시 뒤에 다시 해 주세요.";
  const message = typeof d.message === "string" && d.message.trim() ? d.message : fallback;
  return { ok: false, error: { code, status: status || 0, message }, expired: status === 401 };
}

/** 학생 화면 주소(?as=student&c=…)에서 콘텐츠 번호. 없거나 형식이 틀리면 앱 첫 화면 번호 */
export function studentContentId(search, entryId) {
  const c = new URLSearchParams(search || "").get("c");
  return isUuid(c) ? c.toLowerCase() : entryId;
}

/**
 * 앱 입구에서 누구로 열렸는지: "student"(?as=student) | "teacher"(쌤허브가 띄운 창: launch=hub·flow=) | "guest"(그 밖의 주소, 앱이 허용할 때만)
 * 앱이 로그인 없는 단독 실행을 허용하지 않으면 그 밖의 주소는 "teacher"(로그인 화면으로 보냄).
 */
export function detectRole(search, { guest = false, launchedFromHub = false } = {}) {
  const q = new URLSearchParams(search || "");
  if (q.get("as") === "student") return "student";
  if (launchedFromHub || q.get("launch") === "hub" || q.has("flow")) return "teacher";
  return guest ? "guest" : "teacher";
}

/** 고르기 화면에서 할 일: 항목이 없으면 "empty", 하나면 "open"(바로 열기), 여럿이면 "list" */
export function pickPlan(items, { autoOpen = true } = {}) {
  const n = Array.isArray(items) ? items.length : 0;
  if (n === 0) return "empty";
  return n === 1 && autoOpen ? "open" : "list";
}

/** 켜진 교사 인증 메일 종류('official,google,general' 의 부분 목록 글, 서버 portal_settings 값)에 맞춘 안내. 값이 없으면 "" (화면은 기본 문구를 그대로 둠) */
export function mailKindsHint(value) {
  const set = new Set(String(value ?? "").split(",").map((v) => v.trim().toLowerCase()).filter((v) => ["official", "google", "general"].includes(v)));
  if (set.size === 0) return "";
  set.add("official");   // 공무원·학교 메일은 항상 가능
  if (set.size === 3) return "공무원·학교 메일, 구글 메일, 일반 메일 모두 쓸 수 있어요.";
  const names = [set.has("official") && "공무원·학교 메일(@goedu.kr, @korea.kr, @○○.go.kr)", set.has("google") && "구글 메일(Gmail)", set.has("general") && "일반 메일"].filter(Boolean);
  return `${names.join(", ")}로만 인증할 수 있어요.`;
}

/**
 * 교사의 개인정보 수집·이용 동의 상태. row = profiles 의 { privacy_version, privacy_agreed_at } (읽지 못했으면 null)
 *  "off"    : 동의 기록 기능이 아직 없음(DB 변경 전) → 막지 않는다
 *  "ok"     : 지금 판(version)에 동의함
 *  "needed" : 동의한 적이 없거나 처리방침이 바뀌어 다시 동의해야 함
 */
export function privacyState(row, version) {
  if (!row || typeof row !== "object") return "off";
  return row.privacy_version === version && row.privacy_agreed_at ? "ok" : "needed";
}

/** 개인정보 처리방침 판 형식(시행일 YYYY-MM-DD) */
export const isPrivacyVersion = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/* ───────── 학생 가명 방식(docs/학생-가명-설계.md) ───────── */

/** 학생 이름표: "7번 · 파란고래", 별명 전이면 "7번". 서버(_shared/pseudonym.ts studentLabel)와 같은 규칙 */
export function studentLabel(s) {
  if (!s || !s.number) return "학생";
  return s.nickname ? `${s.number}번 · ${s.nickname}` : `${s.number}번`;
}
/** 학생 화면의 목록·순위에서 자기 줄은 "★ 나", 나머지는 이름표 */
export function labelFor(s, me) {
  return me && s && s.id && s.id === me.id ? "★ 나" : studentLabel(s);
}

/**
 * "번호, 이름" 명단(엑셀에서 두 열을 복사해 붙여 넣은 글, CSV, 엑셀 행) → [{ number, name }].
 * 칸은 탭·쉼표로 나뉜다. 첫 줄이 "번호 이름" 머리글이면 건너뛴다. 이름이 없으면 번호만(실명 표는 나중에).
 * 반환: { rows:[{number,name}], errors:[{line,reason}], duplicates }
 */
export function parseNumberRoster(input, { maxRows = 30 } = {}) {
  const lines = Array.isArray(input) ? input : String(input ?? "").replace(/^﻿/, "").split(/\r\n|\r|\n/).map((l) => l.split(/\t|,/));
  const out = { rows: [], errors: [], duplicates: 0 };
  const seen = new Set();
  lines.forEach((cells, i) => {
    const line = i + 1;
    const c = (cells || []).map((v) => normName(v));
    if (c.every((v) => v === "")) return;
    if (i === 0 && /번호/.test(c[0] || "") && !/^\d/.test(c[0])) return;      // 머리글
    const m = /^(\d{1,2})\s*번?$/.exec(c[0] || "");
    if (!m) { out.errors.push({ line, reason: "첫 칸은 번호(1~30)" }); return; }
    const number = Number(m[1]);
    if (number < 1 || number > 30) { out.errors.push({ line, reason: "번호는 1~30" }); return; }
    const name = c.slice(1).find((v) => v !== "") || "";
    if (name.length > 50) { out.errors.push({ line, reason: "이름은 50자까지" }); return; }
    if (seen.has(number)) { out.duplicates++; return; }
    seen.add(number);
    if (out.rows.length >= maxRows) { out.errors.push({ line, reason: `한 반은 ${maxRows}명까지` }); return; }
    out.rows.push({ number, name });
  });
  out.rows.sort((a, b) => a.number - b.number);
  return out;
}
