/* theme.js — 교사 개인 화면 설정. <head> 안에서 CSS 보다 먼저 불러오면 깜빡임이 없어요.
   1) 화면 색상(팔레트): 어두운 A·B·C(기본 C) + 밝은 D·E·F  → <html data-ss-palette="…">
   2) 홈 앱 목록 방식: quick(기본, 빠른 시작 + 순위 목록) · tiles(분류 타일 + 카드 격자) · shelf(분류별 선반)
                                                           → <html data-ss-home="…">
   교사가 고른 값은 계정에 저장하는 것이 원칙이고, 서버 값이 없을 때만 이 브라우저(localStorage)의 값을 써요. */
(function () {
  var root = document.documentElement;
  var PAL_KEY = 'ssaem-palette', HOME_KEY = 'ssaem-home-layout';
  var PALS = ['a', 'b', 'c', 'd', 'e', 'f'];
  var HOMES = ['quick', 'tiles', 'shelf', 'catalog'];

  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function applyPal(p) {
    if (p && p !== 'c' && PALS.indexOf(p) > -1) root.setAttribute('data-ss-palette', p);
    else root.removeAttribute('data-ss-palette');
  }
  function applyHome(h) { root.setAttribute('data-ss-home', HOMES.indexOf(h) > -1 ? h : 'quick'); }

  window.SSTheme = {
    list: PALS,
    get: function () { return root.getAttribute('data-ss-palette') || 'c'; },
    /* 개발 시: set() 안에서 서버에 저장하는 요청을 함께 보내세요. */
    set: function (p) {
      if (PALS.indexOf(p) < 0) p = 'c';
      applyPal(p); store(PAL_KEY, p);
      document.dispatchEvent(new CustomEvent('ss:palette', { detail: p }));
    },
    homeList: HOMES,
    getHome: function () { return root.getAttribute('data-ss-home') || 'quick'; },
    /* 개발 시: setHome() 안에서 서버에 저장하는 요청을 함께 보내세요. */
    setHome: function (h) {
      if (HOMES.indexOf(h) < 0) h = 'quick';
      applyHome(h); store(HOME_KEY, h);
      document.dispatchEvent(new CustomEvent('ss:home', { detail: h }));
    }
  };
  applyPal(read(PAL_KEY));
  applyHome(read(HOME_KEY));
})();
