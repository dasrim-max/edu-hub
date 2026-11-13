// 교사 인증에 쓰는 메일 주소 검사. Deno·Node 어디서나 도는 순수 함수만 둔다.
// 기본은 모든 도메인(개인 메일 포함) 허용. 서버 비밀 ALLOWED_EMAIL_DOMAINS를 설정하면 그 목록만 허용한다(다시 엄격하게 되돌릴 때 사용).
// SCHOOL_DOMAINS는 제한용이 아니라 verified_by 기록(학교/공무원 메일 vs 개인 메일 구분)에만 쓴다.
export const SCHOOL_DOMAINS = ["goedu.kr", "gge.goe.go.kr", "korea.kr"];

export type EmailCheck =
  | { ok: true; email: string }
  | { ok: false; reason: "format" | "domain" | "plus" };

export function checkTeacherEmail(raw: string, allowed: string[] | null = null): EmailCheck {
  const e = String(raw ?? "").trim().toLowerCase();
  if (e.length === 0 || e.length > 254) return { ok: false, reason: "format" };
  const parts = e.split("@");
  if (parts.length !== 2) return { ok: false, reason: "format" };
  const [local, domain] = parts;
  if (local.includes("+")) return { ok: false, reason: "plus" };            // 별칭 주소로 한 주소 = 한 계정 규칙을 피하지 못하게 한다
  if (!/^[a-z0-9._-]{1,64}$/.test(local) || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return { ok: false, reason: "format" };
  }
  // 도메인 형식: 점으로 구분된 영문·숫자·하이픈 라벨 2개 이상 (끝 점, 빈 라벨, 유니코드 위장 차단)
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain)) return { ok: false, reason: "format" };
  // 허용 목록이 설정된 경우에만: @ 뒤 전체가 목록과 정확히 같아야 한다 (evil-goedu.kr, goedu.kr.attacker.com 차단)
  if (allowed && !allowed.includes(domain)) return { ok: false, reason: "domain" };
  return { ok: true, email: e };
}

// 설정이 비어 있으면 null = 제한 없음
export function parseAllowedDomains(env: string | undefined): string[] | null {
  const list = (env ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.length ? list : null;
}

// 감사용 기록값: 'korea_code' | 'goedu_code' | 'email_code'(개인 메일 등)
export function verifiedByFor(email: string): "korea_code" | "goedu_code" | "email_code" {
  const d = email.toLowerCase().split("@")[1] ?? "";
  if (d === "korea.kr") return "korea_code";
  if (d === "goedu.kr" || d === "gge.goe.go.kr") return "goedu_code";
  return "email_code";
}
