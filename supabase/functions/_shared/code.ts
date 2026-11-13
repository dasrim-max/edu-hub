// 6자리 인증코드 생성과 HMAC 해시·비교. Deno·Node 공통(Web Crypto 사용).
const enc = new TextEncoder();

/** 편향 없는 6자리 숫자 코드(000000~999999) */
export function generateCode(): string {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  let n: number;
  do {
    crypto.getRandomValues(buf);
    n = buf[0];
  } while (n >= limit);
  return String(n % 1_000_000).padStart(6, "0");
}

export async function hmacHex(key: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 코드는 사용자·주소에 묶어 해시한다. 다른 사용자·다른 주소의 코드로는 통과할 수 없다 */
export function codeMac(key: string, userId: string, email: string, code: string): Promise<string> {
  return hmacHex(key, `teacher-code:v1:${userId}:${email}:${code}`);
}

/** 길이가 같은 문자열을 시간 차이 없이 비교 */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
