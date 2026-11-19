/* student.js — 학생 입장 · 대기 · 수업 중 (시안 수준).
   개발 시: 코드 확인, 명단 확인, 수업 상태(시작·전환·종료)를 서버와 실시간으로 연결하세요.
   - QR 로 들어오면 주소에 ?code=XXXXXX 가 있어 ① 코드 입력을 건너뛰어요.
   - 같은 기기에 이전 학생 기록이 있으면 ② "○○ 학생이 맞나요?"를 먼저 물어요.
   - 수업이 끝나도 입장 화면으로 돌아가지 않고 "수업 시간이 아니에요"에서 기다려요. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* 예시 데이터 */
  var CODES = { K7M2QX: 'class', WAIT01: 'wait', END000: 'ended' };
  var ROSTER = { '3-2': ['김민준A', '김민준B', '이서연', '박지호', '최하윤', '정우진', '한도윤'] };
  var MSG = {
    roster: '명단에 없는 이름이에요. 학년·반·이름을 다시 확인해 주세요.',
    code: '참여 코드나 링크가 올바르지 않아요. 선생님께 다시 물어봐 주세요.',
    many: '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.',
    time: '입장할 수 있는 시간이 끝났어요. 선생님께 새 코드를 받아 주세요.',
    homeroom: '선생님이 담임 반을 아직 정하지 않았어요. 선생님께 알려 주세요.'
  };
  var WAIT = {
    off: ['🌙', '지금은 수업 시간이<br>아니에요', '선생님이 수업을 시작하면 화면이 바뀌어요.'],
    prep: ['⏳', '선생님이 활동을<br>준비하고 있어요', '잠시만 기다려 주세요.'],
    no: ['🔒', '지금은 참여할 수<br>없어요', '선생님께 확인해 주세요.']
  };
  var st = { mode: 'auto', fails: 0, lesson: 'class', prev: { cls: '3학년 2반', name: '김민준A' } };

  function go(view) {
    $$('[data-view]').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== view; });
    $('[data-stu-top]').hidden = view === 'class';               /* 수업 중에는 쌤허브 요소 없음 */
    $$('[data-error]').forEach(function (e) { e.hidden = true; });
    var f = $('[data-view="' + view + '"] input, [data-view="' + view + '"] button');
    if (f && view !== 'wait') f.focus();
  }
  function err(view, key) { var e = $('[data-view="' + view + '"] [data-error]'); e.textContent = MSG[key]; e.hidden = false; }
  function wait(kind) {
    var w = WAIT[kind];
    $('[data-wait-emoji]').textContent = w[0]; $('[data-wait-title]').innerHTML = w[1]; $('[data-wait-text]').textContent = w[2];
    go('wait');
  }
  function enterLesson() { if (st.lesson === 'class') go('class'); else wait('off'); }
  function setMode(m) {
    st.mode = m;
    $('[data-auto]').hidden = m !== 'auto'; $('[data-manual]').hidden = m === 'auto';
    $('[data-name-title]').innerHTML = m === 'auto' ? '이름을<br>입력하세요' : '학년·반·이름을<br>입력하세요';
    $$('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === m ? 'true' : 'false'); });
  }
  function afterCode() { if (st.prev) { $('[data-prev-class]').textContent = st.prev.cls; $('[data-prev-name]').textContent = st.prev.name; go('confirm'); } else go('name'); }

  /* ① 코드 */
  $('#code-form').addEventListener('ss:code', function (e) {
    var code = e.detail.value;
    if (st.fails >= 5) { err('code', 'many'); return; }
    if (code.length !== 6) { err('code', 'code'); return; }
    /* 개발 시: 서버에서 코드 확인 → 수업 상태, 반 입력 방식(자동/선택)을 함께 받아요. */
    var r = CODES[code];
    if (!r) { st.fails += 1; err('code', st.fails >= 5 ? 'many' : 'code'); SSUI.resetCode(e.detail.form); return; }
    if (r === 'ended') { err('code', 'time'); return; }
    st.lesson = r === 'wait' ? 'wait' : 'class';
    afterCode();
  });
  /* ② 이전 학생 */
  $('[data-yes]').addEventListener('click', enterLesson);
  $('[data-no]').addEventListener('click', function () { st.prev = null; go('name'); });
  /* ③ 이름 */
  $('#name-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#s-name').value.trim();
    var key = st.mode === 'auto' ? '3-2' : $('#s-grade').value + '-' + $('#s-class').value;
    if (!name || (ROSTER[key] || []).indexOf(name) < 0) { err('name', 'roster'); $('#s-name').focus(); return; }
    st.prev = { cls: key.replace('-', '학년 ') + '반', name: name };   /* 개발 시: 이 기기에 기억 */
    enterLesson();
  });
  /* 수업 중 예시: 보기 고르기 */
  $$('.ss-stu__opt').forEach(function (b) {
    b.addEventListener('click', function () { $$('.ss-stu__opt').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); });
  });

  /* 자동 로그아웃: 20분 무조작 → 1분 전 경고 → 입장 화면으로 */
  SSIdle.start({ onLogout: function () { st.prev = null; SSUI.resetCode($('#code-form')); go('code'); } });

  /* 시안 확인용 (배포 전에 지우기) */
  $$('[data-go]').forEach(function (b) { b.addEventListener('click', function () { var v = b.getAttribute('data-go'); if (v === 'confirm' && !st.prev) st.prev = { cls: '3학년 2반', name: '김민준A' }; go(v); }); });
  $$('[data-mode]').forEach(function (b) { b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); go('name'); }); });
  $$('[data-wait]').forEach(function (b) { b.addEventListener('click', function () { wait(b.getAttribute('data-wait')); }); });
  $$('[data-err]').forEach(function (b) {
    b.addEventListener('click', function () { var k = b.getAttribute('data-err'); var v = (k === 'roster' || k === 'homeroom') ? 'name' : 'code'; go(v); err(v, k); });
  });
  $('[data-idle]').addEventListener('click', function () { SSIdle.showNow(30); });

  /* QR 로 들어온 경우: ?code=… 가 있으면 ① 을 건너뛰어요. */
  var q = new URLSearchParams(location.search).get('code');
  setMode('auto');
  if (q && CODES[q.toUpperCase()]) { st.lesson = CODES[q.toUpperCase()] === 'wait' ? 'wait' : 'class'; afterCode(); } else go('code');
})();
