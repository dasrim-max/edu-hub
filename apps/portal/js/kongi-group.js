// 할 일 콩이 그룹 초대 화면(/kongi-group.html#g=<그룹 코드>). 서버를 부르지 않는다(코드는 # 뒤라 서버로 가지 않음).
// 코드 정리 규칙은 apps/kongi-memo/js/kcrypto.js 의 normalizeRecoveryCode 와 같다(24글자 Crockford base32).
const $ = (s) => document.querySelector(s);
const show = (name) => document.querySelectorAll("[data-kg-view]").forEach((v) => { v.hidden = v.dataset.kgView !== name; });

const m = location.hash.match(/(?:^#|&)g=([0-9A-Za-z-]{24,40})(?:&|$)/);
const raw = m ? m[1].toUpperCase().replace(/-/g, "").replace(/O/g, "0").replace(/[IL]/g, "1") : "";
const code = /^[0-9A-HJKMNP-TV-Z]{24}$/.test(raw) ? raw.match(/.{4}/g).join("-") : null;

if (!code) show("none");
else {
  $("[data-kg-code]").textContent = code;
  show("code");
  $("[data-kg-copy]").onclick = async () => {
    $("[data-kg-copied]").hidden = true; $("[data-kg-copyfail]").hidden = true;
    try { await navigator.clipboard.writeText(code); $("[data-kg-copied]").hidden = false; }
    catch { $("[data-kg-copyfail]").hidden = false; }
  };
}
