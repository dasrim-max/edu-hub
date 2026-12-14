// 할 일 콩이 동기화(kongi-sync)의 작은 규칙들: 출입증·번호 만들기, 해시, 올리는 글 검사. Deno·Node 공통(Web Crypto).
// 서버 규칙 문서: docs/콩이-동기화-서버.md
const enc = new TextEncoder();

export const TOKEN_PREFIX = "kd1_";            // 기기 출입증 앞머리(로그인 JWT 와 구별)
export const LINK_MINUTES = 5;                 // [쌤허브 연결] 번호 유효 시간
export const MAX_DEVICES = 20;                 // 교사 한 명이 연결할 수 있는 기기 수
export const MAX_INBOX = 200;                  // 폰 메모함에 쌓일 수 있는 글 수
export const MAX_PUSH = 200;                   // 한 번에 올리는 할 일 수
export const MAX_PULL = 1000;                  // 한 번에 받는 할 일 수
export const MAX_ITEM_CIPHER = 24000;          // 잠근 글 한 줄 최대 길이(평문 약 16KB)
export const MAX_INBOX_CIPHER = 8000;          // 폰 메모 한 줄 최대 길이
export const PULL_OVERLAP_MS = 30_000;         // 가져오기 기준 시각을 30초 겹쳐 빠지는 글이 없게(같은 글이 두 번 와도 기기가 걸러 냄)
export const MAX_GROUP_CIPHER = 2000;         // 잠근 그룹 이름·표시 이름 최대 길이

/** 그룹 찾기 값(그룹 코드에서 HKDF 로 만든 32바이트, base64url 43글자). 서버는 sha256 만 저장 */
export const isJoin = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function randomId(bytes = 24): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return b64url(a);
}
export const newToken = () => TOKEN_PREFIX + randomId(32);
export async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Authorization: Bearer kd1_… 이면 출입증, 그 밖은 null(로그인 JWT 로 본다) */
export function deviceTokenOf(req: Request): string | null {
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer (kd1_[A-Za-z0-9_-]{43})$/);
  return m ? m[1] : null;
}

export const isCode = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{32}$/.test(v);
export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const isCipher = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max && /^v1\.[A-Za-z0-9_-]+$/.test(v);

/** 기기 이름: 앞뒤 공백·제어 문자를 빼고 1~40자. 비면 기본 이름 */
export function cleanName(v: unknown, kind: "pc" | "phone"): string {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) : "";
  return s || (kind === "phone" ? "내 폰" : "내 PC");
}
export const cleanKind = (v: unknown): "pc" | "phone" => v === "phone" ? "phone" : "pc";

export type PushItem = { id: string; cipher: string | null; edited_at: number; deleted: boolean };
/** 올리는 할 일 목록 검사. 잘못되면 null */
export function checkPushItems(v: unknown, now = Date.now()): PushItem[] | null {
  if (!Array.isArray(v) || v.length > MAX_PUSH) return null;
  const out: PushItem[] = [];
  const seen = new Set<string>();
  for (const it of v) {
    if (!it || typeof it !== "object") return null;
    const { id, cipher, edited_at, deleted } = it as Record<string, unknown>;
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || seen.has(id)) return null;
    if (typeof edited_at !== "number" || !Number.isSafeInteger(edited_at) || edited_at <= 0 || edited_at > now + 86_400_000) return null;
    const del = deleted === true;
    if (!del && !isCipher(cipher, MAX_ITEM_CIPHER)) return null;
    seen.add(id);
    out.push({ id, cipher: del ? null : cipher as string, edited_at, deleted: del });
  }
  return out;
}

/** 서버가 준 시각 문자열 그대로(이어 받기 기준). 예: 2026-12-12T09:00:00.123456+00:00 */
export const isStamp = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(v);

/** 가져오기 기준 시각(ISO). 없거나 이상하면 처음부터 */
export function sinceOf(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = Date.parse(v);
  if (!Number.isFinite(t)) return null;
  return new Date(t - PULL_OVERLAP_MS).toISOString();
}
