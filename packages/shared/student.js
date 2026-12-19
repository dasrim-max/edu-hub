// 학생 쪽 공통 모듈. 학생은 Supabase 로그인 계정이 없다. 입장하면 서버가 준 세션 토큰을 이 사이트(같은 주소)의
// localStorage에 두므로, 같은 사이트의 다른 앱으로 옮겨도 다시 입장하지 않는다(같은 교사의 활동일 때만 통과).
//   const me = await initStudent({ appSlug: "padlet", contentId });
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, PATHS } from "./config.js";
import { startIdleLogout, relayActivity } from "./idle.js";
import { isEmbedded, outerLocation } from "./embed.js";
import { setAppStyle } from "./design.js";
import { h, ensureStyle } from "./ui.js";
import { interpretStudentResponse, studentLabel, labelFor, setNameResolver } from "./util.js";
import { loadTabletRoster, tabletNameOf } from "./roster.js";
import { isQuotaBlock, showQuotaScreen } from "./quota.js";

// 학생 이름표: "7번 · 파란고래"(학생 화면), 자기 줄은 labelFor(s, me) → "★ 나". 학생 실명은 서버에 없다.
// 교사가 이 교실 태블릿에 그 반 실명 표를 넣어 두었으면(QR, /roster-in.html) me.label 과 labelFor 가 실명을 보여 준다
export { studentLabel, labelFor };

const KEY = "hub:student";
export function loadStudent() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } }
export function saveStudent(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 저장 불가 기기 */ } }
export function clearStudent() { try { localStorage.removeItem(KEY); } catch { /* 무시 */ } }

/** 학생용 서버 함수 호출. 응답이 15초 안에 오지 않으면 끊어서(네트워크 상태) 화면이 영영 기다리지 않게 한다 */
export async function studentCall(fn, body, { timeoutMs = 15000 } = {}) {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  } catch {
    return { status: 0, data: { error: "network", message: "인터넷 연결을 확인해 주세요." } };
  }
}

const pending = () => new Promise(() => {});

/** me.call 이 던지는 오류. message 는 학생에게 그대로 보여 줄 수 있는 한국어 문구, code 는 서버 오류 이름("not_allowed", "network" 등) */
export class HubError extends Error {
  constructor({ code, status, message }) { super(message); this.name = "HubError"; this.code = code; this.status = status; }
}
function goJoin(reason) { outerLocation().replace(`${PATHS.join}${reason ? "?reason=" + encodeURIComponent(reason) : ""}`); }

export async function studentLogout({ reason } = {}) {
  const s = loadStudent();
  clearStudent();
  if (s?.token) await studentCall("student-session", { action: "logout", session_token: s.token });
  goJoin(reason);
  return pending();
}

function blockPage(msg) {
  document.body.replaceChildren(h("main", { style: "font:18px/1.6 system-ui,sans-serif;max-width:460px;margin:15vh auto;padding:0 20px" },
    h("p", { text: msg }), h("a", { href: PATHS.join, text: "다시 들어가기" })));
}

/**
 * 학생 화면 입구. me = { kind, id, grade, class_no, number, nickname, label("7번 · 파란고래"), token, call, logout, … } (실명 없음). 세션이 없거나 끝났으면 입장 화면으로 보낸다.
 * me.kind: "student"(학생별 입장) | "class"(학급으로 입장: 학생을 모른다 → me.id·number·nickname 은 null, me.label 은 "3학년 2반").
 * me.nick: 별명으로 입장한 학생(학생 명단 없이 별명만, me.kind "student", me.id 있음, me.number null, me.label "초록거북").
 *   그 수업 QR 이 끝나면 학생과 앱 기록이 지워지는 임시 학생이다 → 여러 차시 기록(시즌 순위 등)에 넣지 않는다.
 * 학급으로 입장한 기기는 관리자 앱 등록에서 "학급으로 입장 허용"을 켠 앱에만 들어간다(아니면 서버가 막는다).
 * appSlug·contentId를 주면 그 활동에 같은 교사의 사용 가능한 링크가 있는지도 서버가 확인한다.
 * 돌려주는 me 에는 me.call(fn, body)가 있다: 학생용 서버 함수를 세션 토큰·content_id 와 함께 부르고, 입장 시간이 끝났으면(401) 알아서
 * 입장 화면으로 보내며, 그 밖의 오류는 HubError(message = 한국어 문구)로 던진다(앱은 try/catch 로 문구만 보여 주면 된다).
 * idle: 기본 20분 자동 로그아웃(1분 전 안내). 결과만 보는 화면은 { viewOnly: true }
 */
export async function initStudent({ appSlug, contentId, idle = {} } = {}) {
  ensureStyle();
  const s = loadStudent();
  if (!s?.token) { goJoin("no_session"); return pending(); }
  const body = { action: "check", session_token: s.token };
  if (appSlug || contentId) Object.assign(body, { app_slug: appSlug, content_id: contentId });
  const r = await studentCall("student-session", body);
  if (r.status === 401) { clearStudent(); goJoin("expired"); return pending(); }
  if (isQuotaBlock(r.data)) { setAppStyle(r.data.app_style); showQuotaScreen(r.data); return pending(); }   // 앱 사용량 한도·멈춘 앱
  if (!r.data.ok) { blockPage(r.data.message || "지금은 들어갈 수 없어요. 선생님께 확인해 주세요."); return pending(); }

  setAppStyle(r.data.app_style);   // 관리자가 정한 앱 스타일 번호(서버가 알려 줄 때)
  const st = r.data.student || {};
  // 학생 실명은 서버에 없다(가명 방식): 앱은 학생 id 로 기록하고, 학생 화면에는 me.label("7번 · 파란고래")을 보여 준다.
  // 이 태블릿에 교사가 넣어 준 실명 표가 있으면 실명으로(친구 이름도 labelFor 로)
  try { await loadTabletRoster(); } catch { /* 저장소가 막혀 있으면 이름표만 */ }
  setNameResolver(tabletNameOf);
  const isClass = st.kind === "class";
  const me = {
    kind: isClass ? "class" : "student",
    id: isClass ? null : st.id, grade: st.grade, class_no: st.class_no, number: isClass ? null : st.number ?? null, nickname: isClass ? null : st.nickname ?? null,
    label: isClass ? (st.label || `${st.grade}학년 ${st.class_no}반`) : tabletNameOf(st) || studentLabel(st),
    nick: !isClass && st.nick === true,
    token: s.token,
    appSlug: appSlug || null,
    contentId: contentId || null,
    logout: (o) => studentLogout(o),
    /**
     * 학생용 서버 함수 부르기. fn: 서버 함수 이름(예: "weather-record"), body: { action, … }.
     * session_token·content_id(기본은 initStudent 에 넘긴 것, body.content_id 로 바꿀 수 있음)를 알아서 붙인다. 성공하면 응답 내용을 돌려준다.
     * 입장 시간이 끝났으면 입장 화면으로 보내고(이 함수는 끝나지 않음), 그 밖의 오류는 HubError 로 던진다. 15초 안에 답이 없으면 network 오류.
     */
    async call(fn, body = {}, opt = {}) {
      const req = { ...body, session_token: s.token };
      if (req.content_id == null && contentId) req.content_id = contentId;
      const r = interpretStudentResponse(await studentCall(fn, req, opt));
      if (r.ok) return r.data;
      if (r.expired) { clearStudent(); goJoin("expired"); return pending(); }
      if (r.error.code === "app_quota" || r.error.code === "app_paused") {   // 하는 도중 한도에 닿거나 관리자가 멈춤
        const d = await studentCall("student-session", { action: "check", session_token: s.token, ...(appSlug && contentId ? { app_slug: appSlug, content_id: contentId } : {}) });
        showQuotaScreen(isQuotaBlock(d.data) ? d.data : { error: r.error.code, message: r.error.message });
        return pending();
      }
      throw new HubError(r.error);
    },
    async touch() {
      const t = await studentCall("student-session", { action: "touch", session_token: s.token });
      if (t.status === 401) { clearStudent(); goJoin("expired"); }
      return t;
    },
  };
  // 수업 흐름 틀 안: 자동 로그아웃·세션 연장은 바깥 화면이 맡고, 여기서는 조작이 있었다는 것만 알린다
  if (isEmbedded()) me.idle = relayActivity();
  else if (idle !== false) me.idle = startIdleLogout(me, { ...(idle || {}), onTouch: () => me.touch() });
  return me;
}
