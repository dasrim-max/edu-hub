// 로그인 상태·역할 조회, 화면 가드, 로그아웃. 화면 가드는 편의일 뿐이며 실제 권한은 DB(RLS)와 서버 함수가 막는다.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_JS_URL, PATHS, PRIVACY_VERSION } from "./config.js";
import { classifyState, privacyState, sanitizeNext } from "./util.js";
import { outerLocation } from "./embed.js";

let clientPromise;
/** Supabase 클라이언트(하나만 만들어 모든 모듈이 공유). publishable 키만 쓴다 */
export function getClient() {
  clientPromise ??= import(SUPABASE_JS_URL).then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }));
  return clientPromise;
}

/** { status: "signed_out"|"no_profile"|"unverified"|"verified"|"suspended"|"error", sb, session, user, profile, privacy }
 *  privacy: 개인정보 수집·이용 동의 기록 { privacy_version, privacy_agreed_at } — 동의 기록 기능(DB 변경) 전이면 null */
export async function getAuthState() {
  const sb = await getClient();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return { status: "signed_out", sb, session: null, user: null, profile: null };
  const { data: profile, error } = await sb.from("profiles")
    .select("display_name, role, teacher_status, homeroom_grade, homeroom_class, palette, home_layout")
    .eq("id", session.user.id).maybeSingle();
  if (error) return { status: "error", sb, session, user: session.user, profile: null, error };
  // 동의 기록은 따로 읽는다: DB 변경 전(칸이 없음)이어도 로그인은 그대로 되게
  let privacy = null;
  if (profile) {
    const pr = await sb.from("profiles").select("privacy_version, privacy_agreed_at").eq("id", session.user.id).maybeSingle();
    privacy = pr.error ? null : pr.data;
  }
  return { status: classifyState(session, profile), sb, session, user: session.user, profile, privacy };
}

const NEXT_KEY = "hub:next";
export function rememberNext(next) {
  try { sessionStorage.setItem(NEXT_KEY, sanitizeNext(next)); } catch { /* 저장 불가 환경이면 기본 경로로 간다 */ }
}
export function takeNext(fallback = PATHS.home) {
  let v = null;
  try { v = sessionStorage.getItem(NEXT_KEY); sessionStorage.removeItem(NEXT_KEY); } catch { /* 무시 */ }
  return sanitizeNext(v, fallback);
}
// 틀 안에서 열린 앱이면 바깥 창(수업 흐름 화면)의 주소를 기준으로 한다
const hereNow = () => { const l = outerLocation(); return l.pathname + l.search + l.hash; };
const pending = () => new Promise(() => {}); // 이동 중에는 앱 코드가 더 진행되지 않게 영원히 기다린다

export function goToLogin(next = hereNow(), reason) {
  const q = new URLSearchParams({ next: sanitizeNext(next) });
  if (reason) q.set("reason", reason);
  outerLocation().replace(`${PATHS.login}?${q}`);
}
export function goToConsent(next = hereNow()) {
  outerLocation().replace(`${PATHS.consent}?${new URLSearchParams({ next: sanitizeNext(next) })}`);
}

// 개인정보 수집·이용 동의. 로그인 화면에서는 묻지 않고(2026-12-07), 처음 가입한 교사만 로그인 뒤 동의 화면(/consent.html)에서 한 번 동의한다.
// 처리방침 판(PRIVACY_VERSION)이 바뀌면 기록된 판과 달라져 다시 동의 화면이 뜬다.
const PRIVACY_KEY = "hub:privacy-agree";
/** (지금은 쓰지 않음. 예전 화면 호환용) 로그인 전에 받은 동의를 이 탭에 기억했다가 로그인 뒤 기록 */
export function rememberPrivacyAgree() {
  try { sessionStorage.setItem(PRIVACY_KEY, PRIVACY_VERSION); } catch { /* 저장 불가면 로그인 뒤 동의 화면에서 다시 묻는다 */ }
}
/** 지금 판에 동의했다고 계정에 기록(서버 함수 agree_privacy) */
export async function agreePrivacy(sb) {
  const { error } = await sb.rpc("agree_privacy", { p_version: PRIVACY_VERSION });
  if (error) throw error;
}
/**
 * 동의 확인. 이미 동의했거나 기록 기능이 없으면(DB 변경 전) 바로 통과.
 * 로그인 전 동의 체크가 남아 있으면 기록하고 통과, 아니면 동의 화면으로 보내고 이 함수는 끝나지 않는다.
 */
export async function ensurePrivacy(st, next = hereNow()) {
  if (privacyState(st.privacy, PRIVACY_VERSION) !== "needed") return true;
  let agreed = null;
  try { agreed = sessionStorage.getItem(PRIVACY_KEY); } catch { /* 무시 */ }
  if (agreed === PRIVACY_VERSION) {
    try {
      await agreePrivacy(st.sb);
      try { sessionStorage.removeItem(PRIVACY_KEY); } catch { /* 무시 */ }
      st.privacy = { privacy_version: PRIVACY_VERSION, privacy_agreed_at: new Date().toISOString() };
      return true;
    } catch { /* 기록하지 못하면 동의 화면에서 다시 */ }
  }
  goToConsent(next);
  return pending();
}

export function goToVerify(next = hereNow()) {
  outerLocation().replace(`${PATHS.verify}?${new URLSearchParams({ next: sanitizeNext(next) })}`);
}

// 소셜 로그인(카카오·구글). 어떤 방식으로 들어와도 교사 인증(메일 코드)은 똑같이 거친다.
async function signInWith(provider, next) {
  const sb = await getClient();
  rememberNext(next);
  // 돌아올 주소는 쿼리 없는 고정 경로(허용 목록과 일치). 원래 가려던 곳은 sessionStorage에 저장한다.
  const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + PATHS.login } });
  if (error) throw error;
}
export const signInWithKakao = (next) => signInWith("kakao", next);
/** 구글 로그인. Supabase 인증 설정(Authentication > Providers > Google)에서 구글을 켜 두어야 한다(docs/교사-로그인-인증.md) */
export const signInWithGoogle = (next) => signInWith("google", next);

/** 로그아웃: 실시간 연결을 먼저 닫고 세션을 지운 뒤 첫 화면으로(사유가 있으면 첫 화면이 안내한다) */
export async function logout({ reason } = {}) {
  const sb = await getClient();
  try { await sb.removeAllChannels(); } catch { /* 연결이 없으면 무시 */ }
  try { await sb.auth.signOut(); } catch { /* 이미 만료됐으면 무시 */ }
  outerLocation().replace(PATHS.landing + (reason ? `?${new URLSearchParams({ reason })}` : ""));
  return pending();
}

function blockPage(title, lines) {
  document.body.replaceChildren();
  const box = document.createElement("main");
  box.style.cssText = "font:16px/1.6 system-ui,sans-serif;max-width:480px;margin:15vh auto;padding:0 20px";
  const h1 = document.createElement("h1"); h1.textContent = title; h1.style.fontSize = "1.3em";
  box.append(h1);
  for (const t of lines) { const p = document.createElement("p"); p.textContent = t; box.append(p); }
  const a = document.createElement("a"); a.href = PATHS.home; a.textContent = "처음 화면으로"; box.append(a);
  document.body.append(box);
}

/** 인증된 교사만 통과. 아니면 로그인·인증 화면으로 보내고 이 함수는 끝나지 않는다. */
export async function requireTeacher({ admin = false } = {}) {
  const st = await getAuthState();
  // 개인정보 수집·이용 동의가 먼저(교사 인증 전이어도). 정지 계정·오류는 아래에서 막는다
  if (st.status === "verified" || st.status === "unverified") await ensurePrivacy(st);
  switch (st.status) {
    case "verified":
      if (admin && st.profile.role !== "admin") { blockPage("권한이 없습니다", ["관리자만 볼 수 있는 화면입니다."]); return pending(); }
      return st;
    case "signed_out": goToLogin(); return pending();
    case "unverified": goToVerify(); return pending();
    case "suspended": blockPage("사용이 정지된 계정입니다", ["문의가 필요하면 관리자에게 연락해 주세요."]); return pending();
    default: blockPage("계정 정보를 읽지 못했습니다", ["잠시 후 새로고침하거나 다시 로그인해 주세요."]); return pending();
  }
}

async function callFunction(name, body) {
  const sb = await getClient();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return { status: 401, data: { error: "unauthorized", message: "로그인이 필요합니다." } };
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
export const sendTeacherCode = (email) => callFunction("send-teacher-code", { email });
export const verifyTeacherCode = (code) => callFunction("verify-teacher-code", { code });
export const deleteAccount = () => callFunction("delete-account", { confirm: true });
/** 쌤허브 공통 파일(교사용 서버 함수 hub-files). 화면에서는 /shared/files.js 를 쓴다 */
export const callHubFiles = (body) => callFunction("hub-files", body);
/** 교사 소속 학교(서버 함수 teacher-school): { action: "get"|"search"|"set"|"clear"|"alias_suggest"|"alias_set"|"alias_clear", … } */
export const teacherSchool = (body) => callFunction("teacher-school", body);
