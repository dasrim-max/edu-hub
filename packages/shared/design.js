// 새 디자인(packages/shared/ui)의 공통 스타일을 쓰는 도우미.
//  - ensureDesignCss(): 앱 화면처럼 디자인 CSS 를 직접 불러오지 않은 곳에서 공통 팝업(학생 초대 창, 자동 로그아웃 경고)·앱 상단 바를 띄울 때
//  - setAppStyle(code): 관리자 앱 등록 표의 "스타일 번호"(목록: /shared/app-styles.js)를 앱 화면 최상위 요소(<html>)의 data-app-style 로 넣는다
// 불러오는 순서: tokens → components → fonts(쿠키런) → skin-apple(v1.0) → app-styles → app-window.
//   skin-apple 과 app-styles 는 둘 다 맨 위 요소에 변수를 두므로(같은 우선순위), 앱 스타일이 뒤에 와야 앱 스타일 번호가 이긴다.
const ORDER = [
  "/shared/ui/css/tokens.css", "/shared/ui/css/components.css",
  "/shared/ui/css/fonts.css", "/shared/ui/css/skin-apple.css",
  "/shared/ui/css/app-styles.css", "/shared/ui/css/app-window.css",
];
const BASE = ORDER.slice(0, 4);
// 앱 스타일에 쓰인 글꼴(README 2번). 앱 스타일이 있을 때만 불러온다
const APP_FONTS = "https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Do+Hyeon&family=Gaegu:wght@400;700&family=Gowun+Batang:wght@400;700&family=Gowun+Dodum&family=Hi+Melody&family=Jua&display=swap";
import { isAppStyle } from "./app-styles.js";
const loading = new Map();

const linkFor = (href) => [...document.querySelectorAll('link[rel="stylesheet"]')].find((l) => l.getAttribute("href") === href);

/** 없는 CSS 를 ORDER 순서를 지켜 넣는다. 앞 파일이 있으면 그 바로 뒤, 없으면 <head> 맨 앞(앱 CSS 가 이기도록. 공통 규칙은 :where 라 우선순위 0) */
function addCss(hrefs) {
  const missing = hrefs.filter((href) => !linkFor(href));
  const waits = [];
  for (const href of missing) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = href;
    waits.push(new Promise((ok) => { l.onload = ok; l.onerror = ok; }));
    const prev = ORDER.slice(0, ORDER.indexOf(href)).reverse().map(linkFor).find(Boolean);
    if (prev) prev.after(l); else document.head.insertBefore(l, document.head.firstChild);
  }
  return { missing, done: Promise.race([Promise.all(waits), new Promise((ok) => setTimeout(ok, 1500))]) };
}

/** 공통 CSS(app: true 면 앱 스타일·앱 창 CSS 도)가 없으면 넣는다. 다 불러오면(최대 1.5초) 끝난다.
 *  tokens.css·skin-apple.css 는 쌤허브 화면의 색 구성(color-scheme)을 정하므로, 앱 화면에서는 앱의 원래 값을 지켜 준다. */
export function ensureDesignCss({ app = false } = {}) {
  const key = app ? "app" : "base";
  if (loading.has(key)) return loading.get(key);
  const root = document.documentElement;
  const prevScheme = getComputedStyle(root).colorScheme || "normal";
  const { missing, done } = addCss(app ? ORDER : BASE);
  if (missing.includes(ORDER[0]) && !root.style.colorScheme) root.style.colorScheme = prevScheme;
  loading.set(key, done);
  return done;
}

/** 앱 스타일 번호를 <html data-app-style> 로 넣고, 앱 스타일 CSS·글꼴을 불러온다. 번호가 없거나 이상하면 아무것도 하지 않는다 */
export function setAppStyle(code) {
  if (!isAppStyle(code)) return false;   // 비었거나 목록에서 지운 번호면 기본(애플) 스타일
  document.documentElement.setAttribute("data-app-style", code);
  ensureDesignCss({ app: true });
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href === APP_FONTS)) {
    const f = document.createElement("link"); f.rel = "stylesheet"; f.href = APP_FONTS; document.head.append(f);
  }
  return true;
}
