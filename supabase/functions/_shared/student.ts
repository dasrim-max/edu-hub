// 학생 입장·세션 공통. 학생은 Supabase 로그인 계정이 아니며, 서버가 만든 무작위 세션 토큰으로만 구분한다.
// 토큰 원문은 학생 기기에만 있고 DB에는 HMAC 해시만 저장한다.
import { hmacHex } from "./code.ts";

export const SESSION_IDLE_MS = 20 * 60 * 1000;   // 마지막 갱신 뒤 20분이면 만료
export const REFRESH_BELOW_MS = 10 * 60 * 1000;  // 남은 시간이 10분 미만일 때만 연장
export const SESSION_MAX_MS = 4 * 60 * 60 * 1000; // 최대 4시간
export const NICK_MAX_MS = 60 * 60 * 1000;         // 별명으로 입장한 학생: 처음 들어온 때부터 1시간(수업 한 시간 단위, 그 뒤 학생 줄도 지워짐)

/** 수업 흐름의 한 단계 = 앱 하나. 학생이 이 번호로 들어오면 앱 첫 화면(포털 /shared/config.js 의 APP_ENTRY_ID 와 같은 값) */
export const APP_ENTRY_ID = "00000000-0000-4000-8000-00000000a99a";

/**
 * 참여 자격을 볼 콘텐츠 번호들. 기본은 그 번호 하나.
 * entry 를 켜면 "앱 첫 화면(APP_ENTRY_ID)" 자격도 인정한다: 수업 흐름·앱 초대 링크로 들어와 앱 안에서 콘텐츠(보드·미션 세트)를
 * 직접 고르는 앱용. 이때 그 콘텐츠가 이 교사 것(또는 공개된 것)인지는 앱 서버 함수가 따로 확인해야 한다.
 */
export function contentIdsFor(contentId: string, entry = false): string[] {
  const id = contentId.toLowerCase();
  return entry && id !== APP_ENTRY_ID ? [id, APP_ENTRY_ID] : [id];
}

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

/** 학급 세션 이름표: "3학년 2반" */
export const classLabel = (gc: { grade: number; class_no: number }) => `${gc.grade}학년 ${gc.class_no}반`;

export function parseGradeClass(g: unknown, c: unknown): { grade: number; class_no: number } | null {
  const grade = Number(g), class_no = Number(c);
  if (!Number.isInteger(grade) || grade < 1 || grade > 6) return null;
  if (!Number.isInteger(class_no) || class_no < 1 || class_no > 30) return null;
  return { grade, class_no };
}

/** 별명으로 입장한 기기의 열쇠 해시(링크마다 다름). 세션이 끝나도 같은 기기면 같은 별명으로 이어 들어온다. 열쇠 원문은 학생 기기에만 */
export const nickDeviceHash = (key: string, linkId: string, deviceKey: string) => hmacHex(key, `nick-device:v1:${linkId}:${deviceKey}`);
