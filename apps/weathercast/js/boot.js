// 앱 입구. 교사는 쌤허브 로그인(initHub), 학생은 참여 코드로 들어온 세션(?as=student&c=…, initStudent).
// 수업 흐름 없이도 단독 실행된다. 찍은 영상은 서버에 올리지 않고 이 태블릿에만 저장한다.
import { initHub, initStudent } from "/shared/index.js";
import { APP_ENTRY_ID } from "/shared/config.js";
import { APP_SLUG, APP_NAME } from "./data.js";
import { startApp } from "./app.js";

const $ = (s) => document.querySelector(s);

async function main() {
  const q = new URLSearchParams(location.search);
  let ctx;
  if (q.get("as") === "student") {
    const me = await initStudent({ appSlug: APP_SLUG, contentId: q.get("c") || APP_ENTRY_ID });
    ctx = { role: "student", studentName: me.name, keepAlive: () => me.idle?.extend?.() };
  } else {
    const hub = await initHub({ appSlug: APP_SLUG });
    ctx = { role: "teacher", invite: () => hub.openInvite({ appSlug: APP_SLUG, contentId: APP_ENTRY_ID, title: APP_NAME }) };
  }
  $('[data-view="loading"]').hidden = true;
  await startApp(ctx);
}

main().catch((e) => {
  console.error(e);
  $('[data-view="loading"]').hidden = true;
  $('[data-view="fatal"]').hidden = false;
  $("[data-wc-fatal-msg]").textContent = "앱을 열지 못했어요. 인터넷 연결을 확인하고 '다시 시도'를 눌러 주세요.";
});
$("[data-wc-reload]").addEventListener("click", () => location.reload());
