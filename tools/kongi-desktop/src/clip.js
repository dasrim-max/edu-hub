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
  // 쪽지 전체만 바로 넣기(0.6.7, 사용자: "일부 문구만 복사해도 할 일로 들어가 매번 지워야 함 → 전체 문구를 복사한 경우만")
  // 메신저는 전체 복사인지 일부 복사인지 알려 주지 않아서 글 모양으로 가린다: 두 줄 이상이거나 60글자 이상이면 쪽지 전체로 보고 바로 넣고,
  // 짧은 한 줄(이름·전화번호·한 구절 등)은 넣지 않고 잠깐 [할 일로 넣기] 알림만(누르지 않으면 그냥 사라짐)
  const SHORT_KEY = "kongi-clip-short";
  let allShort = false; try { allShort = localStorage.getItem(SHORT_KEY) === "1"; } catch {}
  const isWhole = (t) => String(t).split("\n").filter((x) => x.trim()).length >= 2 || String(t).trim().length >= 60;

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
    body.append(el("p", "hint", "고른 프로그램(메신저 등)에서 쪽지 전체를 복사하면(전체 복사·Ctrl+A → Ctrl+C) 콩이가 바로 할 일로 넣어요. 다른 프로그램에서 복사한 글은 보지 않아요."));
    if (!info.can) { body.append(el("small", "hint", "Windows 에서만 쓸 수 있어요.")); return; }
    const sw = el("label", "syswitch"), cb = el("input"); cb.type = "checkbox"; cb.checked = !!info.on; cb.disabled = !info.apps.length;
    sw.append(cb, el("span", null, " 고른 프로그램에서 복사하면 바로 넣기"));
    cb.onchange = async () => { info = { ...info, ...(await A.clipSetOn(cb.checked)) }; msg = ""; paint(); };
    body.append(sw);
    const sw2 = el("label", "syswitch"), cb2 = el("input"); cb2.type = "checkbox"; cb2.checked = allShort; cb2.disabled = !info.apps.length;
    sw2.append(cb2, el("span", null, " 짧은 한 줄을 복사해도 바로 넣기"));
    cb2.onchange = () => { allShort = cb2.checked; try { localStorage.setItem(SHORT_KEY, allShort ? "1" : "0"); } catch {} msg = ""; paint(); };
    body.append(sw2, el("small", "hint", allShort ? "복사한 글은 모두 할 일로 넣어요." : "쪽지 전체(두 줄 이상이거나 긴 글)를 복사했을 때만 바로 넣어요. 짧은 한 줄만 복사하면 넣지 않고 위에 [할 일로 넣기] 알림만 잠깐 떠요."));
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
    if (allShort || isWhole(d.text)) { K.quickPut?.(d.text); return; }
    const one = d.text.replace(/\s+/g, " ").trim();
    K.toast?.("📋 " + (one.length > 18 ? one.slice(0, 18) + "…" : one), [["할 일로 넣기", () => K.quickPut?.(d.text)]], null, 4000);
  });
  async function refresh() { info = { ...info, ...(await A.clipInfo().catch(() => ({}))) }; paint(); }
  refresh();
})();
