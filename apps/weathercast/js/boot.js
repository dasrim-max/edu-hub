// 앱 입구. 세 가지로 열린다(찍은 영상은 서버에 올리지 않고 이 기기에만 저장한다).
//   1) 쌤허브 교사: 앱 목록·수업 흐름이 연 창(주소 launch=hub, flow=) → initHub(로그인·앱 스타일·수업 흐름 위젯)
//   2) 학생: 참여 코드로 들어온 세션(?as=student&c=…) → initStudent(자동 로그아웃 포함)
//   3) 단독: 그 밖의 주소(미리보기 주소로 다른 선생님께 공개한 것 포함) → 로그인 없이 바로 열린다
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
    $("[data-wc-install]").hidden = true; $("[data-wc-install]").remove();   // 학생 화면에는 설치 단추를 두지 않는다
  } else if (q.get("launch") === "hub" || q.has("flow")) {
    const { initHub } = await import("/shared/index.js");
    const { APP_ENTRY_ID } = await import("/shared/config.js");
    const hub = await initHub({ appSlug: APP_SLUG, appVersion: "2.0" });   // 쌤허브 앱 창: 왼쪽 위 앱 이름표(이름 + v2.0)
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
