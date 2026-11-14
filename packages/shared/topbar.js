// 공통 상단 바. 앱 이름, 사용자 이름·역할, 로그아웃. 앱이 버튼을 더 붙일 수 있다.
import { SERVICE_NAME, PATHS } from "./config.js";
import { h, ensureStyle } from "./ui.js";

export function mountTopBar(target, { appName = "", hub }) {
  ensureStyle();
  const host = typeof target === "string" ? document.querySelector(target) : target;
  if (!host) throw new Error("mountTopBar: 상단 바를 넣을 요소를 찾지 못했습니다");
  const actions = h("span", { class: "hub-actions", style: "display:inline-flex;gap:.5rem" });
  // 공통 메뉴: 모든 앱에서 학생 명단·내 정보로 바로 갈 수 있다. 좁은 화면에서는 ☰ 버튼 뒤로 접힌다
  const links = [["학생 명단", PATHS.students], ["내 정보", PATHS.me]];
  if (hub.profile.role === "admin") links.push(["관리자", PATHS.admin]);
  const nav = h("nav", { class: "hub-nav", "aria-label": "공통 메뉴" },
    h("details", { class: "hub-menu" },
      h("summary", { class: "hub-btn", "aria-label": "메뉴", text: "☰" }),
      h("div", { class: "hub-menu-list" }, links.map(([t, href]) => h("a", { href, text: t, "aria-current": location.pathname === href ? "page" : null }))),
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
    addAction(label, onClick) {
      const b = h("button", { class: "hub-btn", type: "button", text: label, onclick: onClick });
      actions.append(b);
      return b;
    },
  };
}
