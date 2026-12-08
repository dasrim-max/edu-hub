/* 앱 요청 게시판 시안 동작 (request-a/b/c.html). 시안용 예시 데이터로 그려요.
   실제 연결 때: 목록은 서버에서 읽고, 추천은 교사 한 사람이 요청마다 한 번(다시 누르면 취소), 요청 쓰기는 서버에 저장.
   교사가 쓴 글(앱 이름·기능)은 textContent 로만 넣어요. */
(function () {
  'use strict';
  var GOAL = 100; // 추천이 이만큼 모이면 개발에 반영
  var CATS = { lesson: '수업용', study: '학습용', game: '게임용', class: '학급 운영' };
  var DATA = [
    { id: 1, cat: 'lesson', title: '모둠 발표 타이머', feats: ['모둠마다 발표 시간 따로 재기', '끝나기 30초 전 알림', '큰 화면 전체 보기'], votes: 132, days: 12, mine: true },
    { id: 2, cat: 'class', title: '1인 1역 관리판', feats: ['역할을 주마다 자동으로 돌리기', '학생이 한 일 체크', '학급 게시용 인쇄'], votes: 101, days: 20 },
    { id: 3, cat: 'study', title: '받아쓰기 채점', feats: ['문제 음성 읽어 주기', '학생 답 자동 채점', '틀린 낱말만 다시 풀기'], votes: 87, days: 5 },
    { id: 4, cat: 'game', title: '구구단 달리기', feats: ['맞히면 캐릭터가 앞으로', '단 고르기', '반 전체 이어 달리기'], votes: 64, days: 3 },
    { id: 5, cat: 'game', title: '영어 단어 짝 맞추기', feats: ['교사가 단어 목록 넣기', '그림과 낱말 짝 맞추기'], votes: 45, days: 9 },
    { id: 6, cat: 'lesson', title: '발표자 뽑기', feats: ['이미 뽑힌 학생은 빼고 뽑기', '모둠 단위로 뽑기'], votes: 23, days: 1, voted: true },
    { id: 7, cat: 'study', title: '독서 기록장', feats: ['읽은 책 한 줄 느낌', '반 전체 읽은 권수 막대'], votes: 12, days: 2 },
    { id: 8, cat: 'class', title: '칭찬 스티커판', feats: ['학생별 스티커 붙이기', '모으면 보상 알림'], votes: 9, days: 0 }
  ];
  var root = document.querySelector('[data-req-view]');
  if (!root) return;
  var view = root.getAttribute('data-req-view');

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function when(d) { return d === 0 ? '오늘' : d + '일 전'; }
  function left(r) { return r.votes >= GOAL ? '개발 반영' : (GOAL - r.votes) + '개 더 모이면 개발 반영'; }

  function voteBtn(r, wide) {
    var b = el('button', 'ss-req__vote' + (wide ? ' ss-req__vote--wide' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', r.voted ? 'true' : 'false');
    b.setAttribute('aria-label', r.title + ' 추천');
    if (r.mine) b.disabled = true;
    b.append(el('b', null, String(r.votes)), el('span', null, r.mine ? '내 요청' : (r.voted ? '추천함' : '추천')));
    b.addEventListener('click', function () {
      r.voted = !r.voted; r.votes += r.voted ? 1 : -1;
      if (window.SSUI && SSUI.toast) SSUI.toast(r.voted ? '추천했어요' : '추천을 취소했어요');
      render();
    });
    return b;
  }
  function goalbar(r) {
    var g = el('div', 'ss-req__goalbar');
    var m = document.createElement('meter'); m.className = 'ss-meter'; m.min = 0; m.max = GOAL; m.value = Math.min(r.votes, GOAL);
    m.setAttribute('aria-label', '추천 ' + r.votes + ' / ' + GOAL);
    g.append(m, el('small', 'ss-req__left', left(r)));
    return g;
  }
  function meta(r) {
    var m = el('div', 'ss-req__meta');
    m.append(el('span', 'ss-badge', CATS[r.cat]));
    if (r.votes >= GOAL) m.append(el('span', 'ss-badge ss-badge--on', '개발 반영'));
    m.append(el('span', null, when(r.days)));
    return m;
  }
  function feats(r) { var u = el('ul', 'ss-req__feats'); r.feats.forEach(function (f) { u.append(el('li', null, f)); }); return u; }
  function sorted(list) {
    var s = (document.querySelector('[data-req-sort]') || {}).value || 'votes';
    return list.slice().sort(function (a, b) { return s === 'new' ? a.days - b.days : b.votes - a.votes; });
  }
  function itemAttrs(node, r) { node.setAttribute('data-cat', r.cat); node.setAttribute('data-name', r.title + ' ' + r.feats.join(' ')); if (r.votes >= GOAL) node.classList.add('is-done'); node.classList.add('ss-req__item'); return node; }

  function render() {
    var list = document.querySelector('[data-req-list]');
    var keepHidden = {}; list.querySelectorAll('[data-cat]').forEach(function (n) { keepHidden[n.getAttribute('data-id')] = n.hidden; });
    list.replaceChildren();
    if (view === 'a') {
      sorted(DATA).forEach(function (r) {
        var row = itemAttrs(el('li', 'ss-req__row'), r); row.setAttribute('data-id', r.id);
        var body = el('div', 'ss-req__body'); body.append(el('p', 'ss-req__title', r.title), meta(r), feats(r));
        row.append(voteBtn(r), body, goalbar(r)); list.append(row);
      });
    } else if (view === 'b') {
      var done = document.querySelector('[data-req-done]'); done.replaceChildren();
      sorted(DATA).forEach(function (r) {
        var c = itemAttrs(el('li', 'ss-req__card'), r); c.setAttribute('data-id', r.id);
        c.append(meta(r), el('p', 'ss-req__title', r.title), feats(r), goalbar(r), voteBtn(r, true));
        (r.votes >= GOAL ? done : list).append(c);
      });
    } else {
      var on = document.querySelector('[data-req-tab][aria-selected="true"]'), tab = on ? on.getAttribute('data-req-tab') : 'open';
      var rows = sorted(DATA).filter(function (r) { return tab === 'done' ? r.votes >= GOAL : r.votes < GOAL; });
      rows.forEach(function (r, i) {
        var row = itemAttrs(el('li', 'ss-req__rank'), r); row.setAttribute('data-id', r.id);
        var body = el('div', 'ss-req__body'); body.append(el('p', 'ss-req__title', r.title), meta(r), feats(r), el('small', 'ss-req__left', left(r)));
        row.append(el('span', 'ss-req__no', String(i + 1)), body, voteBtn(r)); list.append(row);
      });
    }
    list.querySelectorAll('[data-cat]').forEach(function (n) { if (keepHidden[n.getAttribute('data-id')]) n.hidden = true; });
    var empty = document.querySelector('[data-ss-empty]'); if (empty) empty.hidden = list.querySelector('[data-cat]:not([hidden])') !== null;
    var cnt = document.querySelector('[data-req-count]'); if (cnt) cnt.textContent = '요청 ' + DATA.length + '개';
  }

  var sortSel = document.querySelector('[data-req-sort]'); if (sortSel) sortSel.addEventListener('change', render);
  document.querySelectorAll('[data-req-tab]').forEach(function (t) {
    t.addEventListener('click', function () {
      document.querySelectorAll('[data-req-tab]').forEach(function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      render();
    });
  });

  /* 요청 쓰기: 앱 이름·분류·필요한 기능(필수), 쓰는 장면(선택) */
  document.querySelectorAll('[data-req-form]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = f.elements.title.value.trim(), cat = f.elements.cat.value, fs = f.elements.feats.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      var msg = f.querySelector('[data-req-msg]');
      if (!name || !cat || !fs.length) { msg.textContent = '앱 이름, 분류, 필요한 기능을 모두 적어 주세요.'; msg.hidden = false; return; }
      msg.hidden = true;
      DATA.push({ id: Date.now(), cat: cat, title: name, feats: fs.slice(0, 5), votes: 1, days: 0, mine: true });
      f.reset(); render();
      var close = f.closest('.ss-scrim') && f.closest('.ss-scrim').querySelector('[data-ss-close]'); if (close) close.click();
      if (window.SSUI && SSUI.toast) SSUI.toast('요청을 올렸어요. 내 추천 1개가 먼저 들어가요');
    });
  });

  render();
})();
