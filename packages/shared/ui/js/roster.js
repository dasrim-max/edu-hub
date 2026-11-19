/* roster.js — 학생 명단 (시안 수준). STUDENTS 는 예시 데이터예요.
   개발 시: 목록을 서버에서 받아 넣고, 추가·수정·삭제·일괄 등록에서 서버 요청을 보내세요. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var MAX = 1000;
  var STUDENTS = [
    [3, 2, '김민준A'], [3, 2, '김민준B'], [3, 2, '박지호'], [3, 2, '이서연'], [3, 2, '정우진'],
    [3, 2, '최하윤'], [3, 2, '한도윤'], [3, 1, '강하은'], [3, 1, '윤시우']
  ].map(function (r, i) { return { id: 's' + i, grade: r[0], cls: r[1], name: r[2] }; });
  var seq = 100, view = { grade: 3, cls: 2 }, editing = null, pending = [];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function opts(sel, from, to, unit, cur) {
    var o = ''; for (var i = from; i <= to; i++) o += '<option value="' + i + '"' + (i === cur ? ' selected' : '') + '>' + i + unit + '</option>';
    sel.innerHTML = o;
  }
  opts($('#f-grade'), 1, 6, '학년', view.grade); opts($('#f-class'), 1, 15, '반', view.cls);
  opts($('#a-grade'), 1, 6, '', view.grade); opts($('#a-class'), 1, 15, '', view.cls);

  /* 같은 반에 같은 이름이 있으면 A, B, C… 를 붙여요. */
  function uniqueName(grade, cls, name) {
    var same = STUDENTS.filter(function (s) { return s.grade === grade && s.cls === cls && s.name.replace(/[A-Z]$/, '') === name; });
    if (!same.length) return name;
    if (same.length === 1 && same[0].name === name) same[0].name = name + 'A';
    return name + String.fromCharCode(65 + same.length);
  }

  function render() {
    var rows = STUDENTS.filter(function (s) { return s.grade === view.grade && s.cls === view.cls; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    $('[data-rows]').innerHTML = rows.map(function (s) {
      if (editing === s.id) {
        return '<tr><td>' + s.grade + '</td><td>' + s.cls + '</td><td><input class="ss-input" data-edit-input value="' + esc(s.name) + '" aria-label="이름 고치기"></td>' +
          '<td><button class="ss-btn ss-btn--sm ss-btn--yellow" type="button" data-save="' + s.id + '">저장</button> <button class="ss-btn ss-btn--sm" type="button" data-cancel>취소</button></td></tr>';
      }
      return '<tr><td>' + s.grade + '</td><td>' + s.cls + '</td><td>' + esc(s.name) + '</td>' +
        '<td><button class="ss-btn ss-btn--sm" type="button" data-edit="' + s.id + '">수정</button> <button class="ss-btn ss-btn--sm" type="button" data-del="' + s.id + '">삭제</button></td></tr>';
    }).join('');
    $('[data-shown]').textContent = rows.length + '명';
    $('[data-total]').textContent = '전체 ' + STUDENTS.length + ' / ' + MAX.toLocaleString();
    $('[data-list-empty]').hidden = rows.length > 0;
    $('[data-clear-class]').disabled = rows.length === 0;
    var ed = $('[data-edit-input]'); if (ed) ed.focus();
  }

  $('#f-grade').addEventListener('change', function (e) { view.grade = +e.target.value; editing = null; render(); });
  $('#f-class').addEventListener('change', function (e) { view.cls = +e.target.value; editing = null; render(); });

  $('[data-rows]').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-edit')) { editing = b.getAttribute('data-edit'); render(); }
    else if (b.hasAttribute('data-cancel')) { editing = null; render(); }
    else if (b.hasAttribute('data-save')) {
      var v = $('[data-edit-input]').value.trim(); if (!v) return;
      STUDENTS.filter(function (s) { return s.id === b.getAttribute('data-save'); })[0].name = v;
      editing = null; render(); SSUI.toast('이름을 고쳤어요');
    } else if (b.hasAttribute('data-del')) {
      var id = b.getAttribute('data-del'), idx = -1;
      STUDENTS.forEach(function (s, i) { if (s.id === id) idx = i; });
      var removed = STUDENTS.splice(idx, 1)[0]; render();
      SSUI.toast(removed.name + ' 학생을 지웠어요', { action: '되돌리기', onAction: function () { STUDENTS.splice(idx, 0, removed); render(); } });
    }
  });
  $('[data-rows]').addEventListener('keydown', function (e) {
    if (e.target.hasAttribute('data-edit-input') && e.key === 'Enter') { var s = $('[data-save]'); if (s) s.click(); }
    if (e.target.hasAttribute('data-edit-input') && e.key === 'Escape') { editing = null; render(); }
  });

  /* 한 명 추가 */
  $('#add-one').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('[data-add-error]'), g = +$('#a-grade').value, c = +$('#a-class').value, n = $('#a-name').value.trim();
    err.hidden = true;
    if (!n) { err.textContent = '이름을 입력해 주세요.'; err.hidden = false; $('#a-name').focus(); return; }
    if (STUDENTS.length >= MAX) { err.textContent = '한 교사당 최대 1,000명까지 저장할 수 있어요.'; err.hidden = false; return; }
    var name = uniqueName(g, c, n);
    STUDENTS.push({ id: 's' + (seq++), grade: g, cls: c, name: name });
    view.grade = g; view.cls = c; $('#f-grade').value = g; $('#f-class').value = c;
    $('#a-name').value = ''; render();
    SSUI.toast(g + '학년 ' + c + '반 ' + name + ' 학생을 추가했어요');
  });

  /* 이 반 전체 삭제 */
  $('[data-clear-class]').addEventListener('click', function () {
    $('[data-clear-text]').textContent = view.grade + '학년 ' + view.cls + '반 학생 ' + $('[data-shown]').textContent + '이 모두 지워져요.';
    SSUI.openModal($('#clear-confirm'));
  });
  $('[data-clear-go]').addEventListener('click', function () {
    STUDENTS = STUDENTS.filter(function (s) { return !(s.grade === view.grade && s.cls === view.cls); });
    SSUI.closeModal($('#clear-confirm')); render(); SSUI.toast('이 반 학생을 모두 지웠어요');
  });

  /* 양식 내려받기 */
  var csv = '﻿학년,반,이름\n3,2,김민준\n3,2,이서연\n';
  $('[data-template="csv"]').href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  $('[data-template="xlsx"]').addEventListener('click', function (e) { e.preventDefault(); SSUI.toast('엑셀 양식은 개발 단계에서 연결해요'); });

  /* 일괄 등록: CSV 미리보기 → 요약·오류 → 등록 */
  $('#r-file').addEventListener('change', function (e) {
    var f = e.target.files[0], box = $('[data-bulk-result]'); pending = [];
    if (!f) { box.hidden = true; return; }
    if (!/\.csv$/i.test(f.name)) { box.hidden = true; SSUI.toast('시안에서는 CSV 파일만 미리 볼 수 있어요'); return; }
    var rd = new FileReader();
    rd.onload = function () {
      var lines = String(rd.result).replace(/^﻿/, '').split(/\r?\n/), errs = [];
      lines.forEach(function (line, i) {
        if (!line.trim() || (i === 0 && /학년/.test(line))) return;
        var p = line.split(',').map(function (x) { return x.trim(); });
        var g = parseInt(p[0], 10), c = parseInt(p[1], 10), n = p[2] || '';
        if (!(g >= 1 && g <= 6)) errs.push((i + 1) + '행: 학년을 알 수 없어요');
        else if (!(c >= 1 && c <= 30)) errs.push((i + 1) + '행: 반을 알 수 없어요');
        else if (!n) errs.push((i + 1) + '행: 이름이 비어 있어요');
        else pending.push({ grade: g, cls: c, name: n });
      });
      $('[data-bulk-summary]').textContent = '미리보기: ' + pending.length + '명을 읽었어요.';
      var ee = $('[data-bulk-errors]'); ee.hidden = !errs.length; ee.textContent = '오류 ' + errs.length + '건 · ' + errs.slice(0, 5).join(' / ') + (errs.length > 5 ? ' …' : '');
      $('[data-bulk-go]').textContent = pending.length + '명 등록'; $('[data-bulk-go]').disabled = !pending.length;
      box.hidden = false;
    };
    rd.readAsText(f, 'utf-8');
  });
  $('[data-bulk-go]').addEventListener('click', function () {
    if (STUDENTS.length + pending.length > MAX) { SSUI.toast('최대 1,000명을 넘어서 등록할 수 없어요'); return; }
    pending.forEach(function (p) { STUDENTS.push({ id: 's' + (seq++), grade: p.grade, cls: p.cls, name: uniqueName(p.grade, p.cls, p.name) }); });
    SSUI.toast(pending.length + '명을 등록했어요'); pending = [];
    $('[data-bulk-result]').hidden = true; $('#r-file').value = ''; render();
  });

  render();
})();
