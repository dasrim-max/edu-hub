// 할 일 콩이 잠그기(AES-GCM 256). 서버에는 이 파일이 만든 "v1.…" 글만 올라간다. 열쇠는 기기에만 있다.
// 브라우저·Node(18+) 모두 Web Crypto 로 동작한다 → PC 콩이(tools/kongi, Windows 프로그램)도 같은 규칙을 쓴다.
// 규칙 문서: docs/콩이-동기화-서버.md "잠그기"
//
//   열쇠: 32바이트. 주고받을 때는 base64url 43글자(QR 주소 …/kongi-memo/#k=<열쇠>)
//   복구 코드: 24글자(Crockford base32: 숫자 + I·L·O·U 를 뺀 영문 대문자, 120비트) → HKDF-SHA256 으로 열쇠를 만든다.
//              첫 PC 가 복구 코드를 만들고 열쇠는 그 코드에서 나온다. 코드를 다시 넣으면 같은 열쇠가 된다.
//   잠근 글: "v1." + base64url(iv 12바이트 + 암호문·태그). 평문 = JSON(UTF-8).
//            덧붙인 확인 값(AAD): 할 일 = "kongi:item:<할 일 id>", 폰 메모 = "kongi:inbox" → 다른 줄과 바꿔치기 못 함
//   그룹(2단계): 그룹 코드(복구 코드와 같은 모양 24글자) → HKDF 로 찾기 값 join(서버에 보냄, 서버는 sha256 만 저장)과
//              그룹 열쇠 key(기기에만)를 따로 만든다. join 으로 열쇠를 거꾸로 만들 수 없다.
//              AAD: 그룹 일정 "kongi:group:<group_id>:item:<id>", 그룹 이름 "…:name", 구성원 표시 이름 "…:member"

const enc = new TextEncoder(), dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;

export function toB64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function fromB64url(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/** 주고받는 열쇠 글(43글자)인지 */
export const isKeyText = (v) => typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);

// 복구 코드: 4글자씩 6묶음(예: 7KQ4-M2XD-…). 넣을 때 띄어쓰기·줄표·소문자, 헷갈리는 O→0 · I·L→1 을 정리한다
// 32글자(Crockford base32: 0~9 A~Z 에서 I L O U 를 뺀 것)
const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** 새 복구 코드(24글자, 120비트) */
export function newRecoveryCode() {
  const a = new Uint8Array(24);
  globalThis.crypto.getRandomValues(a);
  const chars = Array.from(a, (b) => B32[b & 31]).join("");
  return chars.match(/.{4}/g).join("-");
}
/** 적어 둔 복구 코드를 정리(띄어쓰기·줄표 빼기, 대문자, O→0 · I·L→1). 맞지 않으면 null */
export function normalizeRecoveryCode(v) {
  const s = String(v || "").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-HJKMNP-TV-Z]{24}$/.test(s) ? s : null;
}
/** 복구 코드 → 열쇠 글(43글자) */
export async function keyFromRecoveryCode(code) {
  const c = normalizeRecoveryCode(code);
  if (!c) throw new Error("bad_recovery_code");
  const base = await subtle().importKey("raw", enc.encode(c), "HKDF", false, ["deriveBits"]);
  const bits = await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt: enc.encode("kongi-sync-key-v1"), info: enc.encode("kongi:aes-gcm-256") }, base, 256);
  return toB64url(new Uint8Array(bits));
}

// ---- 그룹(2단계) ----
/** 새 그룹 코드(복구 코드와 같은 모양) */
export const newGroupCode = () => newRecoveryCode();
async function hkdf32(code, info) {
  const base = await subtle().importKey("raw", enc.encode(code), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt: enc.encode("kongi-group-v1"), info: enc.encode(info) }, base, 256));
}
/** 그룹 코드 → { join: 서버에 보낼 찾기 값(43글자), key: 그룹 열쇠 글(43글자, 기기에만) } */
export async function groupFromCode(code) {
  const c = normalizeRecoveryCode(code);
  if (!c) throw new Error("bad_group_code");
  return { join: toB64url(await hkdf32(c, "kongi:group-join")), key: toB64url(await hkdf32(c, "kongi:group-key")) };
}
/** 초대 주소·붙여 넣은 글에서 그룹 코드 찾기("#g=…" 또는 코드 그대로). 없으면 null */
export function groupCodeFrom(text) {
  const s = String(text || "");
  const m = s.match(/#g=([0-9A-Za-z-]{24,40})/);
  return normalizeRecoveryCode(m ? m[1] : s);
}
export const aadGroupItem = (groupId, id) => `kongi:group:${groupId}:item:${id}`;
export const aadGroupName = (groupId) => `kongi:group:${groupId}:name`;
export const aadGroupMember = (groupId) => `kongi:group:${groupId}:member`;

const keyCache = new Map();
async function aesKey(keyText) {
  if (!isKeyText(keyText)) throw new Error("bad_key");
  if (!keyCache.has(keyText)) keyCache.set(keyText, subtle().importKey("raw", fromB64url(keyText), "AES-GCM", false, ["encrypt", "decrypt"]));
  return keyCache.get(keyText);
}
export const aadItem = (id) => `kongi:item:${id}`;
export const AAD_INBOX = "kongi:inbox";

/** 값(JSON 으로 바꿀 수 있는 것) → "v1.…" */
export async function seal(keyText, value, aad) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(aad) }, await aesKey(keyText), enc.encode(JSON.stringify(value))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return "v1." + toB64url(out);
}
/** "v1.…" → 값. 열쇠가 다르거나 글이 바뀌었으면 오류 */
export async function open(keyText, cipher, aad) {
  if (typeof cipher !== "string" || !cipher.startsWith("v1.")) throw new Error("bad_cipher");
  const raw = fromB64url(cipher.slice(3));
  const pt = await subtle().decrypt({ name: "AES-GCM", iv: raw.slice(0, 12), additionalData: enc.encode(aad) }, await aesKey(keyText), raw.slice(12));
  return JSON.parse(dec.decode(pt));
}
