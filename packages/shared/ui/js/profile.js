/* profile.js — 내 정보 화면 동작(시안 수준). 실제 서비스에서는 "개발 시" 자리에 서버 호출을 연결하세요. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  /* 화면 색상: 고르면 바로 적용. SSTheme.set 안에서 계정에 저장하는 요청을 연결하세요. */
  function sync() { $$('input[name="pal"]').forEach(function (r) { r.checked = r.value === SSTheme.get(); }); }
  $$('input[name="pal"]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      SSTheme.set(r.value);
      SSUI.toast('화면 색상을 바꿨어요');
    });
  });
  document.addEventListener('ss:palette', sync);
  sync();

  /* 홈 화면 앱 목록 방식: 고르면 바로 저장. SSTheme.setHome 안에서 계정에 저장하는 요청을 연결하세요. */
  var HOME_NAMES = { quick: '빠른 시작 + 순위 목록', tiles: '분류 탭 + 카드 격자', shelf: '분류별 선반', catalog: '분류 목록 + 앱 진열' };
  function syncHome() { $$('input[name="home"]').forEach(function (r) { r.checked = r.value === SSTheme.getHome(); }); }
  $$('input[name="home"]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      SSTheme.setHome(r.value);
      SSUI.toast('홈 앱 목록을 "' + HOME_NAMES[r.value] + '" 방식으로 바꿨어요');
    });
  });
  syncHome();

  /* 기본 정보 저장 */
  $('#basic-form').addEventListener('submit', function (e) {
    e.preventDefault();
    /* 개발 시: 표시 이름과 담임 학년·반을 서버에 저장하세요. */
    SSUI.toast('저장했어요');
  });

  /* 탈퇴: 확인 체크를 해야 버튼이 켜져요. */
  var ok = $('#leave-ok'), btn = $('#leave-btn');
  ok.addEventListener('change', function () {
    btn.disabled = !ok.checked;
    btn.classList.toggle('ss-btn--danger', ok.checked);
  });
  btn.addEventListener('click', function () {
    /* 개발 시: 여기서 탈퇴 요청을 보내세요. 되돌릴 수 없으니 한 번 더 확인하는 창을 두는 것을 권장해요. */
  });
})();
