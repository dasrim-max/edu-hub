/* applist.js — 교사 홈 "앱 목록". 교사가 내 정보에서 고른 방식으로 그려요(SSTheme.getHome()).
     quick (기본) : 자주 쓰는 앱 4개를 큰 카드로("새 활동 만들기") + 전체 앱 순위 목록
     tiles        : 위쪽 분류 탭 + 설명이 있는 앱 카드 격자 (정렬·검색)
     shelf        : 분류별 선반 + 가로 넘기기 (마우스를 좌우로 움직이면 줄이 따라 움직여요)
     catalog      : 왼쪽 분류 목록 + 오른쪽 앱 진열(사진 + 이름만, 교과서 자료실처럼)
   실제 화면(apps/portal/home.html)은 SSAppList.set(apps) 로 앱 목록(관리자 앱 등록 표의 "보임" 앱 + 이번 주 사용 횟수)을 넣어요.
     앱 하나: { n: 이름, e: 이모지, c: 색 번호 1~10, k: 'app'|'game'|'class'|'work', d: 설명, uses: 이번 주 사용 횟수, url: 여는 주소, slug, shot: 첫 화면 사진 주소(없으면 "화면 준비 중") }
   SSAppList.onLaunch = function (app) {…} 는 앱을 단독으로 열 때(새 탭) 불러요(사용 기록 남기기). */
(function () {
  'use strict';
  var box = document.querySelector('[data-applist]');
  if (!box) return;

  var CATS = [
    { k: 'app',   n: '학습용 앱',   e: '📚', c: 4, d: '설문·보드처럼 수업 시간에 학생과 함께 쓰는 도구' },
    { k: 'game',  n: '학습용 게임', e: '🎮', c: 3, d: '낱말·개념을 놀이로 익히는 게임' },
    { k: 'class', n: '학급 운영',   e: '🏫', c: 2, d: '출석, 자리, 모둠처럼 반을 꾸리는 도구' },
    { k: 'work',  n: '업무',        e: '🗂️', c: 9, d: '공지, 기록처럼 교사 업무를 돕는 도구' }
  ];
  var APPS = [];

  var st = { cat: 'all', q: '', sort: 'use' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function catOf(k) { return CATS.filter(function (c) { return c.k === k; })[0]; }
  function icon(a, size) { return '<span class="ss-icon' + (size ? ' ss-icon--' + size : '') + '" data-c="' + a.c + '" aria-hidden="true">' + a.e + '</span>'; }
  function name(a) { return esc(a.n); }
  /* 앱 카드: 첫 화면 사진 + 아래 앱 이름 */
  function shot(a) {
    return a.shot ? '<span class="ss-appcard__shot"><img src="' + esc(a.shot) + '" alt="" loading="lazy">' + (a.isNew ? '<span class="ss-appcard__tag">NEW</span>' : '') + '</span>'
      : '<span class="ss-appcard__shot ss-appcard__shot--empty"><i aria-hidden="true">' + a.e + '</i><small>화면 준비 중</small>' + (a.isNew ? '<span class="ss-appcard__tag">NEW</span>' : '') + '</span>';
  }
  function thumb(a) { return a.shot ? '<span class="ss-thumb"><img src="' + esc(a.shot) + '" alt=""></span>' : '<span class="ss-thumb ss-thumb--empty" aria-hidden="true">' + a.e + '</span>'; }
  function card(a, mod, sub) { return link(a, 'ss-appcard' + (mod ? ' ss-appcard--' + mod : ''), shot(a) + '<span class="ss-appcard__name">' + name(a) + '</span>' + (sub ? '<span class="ss-appcard__sub">' + sub + '</span>' : '')); }
  function route(a) { var n = flowsOf(a.n).length; return n ? '수업 흐름 ' + n + '개' : '단독 실행'; }
  function hit(a) { return !st.q || a.n.indexOf(st.q) > -1 || a.d.indexOf(st.q) > -1; }
  function byUse(x, y) { return y.uses - x.uses; }
  /* 앱 열기: 새 탭. 개발 시 a.url 을 실제 주소로 */
  /* 앱 링크: 누르면 routeApp() 이 정해요(수업 흐름에 있으면 그 흐름으로, 없으면 단독 실행).
     href 는 단독 실행 주소라서, 스크립트가 없어도 앱이 새 탭으로 열려요. */
  function link(a, cls, inner) { return '<a class="' + cls + '" href="' + esc(a.url) + '" target="_blank" rel="noopener" data-al-app="' + esc(a.n) + '">' + inner + '</a>'; }
  /* 항상 단독 실행(예: 새 활동 만들기) */
  function solo(a, cls, inner) { return '<a class="' + cls + '" href="' + esc(a.url) + (a.url.indexOf('?') < 0 ? '?' : '&') + 'mode=new" target="_blank" rel="noopener" data-al-solo-app="' + esc(a.n) + '">' + inner + '</a>'; }

  /* 이 앱이 들어 있는 수업 흐름(홈의 "내 수업 흐름" 줄에서 찾아요). 개발 시: 서버 데이터로 바꿔도 돼요. */
  function flowsOf(name) {
    return Array.prototype.filter.call(document.querySelectorAll('.ss-flow'), function (f) {
      return !!f.querySelector('.ss-flow__cards [data-app="' + name.replace(/"/g, '\\"') + '"]');
    }).map(function (f) { return { id: f.getAttribute('data-flow'), title: f.getAttribute('data-title'), el: f, live: f.classList.contains('ss-flow--live') }; });
  }
  function flowNote(a) { var n = flowsOf(a.n).length; return n ? ' · 수업 흐름 ' + n + '개' : ' · 단독 실행'; }
  var EMPTY = '<div class="ss-empty ss-al__empty"><b>조건에 맞는 앱이 없어요</b><span>분류나 검색어를 바꿔 보세요.</span></div>';
  var NONE = '<div class="ss-empty ss-al__empty"><b>등록된 앱이 아직 없어요</b><span>관리자가 앱을 등록하면 여기에 나타나요.</span></div>';
  var usedCats = function () { return CATS.filter(function (c) { return APPS.some(function (a) { return a.k === c.k; }); }); };

  /* ---------- quick (기본) ---------- */
  function quick() {
    if (!APPS.length) { box.innerHTML = NONE; return; }
    var top = APPS.filter(function (a) { return a.uses > 0; }).sort(byUse).slice(0, 5);
    var pills = [{ k: 'all', n: '전체' }].concat(usedCats()).map(function (c) {
      return '<button class="ss-pill" type="button" data-al-cat="' + c.k + '" aria-pressed="' + (st.cat === c.k) + '">' + c.n + '</button>';
    }).join('');
    var list = APPS.filter(function (a) { return (st.cat === 'all' || a.k === st.cat) && hit(a); }).sort(byUse);
    box.innerHTML =
      (top.length ? '<div class="ss-al__head"><h3>자주 쓰는 앱</h3><span class="ss-al__note">이번 주 사용 기록으로 5개까지</span></div>' +
      '<div class="ss-al-favs">' + top.map(function (a) {
        return '<div class="ss-al-fav">' + card(a, 'lg', '이번 주 ' + a.uses + '회 · ' + route(a)) + solo(a, 'ss-btn ss-btn--sm', '+ 새 활동') + '</div>';
      }).join('') + '</div>' : '') +
      '<div class="ss-al__head"><h3>전체 앱</h3><div class="ss-al__tools"><div class="ss-pills" role="group" aria-label="분류">' + pills + '</div>' +
      '<input class="ss-input" type="search" placeholder="앱 검색" aria-label="앱 검색" data-al-q value="' + esc(st.q) + '"></div></div>' +
      '<ol class="ss-al-rank">' + (list.length ? list.map(function (a, i) {
        return '<li>' + link(a, 'ss-al-r', '<span class="ss-al-r__n">' + (i + 1) + '</span>' + thumb(a) +
          '<span><b>' + name(a) + '</b><small>' + catOf(a.k).n + ' · 이번 주 ' + a.uses + '회 · ' + route(a) + '</small></span><span class="ss-al-r__go" aria-hidden="true">›</span>') + '</li>';
      }).join('') : '<li class="ss-al__empty">' + EMPTY + '</li>') + '</ol>';
  }

  /* ---------- tiles: 위쪽 분류 탭 + 설명이 있는 카드 격자 ---------- */
  function tiles() {
    if (!APPS.length) { box.innerHTML = NONE; return; }
    var pills = [{ k: 'all', n: '전체' }].concat(usedCats()).map(function (c) {
      var n = c.k === 'all' ? APPS.length : APPS.filter(function (a) { return a.k === c.k; }).length;
      return '<button class="ss-pill" type="button" data-al-cat="' + c.k + '" aria-pressed="' + (st.cat === c.k) + '">' + c.n + ' ' + n + '</button>';
    }).join('');
    var list = APPS.filter(function (a) { return (st.cat === 'all' || a.k === st.cat) && hit(a); });
    list.sort(function (x, y) { return st.sort === 'name' ? x.n.localeCompare(y.n, 'ko') : st.sort === 'new' ? ((y.isNew ? 1 : 0) - (x.isNew ? 1 : 0)) : byUse(x, y); });
    box.innerHTML =
      '<div class="ss-al__head"><div class="ss-pills" role="group" aria-label="분류">' + pills + '</div><div class="ss-al__tools">' +
      '<input class="ss-input" type="search" placeholder="앱 검색" aria-label="앱 검색" data-al-q value="' + esc(st.q) + '">' +
      '<select class="ss-select" aria-label="정렬" data-al-sort><option value="use"' + (st.sort === 'use' ? ' selected' : '') + '>자주 쓴 순</option><option value="name"' + (st.sort === 'name' ? ' selected' : '') + '>이름순</option><option value="new"' + (st.sort === 'new' ? ' selected' : '') + '>새로 들어온 순</option></select></div></div>' +
      '<div class="ss-al-grid">' + (list.length ? list.map(function (a) {
        return '<div class="ss-al-gi">' + card(a, '', catOf(a.k).n + ' · ' + route(a)) + '<p>' + esc(a.d) + '</p></div>';
      }).join('') : EMPTY) + '</div>';
  }

  /* ---------- catalog: 왼쪽 분류 목록(범례) + 오른쪽 앱 진열(사진 + 이름만) ----------
     고른 분류 안에서 "수업 흐름에 들어 있는 앱"과 "단독 실행 앱"으로 나눠 보여 줘요. */
  function catalog() {
    if (!APPS.length) { box.innerHTML = NONE; return; }
    var cats = usedCats();
    if (st.cat === 'all' || !catOf(st.cat)) st.cat = cats[0].k;
    var list = APPS.filter(function (a) { return a.k === st.cat; }).sort(byUse);
    var inFlow = list.filter(function (a) { return flowsOf(a.n).length; }), alone = list.filter(function (a) { return !flowsOf(a.n).length; });
    function sec(label, arr) {
      return arr.length ? '<section class="ss-al__sec"><span class="ss-al__label ss-al__label--tab">' + label + '</span><div class="ss-al-shelfgrid">' +
        arr.map(function (a) { return card(a, 'plain'); }).join('') + '</div></section>' : '';
    }
    box.innerHTML = '<div class="ss-al-catalog"><nav class="ss-al-legend" aria-label="앱 분류">' + cats.map(function (c) {
        return '<button type="button" data-al-cat="' + c.k + '" aria-pressed="' + (st.cat === c.k) + '">' + c.n + '<span aria-hidden="true">›</span></button>';
      }).join('') + '</nav><div class="ss-al-catalog__main">' +
      (sec('수업 흐름에 있는 앱', inFlow) + sec('단독 실행 앱', alone) || EMPTY) + '</div></div>';
  }

  /* ---------- shelf: 분류별 가로 카드 줄 ---------- */
  function shelf() {
    if (!APPS.length) { box.innerHTML = NONE; return; }
    box.innerHTML =
      '<div class="ss-al__head"><span class="ss-al__note">분류마다 한 줄 · 마우스를 좌우로 움직이거나 › 를 눌러 넘겨요</span><div class="ss-al__tools">' +
      '<input class="ss-input" type="search" placeholder="앱 검색" aria-label="앱 검색" data-al-q value="' + esc(st.q) + '"></div></div>' +
      usedCats().map(function (c) {
        var list = APPS.filter(function (a) { return a.k === c.k && hit(a); }).sort(byUse);
        return '<div class="ss-al-shelf"><div class="ss-al-shelf__head"><b>' + c.n + '</b><small>앱 ' + list.length + '개 · ' + esc(c.d) + '</small></div>' +
          '<div class="ss-al-rail">' + (list.length
            ? '<div class="ss-al-track" tabindex="0" aria-label="' + c.n + ' 앱">' + list.map(function (a) { return card(a, '', route(a)); }).join('') +
              '</div><button class="ss-btn ss-al-next" type="button" aria-label="' + c.n + ' 다음 앱 보기" data-al-next>›</button>'
            : '<p class="ss-al__note ss-al__note--pad">검색어에 맞는 앱이 없어요.</p>') + '</div></div>';
      }).join('');
    bindRails();
  }

  /* 마우스 위치에 따라 줄이 미끄러지듯 따라와요(왼쪽 끝 = 처음, 오른쪽 끝 = 마지막).
     터치 기기는 손가락으로 밀고, 키보드는 줄에 초점을 두고 ← → 로 넘겨요. */
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function bindRails() {
    Array.prototype.forEach.call(box.querySelectorAll('.ss-al-rail'), function (rail) {
      var t = rail.querySelector('.ss-al-track'), next = rail.querySelector('[data-al-next]');
      if (!t) return;
      var target = 0, raf = 0;
      function edge() {
        var max = t.scrollWidth - t.clientWidth;
        if (next) next.hidden = max <= 4;
        rail.classList.toggle('is-end', max <= 4 || t.scrollLeft >= max - 4);
      }
      function step() {
        var d = target - t.scrollLeft;
        if (reduce || Math.abs(d) < 1) { t.scrollLeft = target; raf = 0; edge(); return; }
        t.scrollLeft += d * 0.14; raf = requestAnimationFrame(step);
      }
      /* 마우스로 따라 움직일 때는 칸 맞춤(스냅)을 잠시 꺼요. 스냅이 켜져 있으면 조금씩 움직일 때 제자리로 돌아가요. */
      rail.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') t.style.scrollSnapType = 'none'; });
      rail.addEventListener('pointerleave', function () { t.style.scrollSnapType = ''; });
      rail.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        var max = t.scrollWidth - t.clientWidth; if (max <= 0) return;
        var r = rail.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width;
        x = Math.min(1, Math.max(0, (x - 0.12) / 0.76));     /* 가장자리 12%는 여유 */
        target = x * max;
        if (!raf) raf = requestAnimationFrame(step);
      });
      t.addEventListener('scroll', edge, { passive: true });
      if (next) next.addEventListener('click', function () {
        var max = t.scrollWidth - t.clientWidth;
        target = t.scrollLeft >= max - 4 ? 0 : Math.min(max, t.scrollLeft + t.clientWidth * 0.8);
        if (!raf) raf = requestAnimationFrame(step);
      });
      edge();
    });
  }


  /* ---------- 앱을 눌렀을 때 ----------
     수업 흐름에 들어 있으면 → 그 수업 흐름 줄로 이동해 강조(여러 개면 고르는 창, 거기서 "앱만 따로 열기"도 가능)
     수업 흐름에 없으면     → 앱만 단독으로 새 탭에서 실행(링크 그대로) */
  var pick = null;
  function goFlow(f) {
    if (pick) SSUI.closeModal(pick);
    if (window.SSHome) SSHome.selectFlow(f.id);
    f.el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    f.el.classList.remove('is-found'); void f.el.offsetWidth; f.el.classList.add('is-found');
    var first = f.el.querySelector('.ss-flow__cards .ss-appcard[data-app]'); if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 400);
    SSUI.toast("'" + f.title + "' 수업 흐름 탭을 열었어요. 활동 카드를 누르면 수업이 시작돼요");
  }
  function choose(a, flows) {
    if (!pick) {
      pick = document.createElement('div');
      pick.className = 'ss-scrim'; pick.hidden = true; pick.id = 'al-pick';
      pick.setAttribute('role', 'dialog'); pick.setAttribute('aria-modal', 'true'); pick.setAttribute('aria-labelledby', 'al-pick-title');
      document.body.appendChild(pick);
      pick.addEventListener('click', function (e) {
        var b = e.target.closest('[data-al-go]');
        if (b) { goFlow(pick._flows[+b.getAttribute('data-al-go')]); return; }
        if (e.target.closest('[data-al-solo]')) { SSUI.closeModal(pick); launched(pick._app); }
      });
    }
    pick._flows = flows; pick._app = a;
    pick.innerHTML = '<div class="ss-modal"><div class="ss-modal__head"><h2 id="al-pick-title">' + esc(a.n) + '</h2>' + thumb(a) + '</div>' +
      '<div class="ss-modal__body"><p>이 앱이 들어 있는 수업 흐름이 ' + flows.length + '개 있어요. 어디로 갈까요?</p><ul class="ss-al-pick">' +
      flows.map(function (f, i) { return '<li><button class="ss-btn" type="button" data-al-go="' + i + '">' + esc(f.title) + (f.live ? ' <span class="ss-badge ss-badge--live">진행 중</span>' : '') + '</button></li>'; }).join('') +
      '</ul></div><div class="ss-modal__foot"><a class="ss-btn" href="' + esc(a.url) + '" target="_blank" rel="noopener" data-al-solo>앱만 따로 열기</a>' +
      '<button class="ss-btn ss-btn--main" type="button" data-ss-close>닫기</button></div></div>';
    SSUI.openModal(pick);
  }
  function byName(n) { return APPS.filter(function (x) { return x.n === n; })[0]; }
  function launched(a) { if (a && typeof window.SSAppList.onLaunch === 'function') window.SSAppList.onLaunch(a); }
  function routeApp(e, linkEl) {
    var a = byName(linkEl.getAttribute('data-al-app'));
    if (!a) return;
    var flows = flowsOf(a.n);
    if (!flows.length) { launched(a); return; } /* 단독 실행: 링크가 새 탭으로 열어요 */
    e.preventDefault();
    if (flows.length === 1) goFlow(flows[0]); else choose(a, flows);
  }

  function render() {
    var mode = window.SSTheme ? SSTheme.getHome() : 'quick';
    if (mode === 'tiles') tiles(); else if (mode === 'shelf') shelf(); else if (mode === 'catalog') catalog(); else quick();
  }

  /* 이벤트(다시 그려도 유지되도록 상자에 한 번만 연결) */
  box.addEventListener('click', function (e) {
    var app = e.target.closest('[data-al-app]');
    if (app) { routeApp(e, app); return; }
    var solo1 = e.target.closest('[data-al-solo-app]');
    if (solo1) { launched(byName(solo1.getAttribute('data-al-solo-app'))); return; }
    var b = e.target.closest('[data-al-cat]');
    if (b) { st.cat = b.getAttribute('data-al-cat'); render(); var again = box.querySelector('[data-al-cat="' + st.cat + '"]'); if (again) again.focus(); }
  });
  box.addEventListener('input', function (e) {
    if (e.target.hasAttribute('data-al-q')) {
      st.q = e.target.value.trim(); var pos = e.target.selectionStart; render();
      var q = box.querySelector('[data-al-q]'); q.focus(); try { q.setSelectionRange(pos, pos); } catch (err) {}
    }
  });
  box.addEventListener('change', function (e) { if (e.target.hasAttribute('data-al-sort')) { st.sort = e.target.value; render(); } });
  document.addEventListener('ss:home', function () { st.cat = 'all'; render(); });
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (window.SSTheme && SSTheme.getHome() === 'shelf') render(); }, 150); });

  /* 실제 화면: 앱 목록을 넣으면 그려요. 앱이 들어 있는 수업 흐름은 홈의 수업 흐름 틀(.ss-flow)에서 찾으므로, 수업 흐름을 다시 그린 뒤 render() 를 불러요. */
  window.SSAppList = {
    set: function (apps) { APPS = apps || []; render(); },
    render: render,
    onLaunch: null
  };
})();
