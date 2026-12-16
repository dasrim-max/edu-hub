// 교사 인증: 메일(공무원·학교 / 구글 / 일반) → 6자리 인증코드 → 확인. 시도 횟수와 코드 유효 시간(10분)은 서버가 지킨다.
import { getAuthState, goToLogin, logout, sendTeacherCode, verifyTeacherCode, ensurePrivacy, teacherSchool } from "/shared/index.js";
import { sanitizeNext, mailKindsHint } from "/shared/util.js";
import { PATHS } from "/shared/config.js";

const $ = (s) => document.querySelector(s);
const status = $("[data-status]"), stepMail = $("#step-mail"), stepCode = $("#step-code");
const mailInput = $("#v-mail"), sendBtn = $("[data-send]"), confirmBtn = $("[data-confirm]"), stepLabel = $("[data-step-label]");
const next = sanitizeNext(new URLSearchParams(location.search).get("next"), PATHS.home);

/* 상태 문구: 발송 중 / 성공 / 코드 오류 / 시도 초과 / 허용되지 않는 메일 */
function show(kind, text) {
  status.className = "ss-alert" + (kind ? ` ss-alert--${kind}` : "");
  status.textContent = text || ""; status.hidden = !text;
}
function toStep(n) {
  stepMail.hidden = n !== 1; stepCode.hidden = n !== 2;
  stepLabel.textContent = `교사 인증 ${n} / 2`;
  if (n === 2) { $("[data-mail]").textContent = mailInput.value.trim(); SSUI.resetCode(stepCode); }
}
function stop(text) { stepMail.hidden = true; stepCode.hidden = true; show("error", text); }
// 인증 직후: 소속 학교가 아직 없으면 내 정보 "소속 학교"로 한 번 안내(건너뛰기 = 원래 가려던 곳)
async function afterVerify() {
  try {
    const { data } = await teacherSchool({ action: "get" });
    if (data && "school" in data && !data.school) return `/me.html?welcome=school&next=${encodeURIComponent(next)}#school`;
  } catch { /* 확인 못 하면 원래 가려던 곳으로 */ }
  return next;
}
const done = () => {
  show("ok", "인증이 끝났어요. 이제 모든 앱을 쓸 수 있어요.");
  const go = afterVerify();
  setTimeout(async () => location.replace(await go), 900);
};

/* 서버 응답 → 화면 문구("~해요" 체). 모르는 오류는 서버 문구를 그대로 */
const SEND_MSG = {
  invalid_email_kind: null,   // 서버가 켜져 있는 메일 종류에 맞춘 문구를 보내 줘요(그대로 보여 줘요)
  invalid_email_plus: "'+'가 들어간 별칭 주소는 쓸 수 없어요. 실제 메일 주소를 입력해 주세요.",
  invalid_email_format: "메일 주소 형식을 확인해 주세요. 예: name@goedu.kr",
  too_soon: "방금 코드를 보냈어요. 1분 뒤에 다시 받을 수 있어요.",
  rate_limited: "인증코드 요청이 너무 많아요. 1시간 뒤에 다시 해 주세요.",
  email_taken: "이미 다른 계정에 연결된 메일이에요. 그 계정으로 로그인해 주세요.",
  mail_failed: "인증 메일을 보내지 못했어요. 잠시 후 다시 해 주세요.",
  suspended: "사용이 정지된 계정이에요. 관리자에게 문의해 주세요.",
};
const CHECK_MSG = {
  invalid_code_format: "6자리 숫자를 모두 입력해 주세요.",
  no_active_code: "쓸 수 있는 인증코드가 없어요. 코드를 다시 받아 주세요.",
  too_many_attempts: "시도가 너무 많아 이 코드는 더 쓸 수 없어요. 코드를 다시 받아 주세요.",
  already_used: "이미 쓴 코드예요. 코드를 다시 받아 주세요.",
  busy: "잠시 후 다시 해 주세요.",
};
const NET = "연결에 문제가 있어요. 잠시 후 다시 해 주세요.";
async function call(fn, arg) { try { return await fn(arg); } catch { return { status: 0, data: { error: "network", message: NET } }; } }

/* ① 메일 → 인증코드 보내기 */
async function send() {
  const mail = mailInput.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { show("error", SEND_MSG.invalid_email_format); mailInput.focus(); return; }
  sendBtn.disabled = true; sendBtn.textContent = "보내는 중…"; show("", "");
  const r = await call(sendTeacherCode, mail);
  sendBtn.disabled = false; sendBtn.textContent = "인증코드 보내기";
  if (r.data.ok) { show("ok", "인증 코드를 보냈어요. 메일함을 확인해 주세요."); toStep(2); return; }
  if (r.data.error === "already_verified") { done(); return; }
  toStep(1);
  show("error", SEND_MSG[r.data.error] || r.data.message || NET);
  if (r.data.error?.startsWith("invalid_email")) mailInput.focus();
}
stepMail.addEventListener("submit", (e) => { e.preventDefault(); send(); });

/* ② 6자리 코드 확인 */
stepCode.addEventListener("ss:code", async (e) => {
  const code = e.detail.value;
  if (code.length !== 6) { show("error", CHECK_MSG.invalid_code_format); return; }
  confirmBtn.disabled = true;
  const r = await call(verifyTeacherCode, code);
  confirmBtn.disabled = false;
  if (r.data.ok || r.data.error === "already_verified") { done(); return; }
  if (r.data.error === "wrong_code") {
    const left = Number(r.data.remaining) || 0;
    show("error", left > 0 ? `코드가 맞지 않아요. 다시 확인해 주세요. (남은 기회 ${left}번)` : CHECK_MSG.too_many_attempts);
  } else show("error", CHECK_MSG[r.data.error] || r.data.message || NET);
  SSUI.resetCode(stepCode);
});
$("[data-resend]").addEventListener("click", () => { toStep(1); send(); });
$("[data-change-mail]").addEventListener("click", () => { show("", ""); toStep(1); mailInput.focus(); });
$("[data-logout]").addEventListener("click", () => logout());

/* 켜진 메일 종류에 맞춘 안내(관리자가 화면에서 고른 값). 읽지 못하면 기본 안내를 그대로 둔다 */
async function showKindsHint(sb) {
  try {
    const { data } = await sb.rpc("teacher_mail_kinds");
    const text = mailKindsHint(data), el = document.querySelector(".ss-auth__note");
    if (text && el) el.textContent = text;
  } catch { /* 기본 안내 유지 */ }
}

/* 들어올 때: 로그인 안 했으면 로그인으로, 이미 인증했으면 원래 가려던 곳으로 */
try {
  const st = await getAuthState();
  if (st.status === "signed_out") goToLogin(location.pathname + location.search);
  else if (st.status === "verified") location.replace(next);
  else if (st.status === "suspended") stop(SEND_MSG.suspended);
  else if (st.status !== "unverified") stop("계정 정보를 읽지 못했어요. 잠시 후 새로고침해 주세요.");
  else { await ensurePrivacy(st, location.pathname + location.search); showKindsHint(st.sb); }
} catch {
  stop(NET);
}
