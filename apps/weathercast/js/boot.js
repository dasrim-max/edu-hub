// 앱 입구. 지금은 쌤허브에 등록하지 않고 단독으로 쓴다: 로그인 없이 바로 열린다.
// 나중에 쌤허브에 등록하면 학생은 참여 코드로 들어온 세션(?as=student&c=…, initStudent)으로 들어온다.
// 찍은 영상은 서버에 올리지 않고 이 태블릿에만 저장한다.
import { APP_SLUG } from "./data.js";
import { startApp } from "./app.js";
import { setupOffline } from "./offline.js";

const $ = (s) => document.querySelector(s);

// '앱으로 설치' 단추: 설치할 수 있을 때만 보이고, 이미 설치한 앱으로 열었으면 숨긴다
(function installButton() {
  const btn = $("[data-wc-install]");
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const show = () => { btn.hidden = !(window.__wcInstall && !standalone()); };
  document.addEventListener("wc:installable", show);
  show();
  btn.addEventListener("click", async () => {
    const e = window.__wcInstall;
    if (!e) return;
    e.prompt();
    const r = await e.userChoice.catch(() => null);
    window.__wcInstall = null; show();
    if (r?.outcome === "accepted") window.SSUI?.toast?.("설치했어요. 홈 화면의 '기상캐스터' 아이콘으로 열어요.", { timeout: 6000 });
  });
  addEventListener("appinstalled", () => { window.__wcInstall = null; show(); });
})();

async function main() {
  const q = new URLSearchParams(location.search);
  let ctx = { role: "standalone" };
  if (q.get("as") === "student") {
    const { initStudent } = await import("/shared/index.js");
    const { APP_ENTRY_ID } = await import("/shared/config.js");
    const me = await initStudent({ appSlug: APP_SLUG, contentId: q.get("c") || APP_ENTRY_ID });
    ctx = { role: "student", studentName: me.name, keepAlive: () => me.idle?.extend?.() };
  }
  $('[data-view="loading"]').hidden = true;
  await startApp(ctx);
  // 오프라인 저장: 처음 한 번 인터넷으로 열면 그 뒤로는 인터넷 없이도 열린다
  setupOffline(() => window.SSUI?.toast?.("이제 인터넷 없이도 열 수 있어요. 크롬 메뉴의 '홈 화면에 추가'로 앱처럼 쓸 수 있어요.", { timeout: 7000 }));
}

main().catch((e) => {
  console.error(e);
  $('[data-view="loading"]').hidden = true;
  $('[data-view="fatal"]').hidden = false;
  $("[data-wc-fatal-msg]").textContent = "앱을 열지 못했어요. 인터넷 연결을 확인하고 '다시 시도'를 눌러 주세요.";
});
$("[data-wc-reload]").addEventListener("click", () => location.reload());
