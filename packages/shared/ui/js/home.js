/* home.js — 교사 홈 동작(시안 수준). 실제 서비스에서는 아래 "개발 시" 주석 자리에 서버 호출을 연결하세요.
   - 한 번에 하나의 수업 흐름만 진행해요(live 는 항상 0개 또는 1개).
   - 앱 PICK: 제목 옆 [★ 자주 쓰는 앱 | 수업 앱 묶음] 전환. 교사가 고르지 않았으면 수업 중에는 수업 앱 묶음, 아니면 자주 쓰는 앱이 앞.
   - 수업 종료는 "전체 앱을 종료합니다" 확인 창을 거쳐 끝내고 앱 창을 닫아요(되돌리기 없음).
   - 수업 중이 아닌 수업 흐름의 앱 카드 ×: 바로 빼고 5초 되돌리기. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var flows = $$('.ss-flow');
  var flowState = $('[data-flow-state]'), flowEmpty = $('[data-flow-empty]');
  var state = { live: flows.length ? 'f1' : null, now: null, sel: null };

  /* 수업 흐름 탭: 흐름마다 줄을 만들지 않고, 탭으로 하나만 골라 같은 틀 안에서 바꿔 보여 줘요.
     처음에는 진행 중인 수업 흐름(없으면 첫 번째)을 보여 줘요. */
  var tabs = $('[data-flowtabs]');
  flows.forEach(function (f, i) {
    var id = f.getAttribute('data-flow');
    f.id = 'flow-' + id; f.setAttribute('role', 'tabpanel'); f.setAttribute('aria-labelledby', 'flowtab-' + id);
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'flowtab-' + id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', f.id);
    b.setAttribute('data-flowtab', id);
    b.innerHTML = '<span class="ss-flowtabs__live" aria-hidden="true"></span><span class="ss-flowtabs__name"></span><small></small>';
    b.querySelector('.ss-flowtabs__name').textContent = f.getAttribute('data-title');
    b.querySelector('small').textContent = $$('.ss-appcard[data-app]', f).length;
    tabs.appendChild(b);
  });
  function selectFlow(id, focus) {
    state.sel = id;
    flows.forEach(function (f) { f.hidden = f.getAttribute('data-flow') !== id; });
    var row = $('[data-ss-slide]', flowById(id)); if (row) row.dispatchEvent(new Event('scroll'));
    $$('[data-flowtab]', tabs).forEach(function (b) {
      var on = b.getAttribute('data-flowtab') === id;
      b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
      if (on) { if (focus) b.focus(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    });
  }
  tabs.addEventListener('click', function (e) { var b = e.target.closest('[data-flowtab]'); if (b) selectFlow(b.getAttribute('data-flowtab')); });
  tabs.addEventListener('keydown', function (e) {
    var list = $$('[data-flowtab]', tabs), i = list.indexOf(document.activeElement);
    if (i < 0 || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault();
    var n = list[(i + (e.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length];
    selectFlow(n.getAttribute('data-flowtab'), true);
  });
  window.SSHome = { selectFlow: selectFlow };

  /* 수업 흐름 앱 카드 빼기(×): 카드와 ×를 .ss-appcard-wrap 안에 나란히. 수업 중인 흐름에는 ×를 숨겨요 */
  $$('.ss-flow__cards .ss-appcard[data-app]').forEach(function (card) {
    var wrap = document.createElement('span'), del = document.createElement('button');
    wrap.className = 'ss-appcard-wrap';
    del.type = 'button'; del.className = 'ss-appcard__del'; del.textContent = '×';
    del.setAttribute('aria-label', (card.getAttribute('aria-label') || '').replace(/ 활동$/, '') + ' 빼기');
    card.parentNode.insertBefore(wrap, card); wrap.appendChild(card); wrap.appendChild(del);
    del.addEventListener('click', function () {
      var f = wrap.closest('.ss-flow'), next = wrap.nextSibling, parent = wrap.parentNode;
      if (f.getAttribute('data-flow') === state.live) return;
      wrap.remove(); renumber(f);
      /* 개발 시: 여기서 그 앱을 수업 흐름에서 빼는 요청을 서버에 보내세요. 되돌리기는 다시 넣는 요청이에요. */
      SSUI.toast("'" + card.getAttribute('data-app') + "' 앱을 수업 흐름에서 뺐어요", { action: '되돌리기 (5초)', timeout: 5000, onAction: function () {
        parent.insertBefore(wrap, next); renumber(f);
      } });
    });
  });
  function renumber(f) {
    var list = $$('.ss-appcard[data-app]', f);
    list.forEach(function (c, i) { var s = $('.ss-appcard__step', c); if (s) s.textContent = i + 1; });
    var tab = $('[data-flowtab="' + f.getAttribute('data-flow') + '"] small', tabs); if (tab) tab.textContent = list.length;
  }

  /* 앱 PICK 전환 단추: [★ 자주 쓰는 앱 | 수업 앱 묶음] */
  var pickTabs = $('[data-picktabs]'), pickTab = null;
  function curPick() { return pickTab || (state.live ? 'flows' : 'fav'); }
  function renderPick() {
    if (!pickTabs) return;
    var cur = curPick(), favBtn = $('[data-pick="fav"]', pickTabs), flowBtn = $('[data-pick="flows"]', pickTabs);
    pickTabs.insertBefore(state.live ? flowBtn : favBtn, pickTabs.firstChild);   /* 수업 중에는 수업 앱 묶음이 앞으로 */
    flowBtn.classList.toggle('is-live', !!state.live);
    $('[data-flow-count]').textContent = flows.length;
    [favBtn, flowBtn].forEach(function (b) { var on = b.getAttribute('data-pick') === cur; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    $$('[data-pick-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-pick-panel') !== cur; });
    var row = cur === 'fav' ? $('[data-fav-cards]') : (state.sel ? $('[data-ss-slide]', flowById(state.sel)) : null);
    if (row) row.dispatchEvent(new Event('scroll'));
  }
  function showPick(which, focus) { pickTab = which; renderPick(); if (focus) $('[data-pick="' + which + '"]', pickTabs).focus(); }
  if (pickTabs) {
    pickTabs.addEventListener('click', function (e) { var b = e.target.closest('[data-pick]'); if (b) showPick(b.getAttribute('data-pick')); });
    pickTabs.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault(); showPick(curPick() === 'fav' ? 'flows' : 'fav', true);
    });
  }
  /* 자주 쓰는 앱(즐겨 찾기) 편집(시안: 고정된 예시 창). 개발 시: 고른 앱 목록을 교사 계정(profiles.fav_apps)에 저장 */
  document.addEventListener('click', function (e) { if (e.target.closest('[data-fav-edit]')) SSUI.openModal($('#fav-edit')); });

  function flowById(id) { return flows.filter(function (f) { return f.getAttribute('data-flow') === id; })[0]; }

  function render() {
    flows.forEach(function (f) {
      var on = f.getAttribute('data-flow') === state.live;
      f.classList.toggle('ss-flow--live', on);
      $('[data-live-badge]', f).hidden = !on;
      $$('[data-when="live"]', f).forEach(function (el) { el.hidden = !on; });
      $$('[data-when="idle"]', f).forEach(function (el) { el.hidden = on; });
      $$('.ss-appcard', f).forEach(function (i) { if (!on) i.classList.remove('is-now'); });
      $$('.ss-appcard__del', f).forEach(function (d) { d.hidden = on; });   /* 수업 중에는 앱을 뺄 수 없어요 */
    });
    $$('[data-flowtab]', tabs).forEach(function (b) { b.classList.toggle('is-live', b.getAttribute('data-flowtab') === state.live); });
    var f = state.live ? flowById(state.live) : null;
    /* 앱 PICK 제목 옆 상태: 쉬는 중 · 진행 중인 수업이 없어요 / 진행 중 · 수업 흐름 이름 */
    if (flowState) flowState.innerHTML = f
      ? '<span class="ss-badge ss-badge--live">진행 중</span><b></b>'
      : '<span class="ss-badge">쉬는 중</span><b>진행 중인 수업이 없어요</b>';
    if (flowState && f) $('b', flowState).textContent = f.getAttribute('data-title');
    renderPick();
  }

  function setLive(id, icon) {
    state.live = id;
    if (id) pickTab = null;                                       /* 수업이 시작되면 수업 앱 묶음이 앞에 와서 열려요 */
    if (id) {
      var f = flowById(id);
      $$('.ss-appcard', f).forEach(function (i) { i.classList.remove('is-now'); });
      (icon || $('.ss-appcard[data-app]', f)).classList.add('is-now');
    }
    render();
  }

  /* 활동 카드: 진행 중이 아니면 그 활동부터 수업 시작, 다른 수업이 진행 중이면 확인 창 */
  var pending = null;
  $$('.ss-flow__cards .ss-appcard[data-app]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var f = btn.closest('.ss-flow'), id = f.getAttribute('data-flow');
      if (state.live === id) { setLive(id, btn); return; }      /* 같은 수업 안에서 활동 전환 */
      if (state.live) {                                           /* 다른 수업이 진행 중 → 확인 */
        pending = { id: id, icon: btn };
        $('[data-from]', $('#switch')).textContent = "'" + flowById(state.live).getAttribute('data-title') + "'";
        $('[data-to]', $('#switch')).textContent = "'" + f.getAttribute('data-title') + "'";
        SSUI.openModal($('#switch'));
        return;
      }
      setLive(id, btn);                                           /* 진행 중인 수업이 없으면 바로 시작 */
      /* 개발 시: 이 자리에서 앱을 별도 창으로 열고 학생 화면을 그 활동으로 전환 */
    });
  });
  $('#switch-go').addEventListener('click', function () {
    SSUI.closeModal($('#switch'));
    if (pending) { setLive(pending.id, pending.icon); pending = null; }
  });

  /* 수업 종료: "전체 앱을 종료합니다" 확인 창 → 종료 + 그 수업의 앱 창 닫기(되돌리기 없음) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-end]');
    if (!b || !state.live) return;
    $('[data-end-name]', $('#end-confirm')).textContent = "'" + flowById(state.live).getAttribute('data-title') + "'";
    SSUI.openModal($('#end-confirm'));
  });
  $('#end-go').addEventListener('click', function () {
    SSUI.closeModal($('#end-confirm'));
    state.live = null; pickTab = null; render();
    /* 개발 시: 여기서 수업 종료 요청을 서버에 보내고, 그 수업의 앱 창에 닫으라고 알려요(BroadcastChannel "ss-flow") */
    SSUI.toast('수업을 종료했어요');
  });

  /* 제목 옆 "진행 중 · 이름"을 누르면 진행 중인 수업 흐름 탭으로 */
  if (flowState) flowState.addEventListener('click', function () { if (state.live) selectFlow(state.live, true); });

  /* QR 버튼 → 학생 초대 창 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-qr]');
    if (!b) return;
    var f = b.closest('.ss-flow'), title = f ? f.getAttribute('data-title') : (state.live ? flowById(state.live).getAttribute('data-title') : '');
    $('#invite-title').textContent = title;
    SSUI.openModal($('#invite'));
  });

  /* 화면 색상: 선택하면 바로 적용(SSTheme.set 안에서 서버 저장을 연결하세요) */
  function syncPal() { $$('input[name="pal"]').forEach(function (r) { r.checked = r.value === SSTheme.get(); }); }
  $$('input[name="pal"]').forEach(function (r) { r.addEventListener('change', function () { if (r.checked) SSTheme.set(r.value); }); });
  document.addEventListener('ss:modal-open', function (e) { if (e.detail && e.detail.id === 'palette') syncPal(); });
  document.addEventListener('ss:palette', syncPal);
  syncPal();

  /* 수업 흐름이 없으면 탭·틀 대신 반투명 자리만 */
  var none = !flows.length;
  if (flowEmpty) flowEmpty.hidden = !none;
  tabs.hidden = none; $('#flows').hidden = none;
  if (!none) selectFlow(state.live || flows[0].getAttribute('data-flow'));
  render();
})();
