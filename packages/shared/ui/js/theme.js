/* theme.js — 교사 개인 화면 설정. <head> 안에서 CSS 보다 먼저 불러오면 깜빡임이 없어요.
   1) 화면 색상(팔레트): 어두운 A·B·C(기본 C) + 밝은 D·E·F  → <html data-ss-palette="…">
   2) 홈 앱 목록 방식: quick(기본, 빠른 시작 + 순위 목록) · tiles(분류 타일 + 카드 격자) · shelf(분류별 선반)
                                                           → <html data-ss-home="…">
   3) 쌤허브가 띄운 앱 창이면 처음부터 <html data-ss-appbadge>(앱 이름표 자리)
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

  /* 3) 앱 이름표 자리: 쌤허브가 띄운 앱 창(launch=hub, 이 탭에 기억된 값 포함)이면 처음부터 <html data-ss-appbadge> 를 붙인다.
        이름표(/shared/appbadge.js)는 앱 코드를 다 불러온 뒤에 뜨므로, 그 사이 앱 제목이 보였다가 바뀌거나 메뉴가 덜컥 움직이지 않게.
        틀(iframe) 안·학생 화면(as=student)은 이름표가 없으므로 붙이지 않는다. 기준은 /shared/embed.js 의 isLaunchedFromHub 와 같다 */
  try {
    var qs = new URLSearchParams(location.search);
    var launched = qs.get('launch') === 'hub' || sessionStorage.getItem('hub:launch') === '1';
    if (launched && qs.get('as') !== 'student' && window.self === window.top) root.setAttribute('data-ss-appbadge', '');
  } catch (e) {}
})();
