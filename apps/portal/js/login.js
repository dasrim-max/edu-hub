// 교사 로그인: 카카오 또는 구글 로그인을 시작하고, 로그인에서 돌아오면 원래 가려던 곳(기본: 교사 홈)으로 보낸다.
// 처음 로그인한 교사(인증 전)는 교사 홈이 교사 인증 화면으로 보낸다.
import { getAuthState, signInWithKakao, signInWithGoogle, takeNext, rememberNext } from "/shared/index.js";
import { sanitizeNext } from "/shared/util.js";
import { GOOGLE_LOGIN } from "/shared/config.js";

const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const h = new URLSearchParams(location.hash.slice(1));
const alertBox = $("[data-login-error]");
const say = (t) => { alertBox.textContent = t; alertBox.hidden = !t; };

if (q.get("next")) rememberNext(q.get("next"));
// 카카오·구글·Supabase 가 실패를 주소에 실어 돌려보낸 경우
if (q.get("error") || h.get("error")) say("로그인에 실패했어요. 잠시 뒤에 다시 시도해 주세요.");

// 개인정보 수집·이용 동의는 여기서 묻지 않는다: 처음 가입한 교사(또는 처리방침이 바뀐 뒤)만 로그인 뒤 동의 화면에서 한 번(requireTeacher → /consent.html)
// 구글 로그인은 config.js 의 GOOGLE_LOGIN 이 켜졌을 때만(단추는 처음에 숨겨 둠)
if (GOOGLE_LOGIN) { $("[data-google]").hidden = false; document.querySelectorAll("[data-login-names]").forEach((el) => { el.textContent = "카카오나 구글로"; }); }
const btns = [["[data-kakao]", signInWithKakao, "카카오"], ...(GOOGLE_LOGIN ? [["[data-google]", signInWithGoogle, "구글"]] : [])];
for (const [sel, start, name] of btns) {
  const btn = $(sel);
  btn.addEventListener("click", async () => {
    btns.forEach(([s]) => { $(s).disabled = true; }); say("");
    try { await start(sanitizeNext(q.get("next"))); }
    catch { btns.forEach(([s]) => { $(s).disabled = false; }); say(`${name} 로그인을 시작하지 못했어요. 잠시 뒤에 다시 시도해 주세요.`); }
  });
}

try {
  const st = await getAuthState();
  if (st.status !== "signed_out") location.replace(takeNext());
} catch {
  say("연결에 문제가 있어요. 잠시 후 새로고침해 주세요.");
}
