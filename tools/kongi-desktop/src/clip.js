/* ===== 📋 복사해서 바로 넣기 (Windows 프로그램 0.6.2) =====
   선생님이 고른 프로그램(메신저 등)에서 글을 복사(Ctrl+C·전체 복사)하면, 콩이에 붙여 넣은 것처럼 바로 할 일로 넣는다(되돌리기·고치기 알림).
   프로그램 고르기: [＋ 프로그램 고르기] → 1분 안에 그 프로그램에서 아무 글이나 복사 → 그 프로그램이 목록에 들어감.
   누가 복사했는지 알아보기·클립보드 읽기는 프로그램 본체(main.js)가, 고른 프로그램에서 복사한 글만 화면으로 보낸다.
   수업모드에서는 받지 않는다(교실 화면에 콩이 창이 뜨지 않게). 글은 이 PC 콩이에만(붙여 넣기와 같음). */
(() => {
  const K = window.kongi, A = window.kongiApp;
  if (!K || !A?.clipInfo) return;
  const { el, $ } = K;
  const classMode = () => document.documentElement.classList.contains("classmode");
  let info = { on: false, apps: [], max: 5, can: true, picking: false }, picking = false, msg = "";

  const sec = el("section"); sec.id = "clipBox"; sec.dataset.acc = "📋"; sec.dataset.accT = "복사해서 바로 넣기";
  const body = el("div", "clbody"); sec.append(body);
  const anchor = document.getElementById("progBox");
  if (anchor) anchor.before(sec); else $('[data-view="set"]')?.append(sec);
  const sum = () => (info.on && info.apps.length ? info.apps.map((a) => a.label || a.exe).join(", ") : "꺼짐");
  K.accAdd?.(sec, sum);
  const btn = (t, cls = "btn sm") => { const b = el("button", cls, t); b.type = "button"; return b; };

  function paint() {
    const accs = sec.querySelector(".accs"); if (accs) accs.textContent = sum();
    body.replaceChildren();
    body.append(el("p", "hint", "고른 프로그램(메신저 등)에서 쪽지를 복사하면(Ctrl+C·전체 복사) 콩이가 바로 할 일로 넣어요. 다른 프로그램에서 복사한 글은 보지 않아요."));
    if (!info.can) { body.append(el("small", "hint", "Windows 에서만 쓸 수 있어요.")); return; }
    const sw = el("label", "syswitch"), cb = el("input"); cb.type = "checkbox"; cb.checked = !!info.on; cb.disabled = !info.apps.length;
    sw.append(cb, el("span", null, " 고른 프로그램에서 복사하면 바로 넣기"));
    cb.onchange = async () => { info = { ...info, ...(await A.clipSetOn(cb.checked)) }; msg = ""; paint(); };
    body.append(sw);
    const list = el("div", "clapps");
    if (!info.apps.length) list.append(el("small", "hint", "아직 고른 프로그램이 없어요."));
    for (const a of info.apps) {
      const chip = el("span", "clchip"); chip.append(el("span", null, a.label || a.exe));
      const x = btn("×", "clx"); x.title = "빼기"; x.setAttribute("aria-label", (a.label || a.exe) + " 빼기");
      x.onclick = async () => { info = { ...info, ...(await A.clipRemove(a.exe)) }; msg = `${a.label || a.exe} 을(를) 뺐어요`; paint(); };
      chip.append(x); list.append(chip);
    }
    body.append(list);
    const row = el("div", "acts left");
    if (picking) {
      const stop = btn("고르기 그만", "btn g sm"); stop.onclick = () => { picking = false; A.clipPick(false); msg = ""; paint(); };
      row.append(stop);
      body.append(el("p", "clpick", "이제 넣을 프로그램(메신저 등)에서 아무 글이나 복사(Ctrl+C)해 주세요. 1분 안에 복사하면 그 프로그램을 골라요."));
    } else if (info.apps.length < info.max) {
      const add = btn("＋ 프로그램 고르기"); add.onclick = async () => { picking = true; msg = ""; paint(); await A.clipPick(true); };
      row.append(add);
    }
    body.append(row);
    if (msg) body.append(el("p", "symsg", msg));
    body.append(el("small", "hint", "수업모드 중에는 받지 않아요. 넣은 뒤 알림에서 [되돌리기]·[고치기]를 할 수 있어요. 복사한 글은 이 PC 콩이에만 남아요."));
  }

  A.onClipPicked((d) => {
    picking = false;
    if (d?.error) msg = d.error; else { msg = `✓ ${d.label || d.exe} 을(를) 골랐어요. 이제 거기서 복사하면 콩이가 받아요.`; K.toast?.(msg); }
    refresh();
  });
  A.onClip((d) => {
    if (!d?.text || !info.on || classMode()) return;
    K.quickPut?.(d.text);
  });
  async function refresh() { info = { ...info, ...(await A.clipInfo().catch(() => ({}))) }; paint(); }
  refresh();
})();
