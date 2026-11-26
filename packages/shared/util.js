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
