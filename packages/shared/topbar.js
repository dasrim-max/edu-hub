// 공통 상단 바. 앱 이름, 사용자 이름·역할, 로그아웃. 앱이 버튼을 더 붙일 수 있다.
import { SERVICE_NAME, PATHS } from "./config.js";
import { h, ensureStyle } from "./ui.js";
import { isSlimChrome } from "./embed.js";

export function mountTopBar(target, { appName = "", hub }) {
  ensureStyle();
  const host = typeof target === "string" ? document.querySelector(target) : target;
  if (!host) throw new Error("mountTopBar: 상단 바를 넣을 요소를 찾지 못했습니다");
  const actions = h("span", { class: "hub-actions", style: "display:inline-flex;gap:.5rem" });
  const addAction = (label, onClick) => {
    const b = h("button", { class: "hub-btn", type: "button", text: label, onclick: onClick });
    actions.append(b);
    return b;
  };
  // 수업 흐름 틀 안이거나 쌤허브가 별도 창으로 띄운 앱: 서비스 이름·메뉴·로그아웃은 쌤허브 창에 있으므로 앱 전용 버튼만 보여 준다(버튼이 없으면 줄 자체를 숨김)
  if (isSlimChrome()) {
    const slim = h("div", { class: "hub-bar", style: "display:none" }, h("span", { class: "hub-spacer" }), actions);
    host.replaceChildren(slim);
    return { el: slim, addAction(label, onClick) { slim.style.display = ""; return addAction(label, onClick); } };
  }
  // 공통 메뉴: 모든 앱에서 학생 명단·내 정보로 바로 갈 수 있다. 좁은 화면에서는 ☰ 버튼 뒤로 접힌다
  const links = [["학생 명단", PATHS.students], ["내 정보", PATHS.me]];
  if (hub.profile.role === "admin") links.push(["관리자", PATHS.admin]);
  const linkEls = () => links.map(([t, href]) => h("a", { href, text: t, "aria-current": location.pathname === href ? "page" : null }));
  // 넓은 화면: 링크를 그대로 나열. 좁은 화면: 닫힌 <details>는 내용을 숨기므로 ☰ 메뉴 안에 따로 넣는다(CSS가 폭에 따라 하나만 보여 줌)
  const nav = h("nav", { class: "hub-nav", "aria-label": "공통 메뉴" },
    h("div", { class: "hub-links" }, linkEls()),
    h("details", { class: "hub-menu" },
      h("summary", { class: "hub-btn", "aria-label": "메뉴", text: "☰" }),
      h("div", { class: "hub-menu-list" }, linkEls()),
    ),
  );
  const bar = h("div", { class: "hub-bar", role: "banner" },
    h("a", { class: "hub-home", href: PATHS.home, text: SERVICE_NAME }),
    appName && h("span", { class: "hub-app", text: appName }),
    h("span", { class: "hub-spacer" }),
    actions,
    nav,
    h("span", { class: "hub-user", text: hub.profile.display_name || "(이름 없음)" }),
    h("span", { class: "hub-badge", text: hub.profile.role === "admin" ? "관리자" : "교사" }),
    h("button", { class: "hub-btn", type: "button", text: "로그아웃", onclick: () => hub.logout() }),
  );
  host.replaceChildren(bar);
  return {
    el: bar,
    /** 앱 전용 버튼을 상단 바에 추가한다 */
    addAction,
  };
}
