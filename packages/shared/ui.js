// 아주 작은 화면 도구. 사용자가 입력한 글자는 항상 textContent/createTextNode로만 넣는다(innerHTML 사용 안 함).
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

// 최소한의 스타일. :where()로 우선순위를 0으로 두어 앱의 CSS가 항상 이긴다.
// 색·모양은 CSS 변수(--hub-*)로 바꿀 수 있다.
const CSS = `
:where(.hub-bar){display:flex;align-items:center;gap:.75rem;padding:.5rem 1rem;box-sizing:border-box;width:100%;
  background:var(--hub-bar-bg,#fff);color:var(--hub-bar-fg,#222);border-bottom:1px solid var(--hub-line,#d8d8d8);font:var(--hub-font,16px/1.4 system-ui,sans-serif)}
:where(.hub-bar a){color:inherit;text-decoration:none;font-weight:700}
:where(.hub-spacer){flex:1}
:where(.hub-app){color:var(--hub-muted,#667)}
:where(.hub-links){display:none;gap:.1rem}
:where(.hub-links a),:where(.hub-menu-list a){display:block;padding:.3rem .6rem;border-radius:8px;font-weight:500;color:inherit;text-decoration:none}
:where(.hub-links a:hover),:where(.hub-links a[aria-current]),:where(.hub-menu-list a:hover),:where(.hub-menu-list a[aria-current]){background:var(--hub-badge-bg,#eef2ff)}
:where(.hub-menu){position:relative}
:where(.hub-menu summary){list-style:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-width:40px;padding:.3rem .6rem}
:where(.hub-menu summary)::-webkit-details-marker{display:none}
:where(.hub-menu-list){position:absolute;right:0;top:calc(100% + 6px);min-width:150px;display:flex;flex-direction:column;background:var(--hub-bg,#fff);border:1px solid var(--hub-line,#d8d8d8);border-radius:12px;padding:.35rem;box-shadow:0 8px 24px rgba(0,0,0,.12);z-index:50}
:where(.hub-menu-list a){padding:.55rem .8rem}
@media (min-width:720px){ :where(.hub-links){display:flex} :where(.hub-menu){display:none} }
@media (max-width:719px){ :where(.hub-user){display:none} }
:where(.hub-badge){padding:.1rem .5rem;border-radius:999px;background:var(--hub-badge-bg,#eef2ff);color:var(--hub-badge-fg,#334);font-size:.85em}
:where(.hub-btn){font:inherit;padding:.45rem .9rem;border:1px solid var(--hub-line,#bbb);border-radius:8px;background:var(--hub-btn-bg,#fff);color:var(--hub-btn-fg,#222);cursor:pointer;min-height:40px}
:where(.hub-btn.hub-primary){background:var(--hub-accent,#2f5fd0);border-color:var(--hub-accent,#2f5fd0);color:#fff}
:where(.hub-btn[disabled]){opacity:.5;cursor:default}
:where(.hub-dialog){font:var(--hub-font,16px/1.5 system-ui,sans-serif);color:var(--hub-fg,#222);background:var(--hub-bg,#fff);border:1px solid var(--hub-line,#ccc);border-radius:14px;padding:1.25rem;width:min(92vw,480px);box-sizing:border-box}
:where(.hub-dialog)::backdrop{background:rgba(0,0,0,.45)}
:where(.hub-dialog h2){margin:0 0 .25rem;font-size:1.2em}
:where(.hub-muted){color:var(--hub-muted,#667);font-size:.9em}
:where(.hub-row){display:flex;gap:.5rem;align-items:center;margin:.6rem 0;flex-wrap:wrap}
:where(.hub-input){font:inherit;flex:1;min-width:0;padding:.5rem;border:1px solid var(--hub-line,#bbb);border-radius:8px;box-sizing:border-box}
:where(.hub-qr){display:flex;justify-content:center;margin:.75rem 0}
:where(.hub-qr svg){width:min(60vw,220px);height:auto;background:#fff}
:where(.hub-qr.hub-off svg){opacity:.25}
:where(.hub-error){color:var(--hub-error,#b00020)}
:where(.hub-ok){color:var(--hub-okc,#0a7d3b)}
`;
export function ensureStyle() {
  if (document.getElementById("hub-style")) return;
  const s = document.createElement("style");
  s.id = "hub-style";
  s.textContent = CSS;
  document.head.append(s);
}
