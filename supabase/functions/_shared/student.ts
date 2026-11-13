// 학생 입장·세션 공통. 학생은 Supabase 로그인 계정이 아니며, 서버가 만든 무작위 세션 토큰으로만 구분한다.
// 토큰 원문은 학생 기기에만 있고 DB에는 HMAC 해시만 저장한다.
import { hmacHex } from "./code.ts";

export const SESSION_IDLE_MS = 20 * 60 * 1000;   // 마지막 갱신 뒤 20분이면 만료
export const REFRESH_BELOW_MS = 10 * 60 * 1000;  // 남은 시간이 10분 미만일 때만 연장
export const SESSION_MAX_MS = 4 * 60 * 60 * 1000; // 최대 4시간

/** 이름 정규화: 유니코드 NFC, 앞뒤 공백 제거, 연속 공백은 하나로 (명단 등록과 같은 규칙) */
export function normName(s: unknown): string {
  return String(s ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
}

export function newToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const isSessionToken = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{43}$/.test(t);
export const isLinkToken = (t: unknown): t is string => typeof t === "string" && /^[0-9a-f]{48}$/.test(t);
/** 참여 코드: 헷갈리는 글자(I, O, 0, 1)를 뺀 6자리. 소문자·공백·하이픈은 정리해서 받는다 */
export function normJoinCode(c: unknown): string | null {
  const v = String(c ?? "").toUpperCase().replace(/[\s-]/g, "");
  return /^[A-HJ-NP-Z2-9]{6}$/.test(v) ? v : null;
}

export const tokenHash = (key: string, token: string) => hmacHex(key, `student-session:v1:${token}`);

/** 요청한 기기의 IP를 해시로만 쓴다(원문 저장 안 함). 학교는 한 IP를 여러 학생이 함께 쓰므로 한도를 넉넉히 둔다 */
export function ipHash(key: string, req: Request): Promise<string> {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  return hmacHex(key, `ip:v1:${ip}`);
}

export function parseGradeClass(g: unknown, c: unknown): { grade: number; class_no: number } | null {
  const grade = Number(g), class_no = Number(c);
  if (!Number.isInteger(grade) || grade < 1 || grade > 6) return null;
  if (!Number.isInteger(class_no) || class_no < 1 || class_no > 30) return null;
  return { grade, class_no };
}
