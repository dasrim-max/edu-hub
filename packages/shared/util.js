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
  return `${origin}/#join=${encodeURIComponent(token)}`;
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
