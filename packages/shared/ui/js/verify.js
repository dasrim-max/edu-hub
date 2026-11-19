/* verify.js — 교사 인증 (시안 수준). "개발 시" 자리에 서버 요청을 연결하세요.
   메일 형식 확인 → 인증코드 보내기 → 6자리 코드 확인. 시안에서는 123456 이 맞는 코드예요. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var status = $('[data-status]'), stepMail = $('#step-mail'), stepCode = $('#step-code');
  var mailInput = $('#v-mail'), sendBtn = $('[data-send]'), stepLabel = $('[data-step-label]');
  var tries = 3, locked = false;

  /* 허용 메일: @goedu.kr, @korea.kr, @○○.go.kr */
  function allowed(mail) { return /^[^\s@]+@(goedu\.kr|korea\.kr|[a-z0-9-]+\.go\.kr)$/i.test(mail.trim()); }

  function show(kind, text) {
    status.className = 'ss-alert' + (kind ? ' ss-alert--' + kind : '');
    status.textContent = text; status.hidden = !text;
  }
  function toStep(n) {
    stepMail.hidden = n !== 1; stepCode.hidden = n !== 2;
    stepLabel.textContent = '교사 인증 ' + n + ' / 2';
    if (n === 2) { $('[data-mail]').textContent = mailInput.value.trim() || 'name@goedu.kr'; SSUI.resetCode(stepCode); }
  }

  function send() {
    var mail = mailInput.value.trim();
    if (!allowed(mail)) {
      show('error', '이 메일은 쓸 수 없어요. 학교·공무원 메일(@goedu.kr, @korea.kr 등)을 입력해 주세요.');
      mailInput.focus(); return;
    }
    sendBtn.disabled = true; sendBtn.textContent = '보내는 중…'; show('', '');
    /* 개발 시: 여기서 인증코드 메일 보내기 요청 */
    setTimeout(function () {
      sendBtn.disabled = false; sendBtn.textContent = '인증코드 보내기';
      tries = 3; locked = false;
      show('ok', '인증 코드를 보냈어요. 메일함을 확인해 주세요.');
      toStep(2);
    }, 900);
  }
  stepMail.addEventListener('submit', function (e) { e.preventDefault(); send(); });

  stepCode.addEventListener('ss:code', function (e) {
    var code = e.detail.value;
    if (locked) { show('error', '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.'); return; }
    if (code.length !== 6) { show('error', '6자리 코드를 모두 입력해 주세요.'); return; }
    /* 개발 시: 여기서 서버에 코드를 보내 확인 */
    if (code === '123456') {
      show('ok', '인증이 끝났어요. 이제 모든 앱을 쓸 수 있어요.');
      setTimeout(function () { location.href = 'home.html'; }, 900);
      return;
    }
    tries -= 1;
    if (tries <= 0) { locked = true; show('error', '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.'); }
    else show('error', '코드가 맞지 않아요. 다시 확인해 주세요. (남은 기회 ' + tries + '번)');
    SSUI.resetCode(stepCode);
  });
  $('[data-resend]').addEventListener('click', function () { toStep(1); send(); });
  $('[data-change-mail]').addEventListener('click', function () { show('', ''); toStep(1); mailInput.focus(); });

  /* 시안 확인용: 상태 문구 바로 보기 (배포 전에 지우기) */
  document.querySelectorAll('[data-demo-state]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-demo-state');
      if (k === 'sending') { toStep(1); sendBtn.disabled = true; sendBtn.textContent = '보내는 중…'; show('', ''); }
      else { sendBtn.disabled = false; sendBtn.textContent = '인증코드 보내기'; }
      if (k === 'sent') { toStep(2); show('ok', '인증 코드를 보냈어요. 메일함을 확인해 주세요.'); }
      if (k === 'wrong') { toStep(2); show('error', '코드가 맞지 않아요. 다시 확인해 주세요. (남은 기회 2번)'); }
      if (k === 'locked') { toStep(2); show('error', '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.'); }
      if (k === 'domain') { toStep(1); mailInput.value = 'teacher@gmail.com'; show('error', '이 메일은 쓸 수 없어요. 학교·공무원 메일(@goedu.kr, @korea.kr 등)을 입력해 주세요.'); }
    });
  });
})();
