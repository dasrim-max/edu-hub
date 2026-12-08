/* 앱 요청 게시판 시안 B3 동작(예시 데이터). 세 가지 요청을 한 모양으로:
   new 새 앱 제안(추천 100개면 개발) · improve 기존 앱 고치기(앱을 고르고, 추천 30개면 개발) · bug 오류 신고(추천 없음, 나와 관리자만)
   카드는 셋 다 같은 틀: 위(앱 사진·이름 + 종류 배지) → 분류·날짜 → 제목 → 내용 → 막대 → 추천 단추 또는 처리 상태.
   실제 연결 때: 앱 목록은 관리자 앱 등록 표(apps), 요청·추천·신고는 서버 함수. 교사가 쓴 글은 textContent 로만 넣어요. */
(function () {
  'use strict';
  var GOAL = { new: 100, improve: 30 };
  var KIND = { new: ['제안', ''], improve: ['고치기', 'ss-badge--teacher'], bug: ['오류', 'ss-badge--live'] };
  var TITLE = { new: '새 앱 제안', improve: '기존 앱 고치기', bug: '오류 신고' };
  var CATS = { lesson: '수업용', study: '학습용', game: '게임용', class: '학급 운영' };
  var BUG = [['접수됨', '관리자에게 보냈어요'], ['확인 중', '관리자가 살펴보고 있어요'], ['고쳤어요', '고쳤어요. 다시 써 보세요']];
  var APPS = [
    { slug: 'moaboard', name: '모아보드', cat: 'class', shot: 'img/apps/board.png' },
    { slug: 'weather', name: '날씨 만들기 게임', cat: 'game', shot: 'img/apps/weather.png' },
    { slug: 'newscaster', name: '뉴스캐스터', cat: 'lesson', shot: '', e: '📰' },
    { slug: 'weathercast', name: '기상캐스터 스튜디오', cat: 'lesson', shot: '', e: '🌦' },
    { slug: 'timer', name: '타이머', cat: 'lesson', shot: 'img/apps/timer.png' }
  ];
  var appOf = function (s) { return APPS.filter(function (a) { return a.slug === s; })[0]; };
  var DATA = [
    { id: 1, kind: 'new', cat: 'lesson', title: '모둠 발표 타이머', feats: ['모둠마다 발표 시간 재기', '끝나기 30초 전 알림'], votes: 132, days: 12, mine: true },
    { id: 2, kind: 'improve', app: 'moaboard', title: '모둠별로 보드 나누기', feats: ['모둠마다 칸 따로', '모둠 이름 붙이기'], votes: 34, days: 8 },
    { id: 3, kind: 'new', cat: 'study', title: '받아쓰기 채점', feats: ['문제 읽어 주기', '자동 채점', '틀린 낱말 다시 풀기'], votes: 87, days: 5 },
    { id: 4, kind: 'improve', app: 'weather', title: '단계 고르기', feats: ['쉬움·보통·어려움', '학년별 문제'], votes: 21, days: 3, voted: true },
    { id: 5, kind: 'improve', app: 'newscaster', title: '자막 글자 크기 바꾸기', feats: ['자막 크게·작게'], votes: 9, days: 1 },
    { id: 6, kind: 'new', cat: 'game', title: '구구단 달리기', feats: ['맞히면 앞으로', '단 고르기'], votes: 64, days: 3 },
    { id: 7, kind: 'improve', app: 'moaboard', title: '카드에 음성 녹음', feats: ['학생이 말로 올리기'], votes: 4, days: 0, mine: true },
    { id: 11, kind: 'bug', app: 'weather', title: '태블릿에서 시작 단추가 안 눌려요', feats: ['첫 화면 시작 단추를 눌러도 반응이 없어요'], device: '태블릿', status: 1, days: 1 },
    { id: 12, kind: 'bug', app: 'moaboard', title: '사진 올리기가 멈춰요', feats: ['휴대폰 사진(10MB)을 올리면 계속 불러오는 중이에요'], device: '휴대폰', status: 2, days: 6 }
  ];
  var st = { kind: 'all', cat: 'all' };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function when(d) { return d === 0 ? '오늘' : d + '일 전'; }
  function isDone(r) { return r.kind !== 'bug' && r.votes >= GOAL[r.kind]; }
  function catOf(r) { return r.kind === 'new' ? r.cat : appOf(r.app).cat; }
  function toast(t) { if (window.SSUI && SSUI.toast) SSUI.toast(t); }
  function thumb(a) {
    var t = el('span', 'ss-thumb ss-thumb--xs' + (a && a.shot ? '' : ' ss-thumb--empty')); t.setAttribute('aria-hidden', 'true');
    if (a && a.shot) { var i = el('img'); i.src = a.shot; i.alt = ''; t.append(i); } else t.textContent = a ? (a.e || '') : '＋';
    return t;
  }
  function appCard(a) {
    var b = el('button', 'ss-appcard ss-appcard--flow'); b.type = 'button';
    var s = el('span', 'ss-appcard__shot' + (a.shot ? '' : ' ss-appcard__shot--empty'));
    if (a.shot) { var i = el('img'); i.src = a.shot; i.alt = ''; s.append(i); } else { var e = el('i', null, a.e || ''); e.setAttribute('aria-hidden', 'true'); s.append(e, el('small', null, '화면 준비 중')); }
    b.append(s, el('span', 'ss-appcard__name', a.name));
    return b;
  }

  /* 카드 한 모양: 새 앱·고치기·오류 모두 */
  function card(r) {
    var bug = r.kind === 'bug', a = r.app ? appOf(r.app) : null;
    var li = el('li', 'ss-req__card ss-req__item' + (isDone(r) || (bug && r.status === 2) ? ' is-done' : ''));
    var head = el('div', 'ss-req__head'), who = el('span', 'ss-req__app');
    who.append(thumb(a), el('span', null, a ? a.name : '새 앱'));
    head.append(who, el('span', 'ss-badge ' + KIND[r.kind][1], KIND[r.kind][0]));
    var meta = el('div', 'ss-req__meta');
    meta.append(el('span', null, bug ? r.device : CATS[catOf(r)]), el('span', null, when(r.days)));
    var fs = el('ul', 'ss-req__feats'); r.feats.forEach(function (f) { fs.append(el('li', null, f)); });
    var g = el('div', 'ss-req__goalbar'), m = document.createElement('meter'); m.className = 'ss-meter'; m.min = 0;
    var foot;
    if (bug) {
      m.max = 2; m.value = r.status; m.setAttribute('aria-label', '처리 ' + BUG[r.status][0]);
      g.append(m, el('small', 'ss-req__left', BUG[r.status][1]));
      foot = el('div', 'ss-req__vote ss-req__vote--wide ss-req__status'); foot.append(el('b', null, BUG[r.status][0]));
    } else {
      var goal = GOAL[r.kind]; m.max = goal; m.value = Math.min(r.votes, goal); m.setAttribute('aria-label', '추천 ' + r.votes + ' / ' + goal);
      g.append(m, el('small', 'ss-req__left', isDone(r) ? '개발 반영' : (goal - r.votes) + '개 더 모이면 개발 반영 (목표 ' + goal + ')'));
      foot = el('button', 'ss-req__vote ss-req__vote--wide'); foot.type = 'button'; foot.setAttribute('aria-pressed', r.voted ? 'true' : 'false');
      foot.append(el('b', null, String(r.votes)), el('span', null, r.mine ? '내 요청' : (r.voted ? '추천함' : '추천'))); if (r.mine) foot.disabled = true;
      foot.addEventListener('click', function () { r.voted = !r.voted; r.votes += r.voted ? 1 : -1; toast(r.voted ? '추천했어요' : '추천을 취소했어요'); render(); });
    }
    li.append(head, meta, el('p', 'ss-req__title', r.title), fs, g, foot);
    return li;
  }

  function render() {
    var bug = st.kind === 'bug';
    $('[data-req3-tools]').hidden = bug; $('[data-req3-bugnote]').hidden = !bug;
    var sort = $('[data-req3-sort]').value;
    var list = DATA.filter(function (r) { return bug ? r.kind === 'bug' : r.kind !== 'bug' && (st.kind === 'all' || r.kind === st.kind) && (st.cat === 'all' || catOf(r) === st.cat); })
      .sort(function (x, y) { return sort === 'new' || bug ? x.days - y.days : y.votes - x.votes; });
    var done = bug ? [] : list.filter(isDone), open = bug ? list : list.filter(function (r) { return !isDone(r); });
    $('[data-req3-donesec]').hidden = !done.length;
    $('[data-req3-done]').replaceChildren.apply($('[data-req3-done]'), done.map(card));
    $('[data-req3-openh]').textContent = bug ? '내 오류 신고' : '추천 모으는 중';
    $('[data-req3-list]').replaceChildren.apply($('[data-req3-list]'), open.map(card));
    var empty = $('[data-req3-empty]'); empty.replaceChildren();
    if (!open.length) {
      var e = el('div', 'ss-empty');
      e.append(el('b', null, bug ? '보낸 오류 신고가 없어요' : '조건에 맞는 요청이 없어요'), el('span', null, bug ? '앱이 안 되면 위의 "+ 오류 신고"를 눌러 주세요.' : '분류를 바꾸거나 위의 단추로 요청해 주세요.'));
      empty.append(e);
    }
  }

  $$('[data-req3-kinds] [data-kind]').forEach(function (t) {
    t.addEventListener('click', function () {
      st.kind = t.getAttribute('data-kind');
      $$('[data-req3-kinds] [data-kind]').forEach(function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      render();
    });
  });
  $$('[data-req3-cats] [data-cat]').forEach(function (p) {
    p.addEventListener('click', function () {
      st.cat = p.getAttribute('data-cat');
      $$('[data-req3-cats] [data-cat]').forEach(function (x) { x.setAttribute('aria-pressed', x === p ? 'true' : 'false'); });
      render();
    });
  });
  $('[data-req3-sort]').addEventListener('change', render);

  /* ---- 요청 쓰기 창: 누른 단추의 종류로 바로 ---- */
  var scrim = $('#req3-new'), body = $('[data-req3-body]'), foot = $('[data-req3-foot]'), stepEl = $('[data-req3-step]');
  function btn(text, cls, fn) { var b = el('button', 'ss-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function cancel() { var b = btn('취소'); b.setAttribute('data-ss-close', ''); return b; }
  function field(label, input, hint) { var d = el('div'); var l = el('label', 'ss-label', label); l.htmlFor = input.id; d.append(l, input); if (hint) d.append(el('p', 'ss-hint', hint)); return d; }
  function input(id, ph, max) { var i = el('input', 'ss-input'); i.id = id; i.placeholder = ph; i.maxLength = max; i.autocomplete = 'off'; return i; }
  function area(id, ph) { var t = el('textarea', 'ss-textarea'); t.id = id; t.placeholder = ph; t.maxLength = 320; return t; }
  function lines(t) { return t.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); }

  function pickApp(kind) {
    stepEl.textContent = '1 / 앱 고르기';
    var find = el('input', 'ss-input'); find.type = 'search'; find.id = 'q-app-find'; find.placeholder = '앱 이름으로 찾기'; find.autocomplete = 'off';
    var grid = el('div', 'ss-req__appfilter ss-req__apppick');
    var none = el('p', 'ss-req__note', '찾는 앱이 없어요. 이름을 다시 확인해 주세요.');
    function draw() {
      var q = find.value.replace(/\s+/g, '').toLowerCase();
      var hit = APPS.filter(function (a) { return !q || a.name.replace(/\s+/g, '').toLowerCase().indexOf(q) >= 0; });
      grid.replaceChildren.apply(grid, hit.map(function (a) { var c = appCard(a); c.addEventListener('click', function () { write(kind, a); }); return c; }));
      none.hidden = hit.length > 0;
    }
    find.addEventListener('input', draw);
    find.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var b = grid.querySelector('button'); if (b) b.click(); } });
    var lab = el('label', 'ss-label', '앱 찾기'); lab.htmlFor = 'q-app-find';
    body.replaceChildren(el('p', 'ss-req__note', kind === 'bug' ? '오류가 난 앱을 골라 주세요.' : '고치거나 기능을 더할 앱을 골라 주세요.'), lab, find, grid, none);
    draw();
    foot.replaceChildren(cancel());
    find.focus();
  }
  function write(kind, app) {
    stepEl.textContent = kind === 'new' ? '' : '2 / 내용 쓰기';
    var msg = el('p', 'ss-alert ss-alert--error'); msg.setAttribute('role', 'alert'); msg.hidden = true;
    var say = function (t) { msg.textContent = t; msg.hidden = !t; };
    var parts = [], title, cat, feats, dev;
    if (app) { var p = el('div', 'ss-req__picked'); p.append(thumb(app), el('b', null, app.name), btn('앱 바꾸기', 'ss-btn--sm ss-btn--ghost', function () { pickApp(kind); })); parts.push(p); }
    if (kind === 'new') {
      title = input('q-title', '예: 모둠 발표 타이머', 30);
      cat = el('select', 'ss-select'); cat.id = 'q-cat'; [['', '고르기']].concat(Object.keys(CATS).map(function (k) { return [k, CATS[k]]; })).forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; cat.append(op); });
      feats = area('q-feats', '한 줄에 하나씩 (5개까지)\n예: 모둠마다 발표 시간 따로 재기');
      parts.push(field('앱 이름', title), field('분류', cat), field('필요한 기능', feats, '비슷한 요청이 이미 있으면 그 요청을 추천해 주세요.'));
    } else if (kind === 'improve') {
      title = input('q-title', '예: 모둠별로 보드 나누기', 30);
      feats = area('q-feats', '한 줄에 하나씩 (5개까지)\n예: 모둠마다 칸 따로');
      parts.push(field('요청 제목', title), field('원하는 것', feats, '같은 앱에 비슷한 요청이 있으면 그 요청을 추천해 주세요.'));
    } else {
      title = input('q-title', '예: 태블릿에서 시작 단추가 안 눌려요', 40);
      feats = area('q-feats', '무엇을 했을 때 어떻게 되었는지 적어 주세요\n예: 첫 화면에서 시작을 눌러도 반응이 없어요');
      dev = el('select', 'ss-select'); dev.id = 'q-dev'; ['PC', '태블릿', '휴대폰', '전자칠판'].forEach(function (d) { var op = el('option', null, d); op.value = d; dev.append(op); });
      parts.push(field('무엇이 안 되나요', title), field('자세히', feats, '학생 이름이나 개인정보는 적지 말아 주세요.'), field('쓴 기기', dev));
    }
    parts.push(msg);
    var send = btn(kind === 'bug' ? '오류 보내기' : '요청 올리기', 'ss-btn--main', function () {
      if (!title.value.trim()) { say(kind === 'bug' ? '무엇이 안 되는지 적어 주세요.' : '제목을 적어 주세요.'); title.focus(); return; }
      if (kind === 'new' && !cat.value) { say('분류를 골라 주세요.'); cat.focus(); return; }
      if (kind !== 'bug' && !lines(feats).length) { say('한 줄 이상 적어 주세요.'); feats.focus(); return; }
      var r = { id: Date.now(), kind: kind, cat: kind === 'new' ? cat.value : null, app: app ? app.slug : null, title: title.value.trim(), feats: kind === 'bug' ? [feats.value.trim()].filter(Boolean) : lines(feats).slice(0, 5), days: 0 };
      if (kind === 'bug') { r.device = dev.value; r.status = 0; } else { r.votes = 1; r.mine = true; }
      DATA.push(r); scrim.hidden = true;
      toast(kind === 'bug' ? '오류 신고를 보냈어요. 관리자가 확인할게요' : '요청을 올렸어요. 내 추천 1개가 먼저 들어가요'); render();
    });
    body.replaceChildren.apply(body, parts);
    foot.replaceChildren.apply(foot, kind === "new" ? [cancel(), send] : [btn("← 앱 다시 고르기", "", function () { pickApp(kind); }), cancel(), send]);
    title.focus();
  }
  $$('[data-req3-start]').forEach(function (b) {
    b.addEventListener('click', function () {
      var kind = b.getAttribute('data-req3-start');
      $('[data-req3-title]').textContent = TITLE[kind];
      kind === 'new' ? write('new') : pickApp(kind);
      scrim.hidden = false;
    });
  });

  render();
})();
