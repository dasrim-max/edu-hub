/* landing.js — 첫 화면. 학생이 참여 코드 6글자를 넣으면 학생 입장 화면으로 보내요.
   개발 시: 서버에서 코드를 먼저 확인하고, 틀리면 아래 안내 문구를 보여 주세요. */
(function () {
  'use strict';
  var form = document.getElementById('join-form');
  var msg = form.querySelector('[data-ss-msg]');
  form.addEventListener('ss:code', function (e) {
    var code = e.detail.value;
    if (code.length !== 6) { msg.textContent = '참여 코드는 6글자예요. 다시 확인해 주세요.'; return; }
    location.href = 'student.html?code=' + encodeURIComponent(code);
  });
})();
