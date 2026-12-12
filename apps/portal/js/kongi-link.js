// 할 일 콩이 [쌤허브 연결] 화면(/kongi-link.html?c=<한 번용 번호>). 서버 규칙: docs/콩이-동기화-서버.md
//  1. requireTeacher: 로그인 안 했으면 로그인 → (처음이면 가입 동의) → 교사 인증 전이면 인증 화면 → 이 주소로 돌아온다
//  2. 번호로 연결할 기기 이름을 보여 주고 [연결] → 서버 함수 kongi-sync(link_approve)
//  3. 콩이가 번호 + 비밀로 기다리다가(link_poll) 기기 출입증을 받아 간다. 이 화면은 출입증을 보지 않는다
import { requireTeacher } from "/shared/index.js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "/shared/config.js";

const $ = (s) => document.querySelector(s);
const code = new URLSearchParams(location.search).get("c") || "";
const show = (name) => document.querySelectorAll("[data-kl-view]").forEach((v) => { v.hidden = v.dataset.klView !== name; });

async function call(st, body) {
  const { data: { session } } = await st.sb.auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/kongi-sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session?.access_token || ""}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && data.status !== "expired") throw Object.assign(new Error(data.message || "연결 정보를 읽지 못했어요."), { status: res.status });
  return data;
}

function fatal(msg) { $("[data-kl-fatal]").textContent = msg; show("error"); }

async function start() {
  show("loading");
  if (!/^[A-Za-z0-9_-]{32}$/.test(code)) { show("expired"); $("[data-kl-expired]").textContent = "연결 번호가 없어요. 콩이에서 [쌤허브 연결]을 눌러 이 화면을 열어 주세요."; return; }
  const st = await requireTeacher();
  let info;
  try { info = await call(st, { action: "link_info", code }); }
  catch (e) { fatal(e.message + " 잠시 뒤 다시 시도해 주세요."); return; }
  if (info.status === "expired") { show("expired"); return; }
  if (info.status === "approved") { show("done"); return; }
  $("[data-kl-name]").textContent = info.name || "할 일 콩이";
  show("ask");
  const ok = $("[data-kl-ok]"), err = $("[data-kl-error]");
  ok.onclick = async () => {
    ok.disabled = true; err.hidden = true;
    try {
      const r = await call(st, { action: "link_approve", code });
      if (r.status === "expired") show("expired"); else show("done");
    } catch (e) {
      err.textContent = e.message; err.hidden = false; ok.disabled = false;
    }
  };
}

$("[data-kl-retry]").addEventListener("click", start);
start();
