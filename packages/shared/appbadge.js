// 앱 이름표: 쌤허브가 띄운 앱 창(launch=hub, 단독 실행·수업 흐름 모두)의 왼쪽 위에 늘 떠 있는 "앱 이름 + 버전".
//   - 모든 앱이 같은 자리·같은 모양(쌤허브 공통 밝은 유리, 앱 스타일을 따라가지 않음). 접히지 않는다.
//   - 앱은 이 자리를 비워 두고 자기 메뉴·제목·점수를 배치한다: 너비·높이를 CSS 변수로 알려 준다
//       <html data-ss-appbadge> + --ss-appbadge-w(이름표 오른쪽 끝 + 여백), --ss-appbadge-h(이름표 아래 끝 + 여백)
//       예) .my-bar { padding-left: var(--ss-appbadge-w, 16px); }   이름표가 없는 화면에서는 기본값이 쓰인다
//   - 앱 버튼(addAction)은 이름표 오른쪽에 같은 유리로 붙는다.
//   - 틀(iframe) 안·학생 화면에는 넣지 않는다(initHub 가 판단).
import { h } from "./ui.js";
import { versionLabel } from "./util.js";
import { ensureDesignCss } from "./design.js";
import { SERVICE_NAME } from "./config.js";

let badge = null;

/** 이름표를 띄운다(한 번만). 돌려주는 값: { el, addAction(label, onClick) } */
export function mountAppBadge({ name = "", version = "", icon = "" } = {}) {
  if (badge) return badge;
  ensureDesignCss({ app: true });
  const ver = versionLabel(version);
  const acts = h("span", { class: "ss-appbadge__acts" });
  const el = h("div", { class: "ss-appbadge", role: "banner", "aria-label": `${name}${ver ? " " + ver : ""} · ${SERVICE_NAME}` },
    icon && !/^(\/|https:\/\/)/.test(icon) && h("span", { class: "ss-appbadge__icon", "aria-hidden": "true", text: icon }),
    name && h("span", { class: "ss-appbadge__name", text: name }),
    ver && h("span", { class: "ss-badge ss-appbadge__ver", text: ver }),
    acts);
  document.body.append(el);
  const root = document.documentElement;
  root.setAttribute("data-ss-appbadge", "");
  // 앱이 비워 둘 자리: 이름표(버튼 포함)의 실제 크기를 재서 알려 준다
  const measure = () => {
    const r = el.getBoundingClientRect();
    root.style.setProperty("--ss-appbadge-w", `${Math.ceil(r.right + 10)}px`);
    root.style.setProperty("--ss-appbadge-h", `${Math.ceil(r.bottom + 8)}px`);
  };
  measure();
  if (typeof ResizeObserver === "function") new ResizeObserver(measure).observe(el);
  addEventListener("resize", measure);
  document.fonts?.ready?.then(measure);
  // 브라우저 탭 제목에도 이름·버전
  if (name) document.title = `${name}${ver ? " " + ver : ""} · ${SERVICE_NAME}`;
  badge = {
    el,
    /** 앱 전용 버튼(예: 학생 초대)을 이름표 오른쪽에 붙인다 */
    addAction(label, onClick) {
      const b = h("button", { class: "ss-appbadge__btn", type: "button", text: label, onclick: onClick });
      acts.append(b); measure();
      return b;
    },
  };
  return badge;
}

/** 이미 띄운 이름표(없으면 null) */
export const appBadge = () => badge;
