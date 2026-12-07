// 개인정보 수집·이용 동의 화면. 지금 판(PRIVACY_VERSION)에 동의하지 않은 교사만 이 화면을 본다(requireTeacher·교사 인증 화면이 보냄).
// 로그인 화면에서는 동의를 묻지 않는다: 처음 가입한 교사는 로그인 뒤 여기서 한 번, 그 뒤에는 처리방침 판이 바뀔 때만 다시 본다.
//  - 처음 가입(동의 기록 없음): 동의하면 가입을 마치고 원래 가려던 곳으로, 동의하지 않으면 방금 만든 계정을 지우고 첫 화면으로(가입 취소)
//  - 처리방침이 바뀜(예전 판에 동의): 동의하면 계속, 동의하지 않으면 로그아웃(계정은 그대로. 탈퇴는 내 정보 화면)
import { getAuthState, goToLogin, logout, agreePrivacy, deleteAccount } from "/shared/index.js";
import { consentBox } from "/shared/privacy.js";
import { ask } from "/shared/dialog.js";
import { PATHS, PRIVACY_VERSION } from "/shared/config.js";
import { privacyState, sanitizeNext } from "/shared/util.js";

const $ = (s) => document.querySelector(s);
const next = sanitizeNext(new URLSearchParams(location.search).get("next"), PATHS.home);
const errBox = $("[data-consent-error]"), okBtn = $("[data-consent-ok]"), noBtn = $("[data-consent-no]");
const say = (t) => { errBox.textContent = t; errBox.hidden = !t; };

const { el, checkbox } = consentBox({ id: "consent-agree" });
$("[data-consent-box]").replaceChildren(el);
checkbox.addEventListener("change", () => { el.classList.remove("is-missing"); say(""); });

let st = null;
let firstJoin = false; // 동의 기록이 한 번도 없는 교사 = 처음 가입
okBtn.addEventListener("click", async () => {
  if (!checkbox.checked) { el.classList.add("is-missing"); say("개인정보 수집·이용에 동의해야 계속할 수 있어요."); checkbox.focus(); return; }
  if (!st) return;
  okBtn.disabled = true; say("");
  try { await agreePrivacy(st.sb); location.replace(next); }
  catch { okBtn.disabled = false; say("동의를 저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요."); }
});
noBtn.addEventListener("click", async () => {
  if (!firstJoin) { logout(); return; }
  const yes = await ask({ title: "가입을 취소할까요?", text: "동의하지 않으면 쌤허브를 쓸 수 없어요. 방금 로그인한 계정 정보를 지우고 첫 화면으로 돌아갑니다.", ok: "가입 취소", danger: true });
  if (!yes) return;
  noBtn.disabled = okBtn.disabled = true; say("");
  let r;
  try { r = await deleteAccount(); } catch { r = { data: {} }; }
  if (!r.data?.ok) { noBtn.disabled = okBtn.disabled = false; say(r.data?.message || "가입을 취소하지 못했어요. 잠시 뒤에 다시 시도해 주세요."); return; }
  logout();
});

/* 들어올 때: 로그인 안 했으면 로그인으로, 이미 동의했거나 동의 기록 기능이 없으면 원래 가려던 곳으로 */
try {
  st = await getAuthState();
  if (st.status === "signed_out") goToLogin(location.pathname + location.search);
  else if (privacyState(st.privacy, PRIVACY_VERSION) !== "needed") location.replace(next);
  else if (st.privacy?.privacy_version) $("[data-consent-help]").textContent = "개인정보처리방침이 바뀌었어요. 바뀐 내용을 확인하고 다시 동의해 주세요.";
  else {
    firstJoin = true;
    $("[data-consent-step]").textContent = "회원 가입";
    $("[data-consent-title]").textContent = "쌤허브에 오신 것을 환영해요";
    $("[data-consent-help]").textContent = "처음 오셨네요. 가입을 마치려면 아래 개인정보 수집·이용 내용을 확인하고 동의해 주세요. 한 번 동의하면 다음 로그인부터는 묻지 않아요.";
    noBtn.textContent = "동의하지 않음(가입 취소)";
  }
} catch {
  say("연결에 문제가 있어요. 잠시 후 새로고침해 주세요.");
}
