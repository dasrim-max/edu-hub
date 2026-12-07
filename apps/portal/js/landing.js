// 첫 화면(로그아웃 상태): 학생은 참여 코드로 입장하고, 교사는 카카오로 로그인한다.
// 이미 로그인한 교사가 오면 교사 홈으로 보낸다(인증 전이면 홈이 교사 인증 화면으로 보낸다).
import { getAuthState, signInWithKakao, signInWithGoogle, studentCall, rememberPrivacyAgree } from "/shared/index.js";
import { consentBox } from "/shared/privacy.js";
import { PATHS, GOOGLE_LOGIN } from "/shared/config.js";
import { normJoinCode } from "/shared/util.js";

const $ = (s, r = document) => r.querySelector(s);

/* 안내(닫을 수 있음): 로그아웃 사유나 연결 문제 */
const REASONS = {
  idle: "오래 사용하지 않아 로그아웃되었어요. 다시 로그인해 주세요.",
  network: "연결에 문제가 있어요. 잠시 후 다시 시도해 주세요.",
};
function notice(text) {
  const box = $("[data-landing-notice]");
  $("[data-notice-text]", box).textContent = text;
  box.hidden = !text;
}
const reason = new URLSearchParams(location.search).get("reason");
if (REASONS[reason]) notice(REASONS[reason]);
if (reason) history.replaceState(null, "", location.pathname);   // 새로고침해도 안내가 다시 뜨지 않게

/* 학생: 참여 코드 6글자 → 서버에서 먼저 확인하고, 맞으면 학생 입장 화면으로(코드는 주소의 # 뒤라 서버 기록에 남지 않는다) */
const form = $("#join-form");
const msg = $("[data-ss-msg]", form);
const enter = $('button[type="submit"]', form);
form.addEventListener("ss:code", async (e) => {
  const raw = e.detail.value;
  if (raw.length !== 6) { msg.textContent = "참여 코드는 6글자예요. 다시 확인해 주세요."; return; }
  const code = normJoinCode(raw);
  if (!code) { msg.textContent = "참여 코드에 쓰지 않는 글자가 있어요(I, O, 0, 1). 선생님이 알려 준 코드를 다시 확인해 주세요."; return; }
  enter.disabled = true; msg.textContent = "";
  const r = await studentCall("student-join", { action: "info", join_code: code });
  enter.disabled = false;
  if (r.data.ok) { location.href = `${PATHS.join}#c=${code}`; return; }
  msg.textContent = r.data.message || "참여 코드나 링크가 올바르지 않아요. 선생님께 다시 물어봐 주세요.";
});

/* 교사: 카카오 또는 구글 로그인 → 돌아오면 교사 홈(인증 전이면 교사 인증) */
// 개인정보 수집·이용 동의(필수): 체크해야 로그인을 시작하고, 체크한 것을 기억했다가 로그인에서 돌아오면 계정에 기록한다
const consent = consentBox({ id: "landing-privacy-agree" });
$("[data-privacy-consent]").replaceChildren(consent.el);
consent.checkbox.addEventListener("change", () => consent.el.classList.remove("is-missing"));
// 구글 로그인은 config.js 의 GOOGLE_LOGIN 이 켜졌을 때만(단추는 처음에 숨겨 둠)
if (GOOGLE_LOGIN) { $("[data-google]").hidden = false; document.querySelectorAll("[data-login-names]").forEach((el) => { el.textContent = "카카오나 구글로"; }); }
const logins = [[$("[data-kakao]"), signInWithKakao, "카카오"], ...(GOOGLE_LOGIN ? [[$("[data-google]"), signInWithGoogle, "구글"]] : [])];
for (const [btn, start, name] of logins) {
  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    if (logins.some(([b]) => b.getAttribute("aria-disabled") === "true")) return;
    if (!consent.checkbox.checked) {
      consent.el.classList.add("is-missing"); consent.checkbox.focus();
      notice("개인정보 수집·이용에 동의해야 로그인할 수 있어요."); return;
    }
    rememberPrivacyAgree();
    logins.forEach(([b]) => b.setAttribute("aria-disabled", "true"));
    try { await start(PATHS.home); }
    catch { logins.forEach(([b]) => b.removeAttribute("aria-disabled")); notice(`${name} 로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.`); }
  });
}

/* 이미 로그인한 교사는 홈으로 */
try {
  const st = await getAuthState();
  if (st.status !== "signed_out") location.replace(PATHS.home);
} catch {
  notice(REASONS.network);
}
