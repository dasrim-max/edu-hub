// 앱 입구: 공통 입구 initApp(/shared/app.js)이 주소를 보고 셋 중 하나로 연다(찍은 영상은 서버에 올리지 않고 이 기기에만 저장한다).
//   1) 쌤허브 교사: 앱 목록·수업 흐름이 연 창(launch=hub, flow=) → 로그인·앱 이름표·앱 스타일·수업 흐름 위젯
//   2) 학생: 참여 코드로 들어온 세션(?as=student&c=…) → 학생 세션·자동 로그아웃
//   3) 단독(guest): 그 밖의 주소(미리보기 주소로 다른 선생님께 공개한 것 포함) → 로그인 없이 바로. 인터넷 없이도 열린다
//      (guest: true 는 로그인 전환 때 지울 예정 — 그때는 그 밖의 주소도 로그인 화면으로 간다)
// /shared/index.js(로그인·Supabase)는 교사·학생일 때만 initApp 이 불러오므로, 단독 실행은 인터넷 없이도 열린다.
import { initApp } from "/shared/app.js";
import { APP_ENTRY_ID } from "/shared/config.js";
import { APP_SLUG, APP_VERSION } from "./data.js";
import { migrateOldStorage } from "./store.js";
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
  $(".wc-ver").textContent = `v${APP_VERSION}`;   // 단독 실행 때 앱 이름 옆 버전(쌤허브 창은 앱 이름표가 보여 줌)
  await migrateOldStorage();   // v2.0 까지 쓰던 저장 자리(weathercast:draft 등)를 한 번 옮긴다
  const app = await initApp({ appSlug: APP_SLUG, appVersion: APP_VERSION, appHome: "./", guest: true });
  let ctx = { role: "standalone" };
  if (app.role === "student") {
    ctx = { role: "student", studentName: app.me.nickname || app.me.label, keepAlive: () => app.me.idle?.extend?.() };
    $("[data-wc-install]").remove();   // 학생 화면에는 설치 단추를 두지 않는다
  } else if (app.role === "teacher") {
    const hub = app.hub;
    ctx = { role: "teacher", invite: () => hub.openInvite({ appSlug: APP_SLUG, contentId: APP_ENTRY_ID, title: "기상캐스터 스튜디오" }) };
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
