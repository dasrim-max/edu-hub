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

  window.SSUI = { toast: toast, openModal: openModal, closeModal: closeModal, fakeQR: fakeQR, resetCode: resetCode };
})();
