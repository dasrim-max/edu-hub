// 콩이 메모 ↔ 서버 함수 kongi-sync. 서버 규칙: docs/콩이-동기화-서버.md
//  - 폰은 처음 한 번 쌤허브 로그인으로 기기 출입증(kd1_…)을 받고, 그 뒤에는 출입증만으로 부른다(아이콘으로 열면 로그인 없이).
//  - PC 브라우저(넓은 화면)는 쌤허브 로그인(JWT)으로 부른다.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "/shared/config.js";

export class SyncError extends Error {
  constructor(message, { status = 0, code = "" } = {}) { super(message); this.status = status; this.code = code; }
  /** 인터넷이 안 되거나 서버에 닿지 못함(모아 두었다가 다시 보내기) */
  get offline() { return this.status === 0; }
}

/** auth: 출입증 글 또는 로그인 JWT. 실패하면 SyncError(message = 한국어 문구) */
export async function call(auth, body, { timeout = 15000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/kongi-sync`, {
      method: "POST", signal: ctl.signal,
      headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${auth}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new SyncError("인터넷에 연결되지 않았어요. 연결되면 다시 보낼게요.");
  } finally { clearTimeout(t); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new SyncError(data.message || "잠시 문제가 생겼어요. 조금 뒤 다시 해 주세요.", { status: res.status, code: data.error || "" });
  return data;
}
