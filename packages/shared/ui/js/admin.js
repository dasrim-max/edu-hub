/* admin.js — 관리자 화면 (시안 수준). APPS 와 TEACHERS 는 예시 데이터예요.
   개발 시: 서버에서 받아 넣고, 저장·상태 바꾸기에서 서버 요청을 보내세요. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var STYLES = [['Q1','퀴즈쇼'],['Q2','시험지'],['Q3','연습장'],['Q4','깔끔 모던'],['Q5','파스텔 노트'],['B1','스티커 메모'],['B2','칠판 아이디어'],['B3','코르크 게시판'],['B4','화이트보드 마커'],['B5','블루프린트'],['B6','종이 콜라주'],['G1','하늘 도트'],['G2','별밤'],['G3','정글 모험'],['G4','캔디 팝'],['G5','레트로 아케이드'],['G6','마법 학교'],['G7','우주 정거장'],['G8','바닷속'],['G9','운동회'],['G10','양피지 바다 모험'],['G11','네이비·골드 항해'],['G12','민트·포레스트 섬'],['G13','코랄·피치 해변']];
  var COLORS = ['노랑','민트','분홍','하늘','보라','주황','연두','장미','모래','물색'];
  var CATS = ['학습용 앱','학습용 게임','학급 운영','업무'];
  var APPS = [
    { slug: 'survey', name: '설문', url: '/apps/survey/', emoji: '📋', color: 1, cat: 0, style: 'Q4', order: 1, desc: '문항을 만들고 응답을 모아요', show: true },
    { slug: 'board', name: '보드', url: '/apps/board/', emoji: '📌', color: 4, cat: 0, style: 'B1', order: 2, desc: '메모를 붙여 생각을 모아요', show: true },
    { slug: 'weather', name: '날씨 게임', url: '/apps/weather/', emoji: '🌦️', color: 3, cat: 1, style: 'G1', order: 3, desc: '날씨 낱말을 익혀요', show: true }
  ];
  var TEACHERS = [
    { name: '박서윤', mail: 'parkseoyun@goedu.kr', how: '학교 메일', on: true, students: 28, joined: '2026-03-02' },
    { name: '이도현', mail: 'dohyun.lee@korea.kr', how: '공무원 메일', on: true, students: 31, joined: '2026-03-05' },
    { name: '최민아', mail: 'minah@seoul.go.kr', how: '공무원 메일', on: false, students: 0, joined: '2026-04-11' }
  ];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  /* 색이 "자동"이면 앱 이름으로 1~10 중 하나 */
  function autoColor(name) { var h = 0; for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0; return (h % 10) + 1; }
  function colorOf(a) { return a.color || autoColor(a.name || a.slug || '?'); }

  function row(a, i) {
    var colOpts = '<option value="0"' + (!a.color ? ' selected' : '') + '>자동</option>' + COLORS.map(function (n, k) { return '<option value="' + (k + 1) + '"' + (a.color === k + 1 ? ' selected' : '') + '>' + n + '</option>'; }).join('');
    var catOpts = CATS.map(function (n, k) { return '<option value="' + k + '"' + (a.cat === k ? ' selected' : '') + '>' + n + '</option>'; }).join('');
    var styOpts = '<option value="">기본(도트)</option>' + STYLES.map(function (s) { return '<option value="' + s[0] + '"' + (a.style === s[0] ? ' selected' : '') + '>STYLE-' + s[0] + ' ' + s[1] + '</option>'; }).join('');
    return '<tr data-i="' + i + '"' + (a.isNew ? ' style="outline:3px dashed var(--ss-ink);outline-offset:-3px"' : '') + '>' +
      '<td><span class="ss-icon ss-icon--sm" data-c="' + colorOf(a) + '" data-preview>' + esc(a.emoji || '?') + '</span></td>' +
      '<td><input class="ss-input" data-k="slug" value="' + esc(a.slug) + '" placeholder="slug" style="width:90px" aria-label="slug"></td>' +
      '<td><input class="ss-input" data-k="name" value="' + esc(a.name) + '" placeholder="이름" style="width:100px" aria-label="이름"></td>' +
      '<td><input class="ss-input" data-k="url" value="' + esc(a.url) + '" placeholder="/apps/…" style="width:140px" aria-label="주소"></td>' +
      '<td><input class="ss-input" data-k="emoji" value="' + esc(a.emoji) + '" placeholder="😀" style="width:56px" aria-label="아이콘 이모지"></td>' +
      '<td><select class="ss-select" data-k="color" style="width:84px" aria-label="색">' + colOpts + '</select></td>' +
      '<td><select class="ss-select" data-k="cat" style="width:120px" aria-label="분류">' + catOpts + '</select></td>' +
      '<td><select class="ss-select" data-k="style" style="width:190px" aria-label="스타일 번호">' + styOpts + '</select></td>' +
      '<td><input class="ss-input" data-k="order" value="' + esc(a.order) + '" style="width:50px" inputmode="numeric" aria-label="순서"></td>' +
      '<td><input class="ss-input" data-k="desc" value="' + esc(a.desc) + '" placeholder="한 줄 설명" style="width:220px" aria-label="설명"></td>' +
      '<td><label class="ss-check"><input type="checkbox" data-k="show"' + (a.show ? ' checked' : '') + ' aria-label="보임"></label></td></tr>';
  }
  function renderApps() { $('[data-apps]').innerHTML = APPS.map(row).join(''); }

  $('[data-apps]').addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-k'); if (!k) return;
    var tr = e.target.closest('tr'), a = APPS[+tr.getAttribute('data-i')];
    a[k] = k === 'show' ? e.target.checked : (k === 'color' || k === 'cat') ? +e.target.value : e.target.value;
    var pv = $('[data-preview]', tr); pv.textContent = a.emoji || '?'; pv.setAttribute('data-c', colorOf(a));
  });
  $('[data-add-row]').addEventListener('click', function () {
    APPS.push({ slug: '', name: '', url: '', emoji: '', color: 0, cat: 0, style: '', order: APPS.length + 1, desc: '', show: false, isNew: true });
    renderApps(); var inputs = document.querySelectorAll('[data-k="slug"]'); inputs[inputs.length - 1].focus();
  });
  $('[data-save-apps]').addEventListener('click', function () {
    var bad = APPS.filter(function (a) { return !a.slug || !a.name || !a.emoji; });
    if (bad.length) { SSUI.toast('slug, 이름, 아이콘을 모두 채워 주세요'); return; }
    APPS.forEach(function (a) { a.isNew = false; }); renderApps();
    /* 개발 시: APPS 를 서버에 저장 */
    SSUI.toast('저장했어요. 교사 홈 앱 목록에 바로 반영돼요');
  });

  function renderTeachers() {
    $('[data-teachers]').innerHTML = TEACHERS.map(function (t, i) {
      return '<tr><td>' + esc(t.name) + '</td><td>' + esc(t.mail) + '</td><td>' + esc(t.how) + '</td>' +
        '<td><span class="ss-badge ' + (t.on ? 'ss-badge--on">정상' : 'ss-badge--off">정지') + '</span> ' +
        '<button class="ss-btn ss-btn--sm' + (t.on ? '' : ' ss-btn--yellow') + '" type="button" data-toggle="' + i + '">' + (t.on ? '정지' : '정상으로') + '</button></td>' +
        '<td>' + t.students + '</td><td>' + t.joined + '</td></tr>';
    }).join('');
    $('[data-teacher-count]').textContent = '총 ' + TEACHERS.length + '명 · 정상 ' + TEACHERS.filter(function (t) { return t.on; }).length + '명';
  }
  $('[data-teachers]').addEventListener('click', function (e) {
    var b = e.target.closest('[data-toggle]'); if (!b) return;
    var t = TEACHERS[+b.getAttribute('data-toggle')]; t.on = !t.on; renderTeachers();
    /* 개발 시: 상태 변경을 서버에 저장 */
    SSUI.toast(t.name + ' 선생님을 ' + (t.on ? '정상으로 바꿨어요' : '정지했어요'));
  });

  renderApps(); renderTeachers();
})();
