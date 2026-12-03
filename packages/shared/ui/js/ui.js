/* ui.js — 쌤허브 공통 동작. data-ss-* 속성으로 켜고, 프레임워크는 필요 없어요. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* 안내 닫기: data-ss-dismiss 버튼 → 가장 가까운 [data-ss-dismissible] 숨김 */
  document.addEventListener('click', function (e) {
    var d = e.target.closest('[data-ss-dismiss]');
    if (d) { var t = d.closest('[data-ss-dismissible]'); if (t) t.hidden = true; }
  });

  /* 탭: [data-ss-tabs] 안의 button[role=tab][aria-controls] */
  $$('[data-ss-tabs]').forEach(function (list) {
    var tabs = $$('[role="tab"]', list);
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          var p = document.getElementById(t.getAttribute('aria-controls'));
          if (p) p.hidden = !on;
        });
      });
    });
  });

  /* 참여 코드 6칸: [data-ss-code] 폼 안에 .ss-code(박스 6개 + input), [data-ss-msg] */
  $$('[data-ss-code]').forEach(function (form) {
    var input = $('input', form), boxes = $$('.ss-code__box', form), msg = $('[data-ss-msg]', form);
    function paint() {
      boxes.forEach(function (b, k) {
        b.textContent = input.value.charAt(k) || '';
        b.classList.toggle('is-active', k === Math.min(input.value.length, boxes.length - 1));
      });
    }
    input.addEventListener('input', function () {
      var digits = form.getAttribute('data-ss-code') === 'digits';
      input.value = digits ? input.value.replace(/[^0-9]/g, '').slice(0, 6) : input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (msg) msg.textContent = '';
      paint();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      /* data-ss-code-custom 이 있으면 기본 안내 대신 'ss:code' 이벤트만 보내요(화면별 처리). */
      if (form.hasAttribute('data-ss-code-custom')) {
        form.dispatchEvent(new CustomEvent('ss:code', { bubbles: true, detail: { value: input.value, form: form } }));
        return;
      }
      if (!msg) return;
      /* 개발 시: 여기서 서버에 코드를 보내 확인하세요. */
      msg.textContent = input.value.length !== 6
        ? '참여 코드는 6글자예요. 다시 확인해 주세요.'
        : '코드 ' + input.value + ' 확인 중이에요. (시안이라 이동하지 않아요)';
    });
    paint();
  });

  /* 분류 탭 + 검색으로 항목 걸러내기
     <div data-ss-filter="#apps"> 안의 .ss-pill[data-cat] 와 input[data-ss-search],
     대상 #apps 안의 항목은 data-cat, data-name 을 가져요. */
  $$('[data-ss-filter]').forEach(function (box) {
    var target = $(box.getAttribute('data-ss-filter')), pills = $$('.ss-pill', box), search = $('[data-ss-search]', box);
    var cat = 'all';
    function run() {
      var q = search ? search.value.trim().toLowerCase() : '', shown = 0;
      $$('[data-cat]', target).forEach(function (it) {
        var ok = (cat === 'all' || it.getAttribute('data-cat') === cat) &&
                 (!q || (it.getAttribute('data-name') || '').toLowerCase().indexOf(q) > -1);
        it.hidden = !ok; if (ok) shown++;
      });
      var empty = $('[data-ss-empty]', target.parentNode); if (empty) empty.hidden = shown !== 0;
    }
    pills.forEach(function (p) {
      p.addEventListener('click', function () {
        cat = p.getAttribute('data-cat');
        pills.forEach(function (x) { x.setAttribute('aria-pressed', x === p ? 'true' : 'false'); });
        run();
      });
    });
    if (search) search.addEventListener('input', run);
  });

  /* 모달: [data-ss-open="#id"] 로 열고, [data-ss-close] 또는 Esc 로 닫아요. */
  var lastFocus = null;
  function openModal(m) {
    if (!m) return;
    lastFocus = document.activeElement; m.hidden = false;
    var f = $('[data-ss-autofocus], button, input, select, a[href]', m); if (f) f.focus();
    document.dispatchEvent(new CustomEvent('ss:modal-open', { detail: m }));
  }
  function closeModal(m) {
    if (!m) return;
    m.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener('click', function (e) {
    var o = e.target.closest('[data-ss-open]');
    if (o) { e.preventDefault(); openModal($(o.getAttribute('data-ss-open'))); return; }
    var c = e.target.closest('[data-ss-close]');
    if (c) { closeModal(c.closest('.ss-scrim')); return; }
    if (e.target.classList && e.target.classList.contains('ss-scrim')) closeModal(e.target);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') $$('.ss-scrim').forEach(function (m) { if (!m.hidden) closeModal(m); });
  });

  /* 복사 버튼: [data-ss-copy="#inputId"] */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ss-copy]'); if (!b) return;
    var src = $(b.getAttribute('data-ss-copy')), text = src ? (src.value || src.textContent) : '';
    var label = b.getAttribute('data-ss-label') || b.textContent;
    function done(t) { b.textContent = t; setTimeout(function () { b.textContent = label; }, 1500); }
    try {
      navigator.clipboard.writeText(text).then(
        function () { done('복사했어요'); },
        function () { if (src && src.select) src.select(); done('선택했어요'); });
    } catch (err) { if (src && src.select) src.select(); done('선택했어요'); }
  });

  /* 모바일 메뉴 ☰ : .ss-topbar__menu-btn 이 상단 바의 is-open 을 켜고 꺼요. */
  $$('.ss-topbar__menu-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var bar = b.closest('.ss-topbar'), on = bar.classList.toggle('is-open');
      b.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
  });

  /* 토스트: SSUI.toast('문구', { action: '되돌리기', onAction: fn, timeout: 5000 }) */
  var host = null;
  function toast(text, opt) {
    opt = opt || {};
    if (!host) {
      host = document.createElement('div'); host.className = 'ss-toast-host'; host.setAttribute('role', 'status');
      document.body.appendChild(host);
    }
    var t = document.createElement('div'); t.className = 'ss-toast'; t.appendChild(document.createTextNode(text));
    var timer;
    function dismiss() { clearTimeout(timer); if (t.parentNode) t.parentNode.removeChild(t); }
    if (opt.action) {
      var b = document.createElement('button'); b.type = 'button';
      b.className = 'ss-btn ss-btn--sm ss-btn--yellow'; b.textContent = opt.action;
      b.addEventListener('click', function () { dismiss(); if (opt.onAction) opt.onAction(); });
      t.appendChild(b);
    }
    host.appendChild(t); timer = setTimeout(dismiss, opt.timeout || 5000);
    return dismiss;
  }

  /* QR 자리 표시 이미지(모양만 흉내). 실제 서비스에서는 QR 라이브러리로 입장 링크를 그리세요. */
  function fakeQR(svg, seed) {
    var s = 0, i, x, y, N = 29, out = '';
    for (i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
    function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
    function finder(a, b) { return (a < 8 && b < 8) || (a > N - 9 && b < 8) || (a < 8 && b > N - 9); }
    function fcell(a, b) {
      var ox = a < 8 ? 0 : N - 7, oy = b < 8 ? 0 : N - 7, dx = a - ox, dy = b - oy;
      if (dx < 0 || dx > 6 || dy < 0 || dy > 6) return false;
      return dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
    }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      if (finder(x, y) ? fcell(x, y) : rnd() < .48) out += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="#12241c"/>';
    }
    svg.setAttribute('viewBox', '0 0 ' + N + ' ' + N); svg.innerHTML = out;
  }
  $$('[data-ss-fakeqr]').forEach(function (svg) { fakeQR(svg, svg.getAttribute('data-ss-fakeqr')); });

  /* 코드 입력 칸 비우기: SSUI.resetCode(form) */
  function resetCode(form) {
    var input = $('input', form); input.value = '';
    input.dispatchEvent(new Event('input')); input.focus();
  }

  /* ---- 수업 흐름 위젯 (data-ss-dock) ----------------------------------------------------------
     수업 흐름으로 연 앱 창에만 넣어요(단독 실행·학생 화면에는 넣지 않아요).
     - 열기: 손잡이(data-ss-dock-toggle) 누르기, 마우스를 화면 아래 가장자리(data-ss-dock-edge)로. 접기: 접기 버튼, Esc, 마우스가 떠나면(고정이 아닐 때)
     - 고정(data-ss-dock-pin): 늘 펼쳐 두기. 이 브라우저에 기억해요.
     - 카드(data-ss-dock-card): ← → Home End 로 옮기고 Enter 로 바꾸기. 누른 앱으로 바로 바뀌어요(순서와 상관없이).
       앱을 실제로 바꾸는 일은 'ss:dock-go' 이벤트를 받은 쪽이 해요. 오래 걸리면 e.preventDefault() 후 다 되면 e.detail.done() 을 부르세요.
     - 수업 종료(data-ss-dock-end): 확인 창 없이 바로 끝내고 5초 "되돌리기". 'ss:dock-end', 'ss:dock-undo' 이벤트를 보내요(시안용. 실제 사이트는 /shared/dock.js 가 먼저 가로채 확인 창 → 종료 → 앱 창 닫기).
     - QR 은 data-ss-open="#invite" 로 학생 초대 창(공통 팝업)을 열어요. */
  function dockInit(dock) {
    var PIN = 'ssaem-dock-pin', leaveTimer = 0, prevNow = null;
    var box = $('[data-ss-dock-cards]', dock), status = $('[data-ss-dock-status]', dock), handle = $('.ss-dock__handle', dock);
    function save(v) { try { localStorage.setItem(PIN, v); } catch (e) {} }
    function load() { try { return localStorage.getItem(PIN); } catch (e) { return null; } }
    function cards() { return $$('[data-ss-dock-card]', box); }
    function isOpen() { return dock.getAttribute('data-state') === 'open'; }
    function pinned() { return dock.getAttribute('data-pinned') === 'true'; }
    function live() { return dock.getAttribute('data-live') !== 'false'; }
    function cur() { return $('.is-now', box) || $('[tabindex="0"]', box) || cards()[0]; }
    function roving(t) { cards().forEach(function (c) { c.tabIndex = c === t ? 0 : -1; }); }
    /* 되돌리기 알림이 위젯을 가리지 않게, 위젯 윗부분까지의 높이를 body 의 --dock-h 로 알려 줘요 */
    function measure() {
      var el = isOpen() ? $('.ss-dock__panel', dock) : handle;
      if (el) document.body.style.setProperty('--dock-h', Math.max(0, Math.round(innerHeight - el.getBoundingClientRect().top)) + 'px');
    }
    function setOpen(open, focus) {
      dock.setAttribute('data-state', open ? 'open' : 'closed');
      $$('[data-ss-dock-toggle]', dock).forEach(function (b) { b.setAttribute('aria-expanded', String(open)); });
      document.body.setAttribute('data-ss-dockstate', open ? 'open' : 'closed');
      measure(); setTimeout(measure, 320);
      if (focus) { if (open) { var c = cur(); if (c) { c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } } else if (handle) handle.focus(); }
    }
    function setPin(on, keep) {
      dock.setAttribute('data-pinned', String(on));
      var b = $('[data-ss-dock-pin]', dock); if (b) b.setAttribute('aria-pressed', String(on));
      if (!keep) save(on ? '1' : '0');
      if (on) setOpen(true);
    }
    function paint() {
      var busy = dock.hasAttribute('data-busy'), list = cards(), now = $('.is-now', box), i = list.indexOf(now);
      if (status) status.innerHTML = busy ? '<span class="ss-dock__busy">앱 바꾸는 중…</span>'
        : live() ? '<span class="ss-badge ss-badge--live">진행 중</span>'
        : '<span class="ss-badge">진행 중이 아니에요</span><span class="ss-dock__hint">카드를 누르면 다시 시작해요</span>';
      var img = $('[data-ss-dock-nowimg]', dock), nm = $('[data-ss-dock-nowname]', dock), cnt = $('[data-ss-dock-count]', dock);
      if (img) { var s = now && now.getAttribute('data-shot'); img.hidden = !s; if (s) img.src = s; }
      /* 첫 화면 사진이 없는 앱은 손잡이에 앱 이모지를 보여 줘요 */
      var ht = $('.ss-dock__hthumb', dock), emo = !(now && now.getAttribute('data-shot')) && now && $('.ss-dock__shot--empty i', now);
      if (ht) ht.setAttribute('data-emoji', emo ? emo.textContent : '');
      if (nm) nm.textContent = !live() ? '진행 중이 아니에요' : now ? '지금 ' + now.getAttribute('data-app') : '';
      if (cnt) cnt.textContent = live() && now ? (i + 1) + '/' + list.length : list.length + '개';
      dock.style.setProperty('--dock-p', live() && now ? String(Math.round((i + 1) / list.length * 100)) : '0');
    }
    function go(card) {
      if (dock.hasAttribute('data-busy')) return;
      var restart = !live(), finished = false;
      card.classList.add('is-busy'); dock.setAttribute('data-busy', ''); paint();
      function done() {
        if (finished) return; finished = true;
        card.classList.remove('is-busy'); dock.removeAttribute('data-busy');
        cards().forEach(function (c) { var on = c === card; c.classList.toggle('is-now', on); if (on) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
        dock.setAttribute('data-live', 'true'); roving(card); paint();
      }
      var ev = new CustomEvent('ss:dock-go', { bubbles: true, cancelable: true, detail: { card: card, app: card.getAttribute('data-app'), index: cards().indexOf(card), restart: restart, done: done } });
      if (dock.dispatchEvent(ev)) setTimeout(done, 650);   /* 시안: 0.65초 뒤 바뀐 것으로 */
    }
    function end() {
      prevNow = $('.is-now', box);
      dock.setAttribute('data-live', 'false');
      cards().forEach(function (c) { c.classList.remove('is-now'); c.removeAttribute('aria-current'); });
      paint(); dock.dispatchEvent(new CustomEvent('ss:dock-end', { bubbles: true }));
      toast('수업을 종료했어요', { action: '되돌리기 (5초)', timeout: 5000, onAction: function () {
        dock.setAttribute('data-live', 'true');
        if (prevNow) { prevNow.classList.add('is-now'); prevNow.setAttribute('aria-current', 'true'); }
        paint(); dock.dispatchEvent(new CustomEvent('ss:dock-undo', { bubbles: true }));
      } });
    }
    dock.addEventListener('click', function (e) {
      /* 손잡이는 펼치면 숨으니, 펼칠 때는 늘 지금 카드로 초점을 옮겨요(초점이 사라져 바로 접히지 않게) */
      if (e.target.closest('[data-ss-dock-toggle]')) { var o = !isOpen(); setOpen(o, o || e.detail === 0); return; }
      if (e.target.closest('[data-ss-dock-pin]')) { setPin(!pinned()); return; }
      if (e.target.closest('[data-ss-dock-end]')) { end(); return; }
      var c = e.target.closest('[data-ss-dock-card]'); if (c) { roving(c); go(c); }
    });
    box.addEventListener('keydown', function (e) {
      var list = cards(), i = list.indexOf(document.activeElement), n = -1;
      if (i < 0) return;
      if (e.key === 'ArrowRight') n = Math.min(list.length - 1, i + 1);
      else if (e.key === 'ArrowLeft') n = Math.max(0, i - 1);
      else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = list.length - 1;
      if (n < 0) return;
      e.preventDefault(); roving(list[n]); list[n].focus({ preventScroll: true }); list[n].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    /* 세로 휠로도 카드 줄이 가로로 넘어가요 */
    box.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && box.scrollWidth > box.clientWidth) { box.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !isOpen()) return;
      if ($$('.ss-scrim').some(function (m) { return !m.hidden; })) return;   /* 팝업이 먼저 닫혀요 */
      setOpen(false, dock.contains(document.activeElement));
    }, true);   /* 팝업의 Esc 보다 먼저 확인해서, 팝업이 열려 있으면 팝업만 닫히게 */
    var edge = $('[data-ss-dock-edge]', dock);
    if (edge) edge.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && !isOpen()) setOpen(true); });
    dock.addEventListener('pointerenter', function () { clearTimeout(leaveTimer); });
    dock.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse' || pinned() || !isOpen()) return;
      leaveTimer = setTimeout(function () { if (!dock.contains(document.activeElement) || document.activeElement === document.body) setOpen(false); }, 700);
    });
    dock.addEventListener('focusout', function () {
      setTimeout(function () { if (!pinned() && isOpen() && !dock.contains(document.activeElement) && !dock.matches(':hover')) setOpen(false); }, 0);
    });
    if (load() === '1') setPin(true, true);
    setOpen(pinned() || isOpen());
    roving(cur()); paint();
    dock.ssDock = { setOpen: setOpen, setPin: setPin, go: go, end: end, paint: paint, roving: roving };
  }
  $$('[data-ss-dock]').forEach(dockInit);

  /* ---- 가로 카드 줄 마우스 슬라이드 (data-ss-slide) ----
     줄이 넘칠 때 마우스를 좌우로 움직이면 줄이 따라 미끄러져요(왼쪽 끝 = 처음, 오른쪽 끝 = 마지막).
     세로 휠도 가로로 넘기고, 넘친 쪽 가장자리는 흐리게(.is-more-l / .is-more-r). 터치는 손가락으로 밀어요. */
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function slideInit(t) {
    var target = 0, raf = 0;
    function edges() {
      var max = t.scrollWidth - t.clientWidth;
      t.classList.toggle('is-more-l', t.scrollLeft > 4);
      t.classList.toggle('is-more-r', max > 4 && t.scrollLeft < max - 4);
    }
    function step() {
      var d = target - t.scrollLeft;
      if (reduceMotion || Math.abs(d) < 1) { t.scrollLeft = target; raf = 0; edges(); return; }
      t.scrollLeft += d * 0.14; raf = requestAnimationFrame(step);
    }
    t.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var max = t.scrollWidth - t.clientWidth; if (max <= 0) return;
      var r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
      target = Math.min(1, Math.max(0, (x - 0.12) / 0.76)) * max;
      if (!raf) raf = requestAnimationFrame(step);
    });
    t.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && t.scrollWidth > t.clientWidth) { t.scrollLeft += e.deltaY; target = t.scrollLeft; e.preventDefault(); }
    }, { passive: false });
    t.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    edges(); setTimeout(edges, 300);
  }
  $$('[data-ss-slide]').forEach(slideInit);

  window.SSUI = { slideInit: slideInit, toast: toast, openModal: openModal, closeModal: closeModal, fakeQR: fakeQR, resetCode: resetCode, dockInit: dockInit };
})();
