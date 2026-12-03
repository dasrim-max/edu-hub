// 개인정보 수집·이용 동의 화면. 지금 판(PRIVACY_VERSION)에 동의하지 않은 교사만 이 화면을 본다(requireTeacher·교사 인증 화면이 보냄).
// 동의하면 계정에 기록(agree_privacy)하고 원래 가려던 곳으로, 동의하지 않으면 로그아웃한다.
import { getAuthState, goToLogin, logout, agreePrivacy } from "/shared/index.js";
import { consentBox } from "/shared/privacy.js";
import { PATHS, PRIVACY_VERSION } from "/shared/config.js";
import { privacyState, sanitizeNext } from "/shared/util.js";

const $ = (s) => document.querySelector(s);
const next = sanitizeNext(new URLSearchParams(location.search).get("next"), PATHS.home);
const errBox = $("[data-consent-error]"), okBtn = $("[data-consent-ok]");
const say = (t) => { errBox.textContent = t; errBox.hidden = !t; };

const { el, checkbox } = consentBox({ id: "consent-agree" });
$("[data-consent-box]").replaceChildren(el);
checkbox.addEventListener("change", () => { el.classList.remove("is-missing"); say(""); });

let st = null;
okBtn.addEventListener("click", async () => {
  if (!checkbox.checked) { el.classList.add("is-missing"); say("개인정보 수집·이용에 동의해야 계속할 수 있어요."); checkbox.focus(); return; }
  if (!st) return;
  okBtn.disabled = true; say("");
  try { await agreePrivacy(st.sb); location.replace(next); }
  catch { okBtn.disabled = false; say("동의를 저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요."); }
});
$("[data-consent-no]").addEventListener("click", () => logout());

/* 들어올 때: 로그인 안 했으면 로그인으로, 이미 동의했거나 동의 기록 기능이 없으면 원래 가려던 곳으로 */
try {
  st = await getAuthState();
  if (st.status === "signed_out") goToLogin(location.pathname + location.search);
  else if (privacyState(st.privacy, PRIVACY_VERSION) !== "needed") location.replace(next);
  else if (st.privacy?.privacy_version) $("[data-consent-help]").textContent = "개인정보처리방침이 바뀌었어요. 바뀐 내용을 확인하고 다시 동의해 주세요.";
} catch {
  say("연결에 문제가 있어요. 잠시 후 새로고침해 주세요.");
}
