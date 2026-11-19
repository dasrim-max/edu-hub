/* flow.js — 수업 흐름 만들기·고치기 (시안 수준). 아래 ACTIVITIES 와 FLOWS 는 예시 데이터예요.
   개발 시: 서버에서 "내가 만든 활동"과 고칠 수업 흐름을 받아 같은 모양으로 넣고, 저장 버튼에서 서버에 보내세요. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var MAX = 20;

  var ACTIVITIES = [
    { id: 'a1', title: '소리의 성질 확인 문제', app: '설문', emoji: '📋', c: 1, when: '1시간 전' },
    { id: 'a2', title: '모둠 아이디어 보드', app: '보드', emoji: '📌', c: 4, when: '12분 전' },
    { id: 'a3', title: '날씨 낱말 게임', app: '날씨 게임', emoji: '🌦️', c: 3, when: '어제' },
    { id: 'a4', title: '시 감상 소감', app: '설문', emoji: '📋', c: 1, when: '2일 전' },
    { id: 'a5', title: '우리 반 규칙 정하기', app: '보드', emoji: '📌', c: 4, when: '3일 전' },
    { id: 'a6', title: '구름 이름 맞히기', app: '날씨 게임', emoji: '🌦️', c: 3, when: '4일 전' }
  ];
  var FLOWS = { f2: { title: '1교시 국어 · 시 감상', items: ['a5', 'a4'] } };

  var state = { title: '', items: [], filter: 'all', pool: ACTIVITIES.slice() };
  var titleIn = $('#f-title'), order = $('[data-order]'), pool = $('[data-pool]');

  function find(id) { return state.pool.filter(function (a) { return a.id === id; })[0]; }
  function icon(a, size) { return '<span class="ss-icon ss-icon--' + size + '" data-c="' + a.c + '" aria-hidden="true">' + a.emoji + '</span>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }

  function render() {
    titleIn.value = state.title;
    $('[data-title-count]').textContent = state.title.length + ' / 80자';
    $('[data-order-count]').textContent = state.items.length + ' / ' + MAX;

    order.innerHTML = state.items.map(function (id, i) {
      var a = find(id);
      return '<li class="ss-row"><span class="ss-num">' + (i + 1) + '</span>' + icon(a, 'sm') +
        '<div class="ss-row__text"><b>' + esc(a.title) + '</b><small>' + esc(a.app) + '</small></div>' +
        '<button class="ss-btn ss-btn--sm" type="button" data-up="' + i + '" aria-label="' + esc(a.title) + ' 위로"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="ss-btn ss-btn--sm" type="button" data-down="' + i + '" aria-label="' + esc(a.title) + ' 아래로"' + (i === state.items.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button class="ss-btn ss-btn--sm" type="button" data-remove="' + i + '">빼기</button></li>';
    }).join('');
    $('[data-order-empty]').hidden = state.items.length > 0;

    var full = state.items.length >= MAX;
    var left = state.pool.filter(function (a) {
      return state.items.indexOf(a.id) < 0 && (state.filter === 'all' || a.app === state.filter);
    });
    pool.innerHTML = left.map(function (a) {
      return '<li class="ss-row">' + icon(a, 'sm') + '<div class="ss-row__text"><b>' + esc(a.title) + '</b><small>' + esc(a.app) + ' · ' + esc(a.when) + '</small></div>' +
        '<button class="ss-btn ss-btn--sm ss-btn--yellow" type="button" data-add="' + a.id + '"' + (full ? ' disabled' : '') + '>넣기</button></li>';
    }).join('');
    $('[data-pool-none]').hidden = state.pool.length > 0;
    $('[data-pool-empty]').hidden = state.pool.length === 0 || left.length > 0;
  }

  titleIn.addEventListener('input', function () {
    state.title = titleIn.value; $('[data-title-error]').hidden = true;
    $('[data-title-count]').textContent = state.title.length + ' / 80자';
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    var i;
    if (t.hasAttribute('data-add')) {
      if (state.items.length >= MAX) { SSUI.toast('한 수업 흐름에는 활동을 20개까지 넣을 수 있어요'); return; }
      state.items.push(t.getAttribute('data-add')); render();
    } else if (t.hasAttribute('data-remove')) {
      i = +t.getAttribute('data-remove'); var removed = state.items.splice(i, 1)[0]; render();
      SSUI.toast('순서에서 뺐어요', { action: '되돌리기', onAction: function () { state.items.splice(i, 0, removed); render(); } });
    } else if (t.hasAttribute('data-up')) {
      i = +t.getAttribute('data-up'); state.items.splice(i - 1, 0, state.items.splice(i, 1)[0]); render();
      var b = $('[data-up="' + (i - 1) + '"]') || $('[data-down="' + (i - 1) + '"]'); if (b) b.focus();
    } else if (t.hasAttribute('data-down')) {
      i = +t.getAttribute('data-down'); state.items.splice(i + 1, 0, state.items.splice(i, 1)[0]); render();
      var d = $('[data-down="' + (i + 1) + '"]') || $('[data-up="' + (i + 1) + '"]'); if (d) d.focus();
    }
  });
  $$('[data-app-filter] .ss-pill').forEach(function (p) {
    p.addEventListener('click', function () {
      state.filter = p.getAttribute('data-app');
      $$('[data-app-filter] .ss-pill').forEach(function (x) { x.setAttribute('aria-pressed', x === p ? 'true' : 'false'); });
      render();
    });
  });
  $('[data-save]').addEventListener('click', function () {
    if (!state.title.trim()) { $('[data-title-error]').hidden = false; titleIn.focus(); return; }
    if (!state.items.length) { SSUI.toast('활동을 하나 이상 넣어 주세요'); return; }
    /* 개발 시: { title, items } 를 서버에 저장하고 home.html 로 돌아가요. */
    SSUI.toast('저장했어요. 홈으로 돌아가요');
    setTimeout(function () { location.href = 'home.html'; }, 900);
  });

  function load(mode) {
    var id = mode === 'edit' ? 'f2' : (new URLSearchParams(location.search).get('id') || '');
    state.pool = mode === 'none' ? [] : ACTIVITIES.slice();
    if (FLOWS[id] && mode !== 'new' && mode !== 'none') {
      state.title = FLOWS[id].title; state.items = FLOWS[id].items.slice();
      $$('[data-page-title]').forEach(function (el) { el.textContent = '수업 흐름 고치기'; });
    } else {
      state.title = ''; state.items = [];
      $$('[data-page-title]').forEach(function (el) { el.textContent = '수업 흐름 만들기'; });
    }
    render();
  }
  /* 시안 확인용 (배포 전에 지우기) */
  $$('[data-demo] [data-demo]').forEach(function (b) { b.addEventListener('click', function () { load(b.getAttribute('data-demo')); }); });
  load();
})();
