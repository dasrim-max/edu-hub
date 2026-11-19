// 새 디자인(packages/shared/ui)의 공통 스타일을 쓰는 도우미.
// 앱 화면처럼 디자인 CSS 를 직접 불러오지 않은 곳에서 공통 팝업(학생 초대 창, 자동 로그아웃 경고)을 띄울 때 쓴다.
const UI_CSS = ["/shared/ui/css/tokens.css", "/shared/ui/css/components.css"];
let loading = null;

/** tokens.css·components.css 가 없으면 <head> 맨 앞에 넣는다(앱 CSS 가 이기도록). 다 불러오면(최대 1.5초) 끝난다.
 *  tokens.css 는 쌤허브 화면을 어두운 색 구성(color-scheme)으로 두므로, 앱 화면에서는 앱의 원래 값을 지켜 준다. */
export function ensureDesignCss() {
  if (loading) return loading;
  const have = new Set([...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute("href")));
  const missing = UI_CSS.filter((href) => !have.has(href));
  if (!missing.length) return (loading = Promise.resolve());
  const root = document.documentElement;
  const prevScheme = getComputedStyle(root).colorScheme || "normal";
  const waits = [];
  for (const href of [...missing].reverse()) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = href;
    waits.push(new Promise((ok) => { l.onload = ok; l.onerror = ok; }));
    document.head.insertBefore(l, document.head.firstChild);
  }
  if (missing.includes(UI_CSS[0])) root.style.colorScheme = prevScheme;
  return (loading = Promise.race([Promise.all(waits), new Promise((ok) => setTimeout(ok, 1500))]));
}
