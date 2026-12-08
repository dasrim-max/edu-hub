/* 앱 요청 게시판 시안 B2 동작(예시 데이터). 요청 3가지:
   new 새 앱(추천 100개면 개발 반영) · improve 기존 앱 고치기(앱 카드를 고르고 요구 사항, 추천 30개면 반영) · bug 오류 신고(추천 없음, 나와 관리자만)
   실제 연결 때: 앱 목록은 관리자 앱 등록 표(apps), 요청·추천·신고는 서버 함수. 교사가 쓴 글은 textContent 로만 넣어요. */
(function () {
  'use strict';
  var GOAL = { new: 100, improve: 30 };
  var CATS = { lesson: '수업용', study: '학습용', game: '게임용', class: '학급 운영' };
  var BUG = { new: ['접수됨', ''], check: ['확인 중', 'ss-badge--teacher'], fixed: ['고쳤어요', 'ss-badge--on'] };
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
    { id: 7, kind: 'improve', app: 'moaboard', title: '카드에 음성 녹음', feats: ['학생이 말로 올리기'], votes: 4, days: 0, mine: true }
  ];
  var BUGS = [
    { id: 11, app: 'weather', title: '태블릿에서 시작 단추가 안 눌려요', text: '갤럭시 탭에서 첫 화면 시작 단추를 눌러도 반응이 없어요', device: '태블릿', status: 'check', days: 1 },
    { id: 12, app: 'moaboard', title: '사진 올리기가 멈춰요', text: '휴대폰 사진(10MB)을 올리면 계속 불러오는 중이에요', device: '휴대폰', status: 'fixed', days: 6 }
  ];
  var st = { kind: 'all', cat: 'all', app: null };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function when(d) { return d === 0 ? '오늘' : d + '일 전'; }
  function goal(r) { return GOAL[r.kind]; }
  function isDone(r) { return r.votes >= goal(r) || r.status === 'dev' || r.status === 'done'; }
  function toast(t) { if (window.SSUI && SSUI.toast) SSUI.toast(t); }
  function thumb(a) {
    var t = el('span', 'ss-thumb ss-thumb--xs' + (a.shot ? '' : ' ss-thumb--empty')); t.setAttribute('aria-hidden', 'true');
    if (a.shot) { var i = el('img'); i.src = a.shot; i.alt = ''; t.append(i); } else t.textContent = a.e || '';
    return t;
  }
  function appCard(a, pressed) {
    var b = el('button', 'ss-appcard ss-appcard--flow'); b.type = 'button'; b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    var s = el('span', 'ss-appcard__shot' + (a.shot ? '' : ' ss-appcard__shot--empty'));
    if (a.shot) { var i = el('img'); i.src = a.shot; i.alt = ''; s.append(i); } else { s.append(el('i', null, a.e || ''), el('small', null, '화면 준비 중')); s.firstChild.setAttribute('aria-hidden', 'true'); }
    b.append(s, el('span', 'ss-appcard__name', a.name));
    return b;
  }

  function card(r) {
    var li = el('li', 'ss-req__card ss-req__item' + (isDone(r) ? ' is-done' : ''));
    var meta = el('div', 'ss-req__meta');
    if (r.kind === 'improve') { var a = appOf(r.app); var ap = el('span', 'ss-req__app'); ap.append(thumb(a), el('span', null, a.name)); li.append(ap); meta.append(el('span', 'ss-badge ss-badge--teacher', '기능 추가')); }
    else meta.append(el('span', 'ss-badge', CATS[r.cat]));
    if (r.votes >= goal(r)) meta.append(el('span', 'ss-badge ss-badge--on', '개발 반영'));
    meta.append(el('span', null, when(r.days)));
    var fs = el('ul', 'ss-req__feats'); r.feats.forEach(function (f) { fs.append(el('li', null, f)); });
    var g = el('div', 'ss-req__goalbar'); var m = document.createElement('meter'); m.className = 'ss-meter'; m.min = 0; m.max = goal(r); m.value = Math.min(r.votes, goal(r));
    m.setAttribute('aria-label', '추천 ' + r.votes + ' / ' + goal(r));
    g.append(m, el('small', 'ss-req__left', isDone(r) ? '개발 반영' : (goal(r) - r.votes) + '개 더 모이면 개발 반영 (목표 ' + goal(r) + ')'));
    var b = el('button', 'ss-req__vote ss-req__vote--wide'); b.type = 'button'; b.setAttribute('aria-pressed', r.voted ? 'true' : 'false');
    b.append(el('b', null, String(r.votes)), el('span', null, r.mine ? '내 요청' : (r.voted ? '추천함' : '추천'))); if (r.mine) b.disabled = true;
    b.addEventListener('click', function () { r.voted = !r.voted; r.votes += r.voted ? 1 : -1; toast(r.voted ? '추천했어요' : '추천을 취소했어요'); render(); });
    li.append(meta, el('p', 'ss-req__title', r.title), fs, g, b);
    return li;
  }
  function bugRow(r) {
    var a = appOf(r.app), li = el('li', 'ss-req__bug');
    var body = el('div', 'ss-req__body'), meta = el('div', 'ss-req__meta');
    meta.append(el('span', null, a.name), el('span', null, r.device), el('span', null, when(r.days)));
    body.append(el('b', 'ss-req__title', r.title), el('p', null, r.text), meta);
    var s = BUG[r.status]; li.append(thumb(a), body, el('span', 'ss-badge ' + s[1], s[0]));
    return li;
  }

  function render() {
    var bugs = st.kind === 'bug';
    $('[data-req2-boards]').hidden = bugs; $('[data-req2-bugsec]').hidden = !bugs;
    if (bugs) {
      var ul = $('[data-req2-bugs]'); ul.replaceChildren();
      BUGS.forEach(function (r) { ul.append(bugRow(r)); });
      if (!BUGS.length) ul.append(el('li', 'ss-empty', '아직 보낸 오류 신고가 없어요'));
      return;
    }
    var sort = $('[data-req2-sort]').value;
    var list = DATA.filter(function (r) { return st.kind === 'all' || r.kind === st.kind; }).sort(function (a, b) { return sort === 'new' ? a.days - b.days : b.votes - a.votes; });
    var done = list.filter(isDone), open = list.filter(function (r) { return !isDone(r); });
    var catOf = function (r) { return r.kind === 'improve' ? appOf(r.app).cat : r.cat; };
    open = open.filter(function (r) { return (st.cat === 'all' || catOf(r) === st.cat) && (!st.app || r.app === st.app); });
    $('[data-req2-done]').replaceChildren.apply($('[data-req2-done]'), done.map(card));
    $('[data-req2-done]').closest('section').hidden = !done.length;
    $('[data-req2-list]').replaceChildren.apply($('[data-req2-list]'), open.map(card));
    var empty = $('[data-req2-empty]'); empty.replaceChildren();
    if (!open.length) { var e = el('div', 'ss-empty'); e.append(el('b', null, '조건에 맞는 요청이 없어요'), el('span', null, '분류나 앱을 바꾸거나 새로 요청해 주세요.')); empty.append(e); }
    // 기존 앱 고치기: 앱 카드로 그 앱의 요청만 보기
    var af = $('[data-req2-appfilter]'); af.hidden = st.kind !== 'improve'; $('[data-req2-cats-row] .ss-pills').hidden = st.kind === 'improve';
    if (st.kind === 'improve') {
      af.replaceChildren();
      APPS.forEach(function (a) {
        var n = DATA.filter(function (r) { return r.app === a.slug; }).length; if (!n) return;
        var c = appCard(a, st.app === a.slug); c.append(el('span', 'ss-appcard__sub', '요청 ' + n + '개'));
        c.addEventListener('click', function () { st.app = st.app === a.slug ? null : a.slug; render(); });
        af.append(c);
      });
    }
  }

  $$('[data-req2-kinds] [data-kind]').forEach(function (t) {
    t.addEventListener('click', function () {
      st.kind = t.getAttribute('data-kind'); st.app = null;
      $$('[data-req2-kinds] [data-kind]').forEach(function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      render();
    });
  });
  $$('[data-req2-cats] [data-cat]').forEach(function (p) {
    p.addEventListener('click', function () {
      st.cat = p.getAttribute('data-cat');
      $$('[data-req2-cats] [data-cat]').forEach(function (x) { x.setAttribute('aria-pressed', x === p ? 'true' : 'false'); });
      render();
    });
  });
  $('[data-req2-sort]').addEventListener('change', render);

  /* ---- 요청하기 창 ---- */
  var scrim = $('#req2-new'), body = $('[data-req2-body]'), foot = $('[data-req2-foot]'), stepEl = $('[data-req2-step]');
  function btn(text, cls, fn) { var b = el('button', 'ss-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function cancel() { var b = btn('취소'); b.setAttribute('data-ss-close', ''); return b; }
  function field(label, input, hint) { var d = el('div'); var l = el('label', 'ss-label', label); l.htmlFor = input.id; d.append(l, input); if (hint) d.append(el('p', 'ss-hint', hint)); return d; }
  function input(id, ph, max) { var i = el('input', 'ss-input'); i.id = id; i.placeholder = ph; i.maxLength = max; i.autocomplete = 'off'; return i; }
  function area(id, ph) { var t = el('textarea', 'ss-textarea'); t.id = id; t.placeholder = ph; t.maxLength = 320; return t; }
  function lines(t) { return t.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); }

  function step1() {
    stepEl.textContent = '1 / 종류 고르기';
    var wrap = el('div', 'ss-req__choose');
    [['new', '새 앱 요청', '쌤허브에 없는 앱이 필요해요 · 추천 100개면 개발 반영'],
     ['improve', '기존 앱 고치기·기능 추가', '쓰고 있는 앱에 기능을 더하거나 바꾸고 싶어요 · 추천 30개면 반영'],
     ['bug', '오류 신고', '앱이 안 되거나 이상해요 · 추천 없이 바로 관리자에게']].forEach(function (c) {
      var b = el('button', 'ss-req__choice'); b.type = 'button'; b.append(el('b', null, c[1]), el('small', null, c[2]));
      b.addEventListener('click', function () { c[0] === 'new' ? step3('new') : step2(c[0]); });
      wrap.append(b);
    });
    body.replaceChildren(wrap); foot.replaceChildren(cancel());
  }
  function step2(kind) {
    stepEl.textContent = '2 / 앱 고르기';
    var grid = el('div', 'ss-req__appfilter');
    APPS.forEach(function (a) { var c = appCard(a, false); c.addEventListener('click', function () { step3(kind, a); }); grid.append(c); });
    body.replaceChildren(el('p', 'ss-req__note', kind === 'bug' ? '오류가 난 앱을 골라 주세요.' : '고치거나 기능을 더할 앱을 골라 주세요.'), grid);
    foot.replaceChildren(btn('← 앞으로', '', step1), cancel());
  }
  function step3(kind, app) {
    stepEl.textContent = kind === 'new' ? '2 / 내용 쓰기' : '3 / 내용 쓰기';
    var msg = el('p', 'ss-alert ss-alert--error'); msg.setAttribute('role', 'alert'); msg.hidden = true;
    var say = function (t) { msg.textContent = t; msg.hidden = !t; };
    var parts = [], title, cat, feats, text, dev;
    if (app) { var p = el('div', 'ss-req__picked'); p.append(thumb(app), el('b', null, app.name), btn('앱 바꾸기', 'ss-btn--sm ss-btn--ghost', function () { step2(kind); })); parts.push(p); }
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
      text = area('q-text', '무엇을 했을 때 어떻게 되었는지 적어 주세요\n예: 첫 화면에서 시작을 눌러도 반응이 없어요');
      dev = el('select', 'ss-select'); dev.id = 'q-dev'; ['PC', '태블릿', '휴대폰', '전자칠판'].forEach(function (d) { var op = el('option', null, d); op.value = d; dev.append(op); });
      parts.push(field('무엇이 안 되나요', title), field('자세히', text, '학생 이름이나 개인정보는 적지 말아 주세요.'), field('쓴 기기', dev));
    }
    parts.push(msg);
    var send = btn(kind === 'bug' ? '오류 보내기' : '요청 올리기', 'ss-btn--main', function () {
      if (!title.value.trim()) { say(kind === 'bug' ? '무엇이 안 되는지 적어 주세요.' : '제목을 적어 주세요.'); title.focus(); return; }
      if (kind === 'new' && !cat.value) { say('분류를 골라 주세요.'); cat.focus(); return; }
      if (kind !== 'bug' && !lines(feats).length) { say('한 줄 이상 적어 주세요.'); feats.focus(); return; }
      if (kind === 'bug') { BUGS.unshift({ id: Date.now(), app: app.slug, title: title.value.trim(), text: text.value.trim(), device: dev.value, status: 'new', days: 0 }); }
      else DATA.push({ id: Date.now(), kind: kind, cat: kind === 'new' ? cat.value : null, app: app ? app.slug : null, title: title.value.trim(), feats: lines(feats).slice(0, 5), votes: 1, days: 0, mine: true });
      scrim.hidden = true; toast(kind === 'bug' ? '오류 신고를 보냈어요. 관리자가 확인할게요' : '요청을 올렸어요. 내 추천 1개가 먼저 들어가요'); render();
    });
    body.replaceChildren.apply(body, parts);
    foot.replaceChildren(btn('← 앞으로', '', kind === 'new' ? step1 : function () { step2(kind); }), cancel(), send);
    title.focus();
  }
  $('[data-req2-new]').addEventListener('click', function () { step1(); scrim.hidden = false; var f = $('.ss-req__choice', scrim); if (f) f.focus(); });

  render();
})();
