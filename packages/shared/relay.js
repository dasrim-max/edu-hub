// 쌤허브 공통 두 기기 연결(전달만, 저장 없음): 전자칠판이 없는 교실에서 태블릿이 경기를 하고 선생님 PC 가 그 화면을 지켜보는 것처럼,
// 같은 코드(8글자)를 가진 두 기기 사이에 짧은 상태를 주고받는다. 쌤허브가 이미 쓰는 실시간 방송(Supabase Realtime broadcast)을 쓰고,
// 서버에 저장하지 않으며 창을 닫으면 사라진다. (섬피스 바다모험 relay.js 를 옮김, 2026-12-19)
//   import { newCode, isCode, normCode, openRelay, CODE_LEN } from "/shared/relay.js";
//   const code = newCode();                                   // PC: 코드를 만들고 QR(`/shared/invite.js` 의 qrSvg)·글자로 보여 줌
//   const r = await openRelay({ channel: "isl-turn", code, on: { state: (p) => draw(p) }, onStatus: (s) => … });   // "live" | "wait" | "off"
//   r.send("hello", {});   r.close();
// 지켜야 할 것: 학생 정보(이름·번호·학생 id)는 보내지 않는다(지도·점수·모둠 이름처럼 화면에 이미 보이는 것만).
//   받은 값은 믿지 말고 모양을 확인한 뒤 그리고, 글자는 textContent 로만 넣는다. 로그인하지 않은 체험판에서도 된다(공개 키).
import { getClient } from "./session.js";

/** 코드 글자: 헷갈리는 0·O·1·I 빼기 */
export const CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LEN = 8;
/** 새 코드(8글자) */
export function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(CODE_LEN));
  return [...b].map((x) => CODE_ABC[x % CODE_ABC.length]).join("");
}
export const isCode = (v) => typeof v === "string" && v.length === CODE_LEN && [...v].every((c) => CODE_ABC.includes(c));
/** 사람이 넣은 코드 다듬기: 빈칸·하이픈 빼고 대문자("k7m2 qx4p" → "K7M2QX4P"). 맞지 않으면 "" */
export const normCode = (v) => { const c = String(v ?? "").replace(/[\s-]/g, "").toUpperCase(); return isCode(c) ? c : ""; };

/**
 * 연결 열기.
 * @param {object} o
 * @param {string} o.channel  앱마다 다른 이름(영문 소문자·숫자·-, 예 "isl-turn") — 실제 방 이름은 `${channel}-${code}`
 * @param {string} o.code     newCode() 로 만든 8글자
 * @param {Record<string, (payload: any) => void>} [o.on]  받을 이벤트 이름 → 함수
 * @param {(status: "live"|"wait"|"off") => void} [o.onStatus]
 * @returns {Promise<{ send(event: string, payload: any): void, readonly live: boolean, close(): void }>}
 */
export async function openRelay({ channel, code, on = {}, onStatus = () => {} } = {}) {
  if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(String(channel || ""))) throw new Error("openRelay: channel 은 영문 소문자·숫자·- 로 적어 주세요.");
  if (!isCode(code)) throw new Error("openRelay: code 가 올바르지 않아요.");
  const sb = await getClient();
  const ch = sb.channel(`${channel}-${code}`, { config: { broadcast: { self: false, ack: false } } });
  for (const [ev, fn] of Object.entries(on)) ch.on("broadcast", { event: ev }, ({ payload }) => { try { fn(payload); } catch { /* 이상한 값은 무시 */ } });
  let live = false;
  ch.subscribe((status) => {
    live = status === "SUBSCRIBED";
    onStatus(live ? "live" : status === "CLOSED" ? "off" : "wait");
  });
  return {
    send(event, payload) { if (live) ch.send({ type: "broadcast", event, payload }).catch(() => {}); },
    get live() { return live; },
    close() { live = false; sb.removeChannel(ch).catch(() => {}); },
  };
}
