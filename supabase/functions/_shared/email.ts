// 교사 인증에 쓰는 메일 주소 검사. Deno·Node 어디서나 도는 순수 함수만 둔다.
// 기본 허용: 교육청 goedu.kr, 공무원 korea.kr, 정부·공공기관 *.go.kr (교육청 gge.goe.go.kr, sen.go.kr 등).
// "*.go.kr" 항목은 .go.kr 로 끝나고 앞에 라벨이 하나 이상 있는 도메인과 맞는다(go.kr 자체, xgo.kr, go.kr.evil.com 은 불가).
// 서버 비밀 ALLOWED_EMAIL_DOMAINS(쉼표 구분, "*." 접두 허용)를 설정하면 그 목록으로 바꿀 수 있다.
export const DEFAULT_ALLOWED_DOMAINS = ["goedu.kr", "korea.kr", "*.go.kr"];

export function domainAllowed(domain: string, allowed: string[]): boolean {
  return allowed.some((rule) =>
    rule.startsWith("*.") ? domain.endsWith(rule.slice(1)) && domain.length > rule.length - 1 : domain === rule
  );
}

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
  // 도메인 형식: 점으로 구분된 영문·숫자·하이픈 라벨 2개 이상 (끝 점, 빈 라벨, 유니코드 위장 차단)
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain)) return { ok: false, reason: "format" };
  // @ 뒤 전체가 허용 규칙과 맞아야 한다 (evil-goedu.kr, goedu.kr.attacker.com, korea.kr.evil.com 차단)
  if (!domainAllowed(domain, allowed)) return { ok: false, reason: "domain" };
  return { ok: true, email: e };
}

export function parseAllowedDomains(env: string | undefined): string[] {
  const list = (env ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.length ? list : DEFAULT_ALLOWED_DOMAINS;
}

// 감사용 기록값: 'korea_code'(korea.kr) | 'goedu_code'(goedu.kr) | 'gokr_code'(그 밖의 *.go.kr) | 'email_code'(허용 목록을 넓힌 경우의 그 외)
export function verifiedByFor(email: string): "korea_code" | "goedu_code" | "gokr_code" | "email_code" {
  const d = email.toLowerCase().split("@")[1] ?? "";
  if (d === "korea.kr") return "korea_code";
  if (d === "goedu.kr") return "goedu_code";
  if (d.endsWith(".go.kr")) return "gokr_code";
  return "email_code";
}
