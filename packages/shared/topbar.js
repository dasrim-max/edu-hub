// 공통 상단 바. 앱 이름, 사용자 이름·역할, 로그아웃. 앱이 버튼을 더 붙일 수 있다.
import { SERVICE_NAME, PATHS } from "./config.js";
import { h, ensureStyle } from "./ui.js";

export function mountTopBar(target, { appName = "", hub }) {
  ensureStyle();
  const host = typeof target === "string" ? document.querySelector(target) : target;
  if (!host) throw new Error("mountTopBar: 상단 바를 넣을 요소를 찾지 못했습니다");
  const actions = h("span", { class: "hub-actions", style: "display:inline-flex;gap:.5rem" });
  const bar = h("div", { class: "hub-bar", role: "banner" },
    h("a", { class: "hub-home", href: PATHS.home, text: SERVICE_NAME }),
    appName && h("span", { class: "hub-app", text: appName }),
    h("span", { class: "hub-spacer" }),
    actions,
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
