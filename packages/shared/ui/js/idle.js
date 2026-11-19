/* idle.js — 자동 로그아웃 경고 (공통 팝업). 학생 화면과 모든 앱의 학생 화면에서 써요.
   20분 동안 조작이 없으면 1분 전에 경고 창을 띄우고, 시간이 다 되면 onLogout 을 불러요.
   팝업의 구성과 문구는 고정이고, 색·모서리·글꼴은 --pop-* 변수(앱 스타일)로 바뀌어요.

   SSIdle.start({ idleMs: 20*60*1000, warnMs: 60*1000, onLogout: function(){ ... } });
   SSIdle.stop();          // 결과만 보는 화면처럼 경고가 필요 없을 때
   SSIdle.showNow(30);     // (시안 확인용) 30초 남은 경고를 바로 띄우기                      */
(function () {
  'use strict';
  var opts, idleTimer, tick, left = 0, box = null, lastFocus = null;

  function build() {
    if (box) return box;
    box = document.createElement('div');
    box.className = 'ss-scrim ss-idle'; box.hidden = true;
    box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'ss-idle-title');
    box.innerHTML =
      '<div class="ss-modal">' +
        '<div class="ss-modal__head"><h2 id="ss-idle-title">곧 자동 로그아웃돼요</h2></div>' +
        '<div class="ss-modal__body">' +
          '<p class="ss-idle__count" aria-live="polite"><span data-left></span>초 뒤</p>' +
          '<p class="ss-idle__text">오래 사용하지 않았어요. 계속 쓰려면 아래 버튼을 눌러 주세요.</p>' +
        '</div>' +
        '<div class="ss-modal__foot"><button class="ss-btn" type="button" data-keep>계속 쓸래요</button></div>' +
      '</div>';
    document.body.appendChild(box);
    box.querySelector('[data-keep]').addEventListener('click', function () { hide(); arm(); });
    return box;
  }
  function paint() { build().querySelector('[data-left]').textContent = left; }
  function hide() {
    clearInterval(tick);
    if (box && !box.hidden) { box.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  }
  function warn(seconds) {
    build(); left = seconds; paint();
    lastFocus = document.activeElement; box.hidden = false; box.querySelector('[data-keep]').focus();
    clearInterval(tick);
    tick = setInterval(function () {
      left -= 1; paint();
      if (left <= 0) { hide(); stop(); if (opts && opts.onLogout) opts.onLogout(); }
    }, 1000);
  }
  function arm() {
    clearTimeout(idleTimer);
    if (!opts) return;
    idleTimer = setTimeout(function () { warn(Math.round(opts.warnMs / 1000)); }, Math.max(0, opts.idleMs - opts.warnMs));
  }
  function onActivity() { if (box && !box.hidden) return; arm(); }
  var EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel'];

  function start(o) {
    opts = { idleMs: 20 * 60 * 1000, warnMs: 60 * 1000, onLogout: null };
    for (var k in (o || {})) opts[k] = o[k];
    EVENTS.forEach(function (ev) { document.addEventListener(ev, onActivity, { passive: true }); });
    arm();
  }
  function stop() {
    clearTimeout(idleTimer); clearInterval(tick);
    EVENTS.forEach(function (ev) { document.removeEventListener(ev, onActivity); });
    opts = null;
  }

  window.SSIdle = { start: start, stop: stop, showNow: function (s) { warn(s || 60); } };
})();
