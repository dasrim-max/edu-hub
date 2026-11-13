// 교사 인증에 쓰는 학교 메일 주소 검사. Deno·Node 어디서나 도는 순수 함수만 둔다.
// 허용 도메인은 이 파일 한 곳(또는 서버 비밀 ALLOWED_EMAIL_DOMAINS)에서만 관리한다.
export const DEFAULT_ALLOWED_DOMAINS = ["goedu.kr", "gge.goe.go.kr", "korea.kr"];

export type EmailCheck =
  | { ok: true; email: string }
  | { ok: false; reason: "format" | "domain" | "plus" };

export function checkTeacherEmail(raw: string, allowed: string[] = DEFAULT_ALLOWED_DOMAINS): EmailCheck {
  const e = String(raw ?? "").trim().toLowerCase();
  if (e.length === 0 || e.length > 254) return { ok: false, reason: "format" };
  const parts = e.split("@");
  if (parts.length !== 2) return { ok: false, reason: "format" };
  const [local, domain] = parts;
  if (local.includes("+")) return { ok: false, reason: "plus" };            // 별칭 주소로 한 주소 = 한 계정 규칙을 피하지 못하게 한다
  if (!/^[a-z0-9._-]{1,64}$/.test(local) || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return { ok: false, reason: "format" };
  }
  // 도메인은 @ 뒤 전체가 허용 목록과 정확히 같아야 한다 (evil-goedu.kr, goedu.kr.attacker.com, x.gge.goe.go.kr 차단)
  if (!allowed.includes(domain)) return { ok: false, reason: "domain" };
  return { ok: true, email: e };
}

export function parseAllowedDomains(env: string | undefined): string[] {
  const list = (env ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.length ? list : DEFAULT_ALLOWED_DOMAINS;
}
