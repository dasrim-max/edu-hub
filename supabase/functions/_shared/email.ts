// 교사 인증에 쓰는 메일 주소 검사. Deno·Node 어디서나 도는 순수 함수만 둔다.
//
// 메일은 세 종류로 나눈다(MailKind):
//   official  공무원·학교 메일 — 교육청 goedu.kr, 공무원 korea.kr, 정부·공공기관 *.go.kr (gge.goe.go.kr, sen.go.kr 등)
//   google    구글 메일 — gmail.com, googlemail.com
//   general   그 밖의 일반 메일 (naver.com, daum.net, 개인 도메인 등)
// 기본은 공무원·학교 메일(official)만 인증에 쓸 수 있다(DEFAULT_MAIL_KINDS). 구글·일반 메일은 관리자 화면("교사 인증 메일")에서 허용해야 쓸 수 있다.
// 관리자 화면에 저장한 값이 없으면 서버 비밀 ENABLED_MAIL_KINDS(쉼표 구분, 예: "official,google")를 따르고, 그것도 없으면 기본(official)이다.
// "official" 판정은 엄격하다: "*.go.kr" 항목은 .go.kr 로 끝나고 앞에 라벨이 하나 이상 있는 도메인과 맞고(go.kr 자체, xgo.kr, go.kr.evil.com 은 official 이 아님),
// evil-goedu.kr·goedu.kr.attacker.com 같은 위장 주소는 official 이 아니라 general 로 분류된다.
// 서버 비밀 ALLOWED_EMAIL_DOMAINS(쉼표 구분, "*." 접두 허용)를 설정하면 official 목록을 바꿀 수 있다.
export const DEFAULT_ALLOWED_DOMAINS = ["goedu.kr", "korea.kr", "*.go.kr"];

export type MailKind = "official" | "google" | "general";
export const ALL_MAIL_KINDS: MailKind[] = ["official", "google", "general"];
/** 기본으로 켜진 종류: 공무원·학교 메일만. 구글·일반 메일은 관리자가 허용해야 한다 */
export const DEFAULT_MAIL_KINDS: MailKind[] = ["official"];
export const GOOGLE_DOMAINS = ["gmail.com", "googlemail.com"];

export function domainAllowed(domain: string, allowed: string[]): boolean {
  return allowed.some((rule) =>
    rule.startsWith("*.") ? domain.endsWith(rule.slice(1)) && domain.length > rule.length - 1 : domain === rule
  );
}

/** 메일 도메인의 종류. official 은 allowed(공무원·학교 도메인 목록)와 맞을 때만, google 은 gmail.com·googlemail.com, 나머지는 general */
export function mailKindOf(domain: string, allowed: string[] = DEFAULT_ALLOWED_DOMAINS): MailKind {
  const d = domain.toLowerCase();
  if (domainAllowed(d, allowed)) return "official";
  if (GOOGLE_DOMAINS.includes(d)) return "google";
  return "general";
}

export type EmailCheck =
  | { ok: true; email: string; kind: MailKind }
  | { ok: false; reason: "format" | "plus" }
  | { ok: false; reason: "kind"; kind: MailKind }; // 이 종류의 메일은 지금 인증에 쓸 수 없음(켜져 있지 않음)

export function checkTeacherEmail(raw: string, allowed: string[] = DEFAULT_ALLOWED_DOMAINS, kinds: MailKind[] = DEFAULT_MAIL_KINDS): EmailCheck {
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
  // @ 뒤 전체로 종류를 정하고, 켜져 있는 종류만 허용한다
  const kind = mailKindOf(domain, allowed);
  if (!kinds.includes(kind)) return { ok: false, reason: "kind", kind };
  // 구글 메일은 점(.)과 googlemail.com 이 같은 편지함이므로 하나로 맞춘다(한 주소 = 한 계정 규칙을 점으로 피하지 못하게)
  if (kind === "google") return { ok: true, email: `${local.replaceAll(".", "")}@gmail.com`, kind };
  return { ok: true, email: e, kind };
}

/** 서버 비밀 ENABLED_MAIL_KINDS(쉼표 구분)를 읽는다. 비었거나 알 수 없는 값뿐이면 기본(공무원·학교 메일만) */
export function parseEnabledKinds(env: string | undefined): MailKind[] {
  const list = (env ?? "").split(",").map((v) => v.trim().toLowerCase()).filter((v): v is MailKind => (ALL_MAIL_KINDS as string[]).includes(v));
  return list.length ? [...new Set(list)] : DEFAULT_MAIL_KINDS;
}

/**
 * 지금 켜진 메일 종류. 우선순위: ① 관리자 화면에서 저장한 값(DB portal_settings.teacher_mail_kinds) ② 서버 비밀 ENABLED_MAIL_KINDS ③ 기본(공무원·학교 메일만).
 * 관리자 설정(①)에서는 공무원·학교 메일(official)을 끌 수 없다(모두 막혀 아무도 인증하지 못하는 일을 막으려고 항상 포함).
 */
export function resolveEnabledKinds(dbValue: string | null | undefined, envValue: string | undefined): MailKind[] {
  if (typeof dbValue === "string" && dbValue.trim() !== "") {
    const kinds = parseEnabledKinds(dbValue);
    return kinds.includes("official") ? kinds : ["official", ...kinds];
  }
  return parseEnabledKinds(envValue);
}

/** 메일을 거절할 때 학생이 아닌 교사에게 보여 줄 안내(켜져 있는 종류에 맞춘 문구) */
export function kindsHint(kinds: MailKind[]): string {
  const names = [kinds.includes("official") && "공무원·학교 메일(@goedu.kr, @korea.kr, @○○.go.kr)", kinds.includes("google") && "구글 메일(Gmail)", kinds.includes("general") && "일반 메일"].filter(Boolean);
  return names.length === 3 ? "공무원·학교 메일, 구글 메일, 일반 메일 모두 쓸 수 있습니다." : `${names.join(", ")}로만 인증할 수 있습니다.`;
}

export function parseAllowedDomains(env: string | undefined): string[] {
  const list = (env ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.length ? list : DEFAULT_ALLOWED_DOMAINS;
}

// 감사용 기록값: 'korea_code'(korea.kr) | 'goedu_code'(goedu.kr) | 'gokr_code'(그 밖의 *.go.kr) | 'google_code'(gmail.com·googlemail.com) | 'email_code'(그 외 일반 메일)
// DB 함수 complete_teacher_verification 도 같은 기준으로 기록한다(supabase/migrations/20261203090000_google_code_verified_by.sql).
export function verifiedByFor(email: string): "korea_code" | "goedu_code" | "gokr_code" | "google_code" | "email_code" {
  const d = email.toLowerCase().split("@")[1] ?? "";
  if (d === "korea.kr") return "korea_code";
  if (d === "goedu.kr") return "goedu_code";
  if (d.endsWith(".go.kr")) return "gokr_code";
  if (GOOGLE_DOMAINS.includes(d)) return "google_code";
  return "email_code";
}
