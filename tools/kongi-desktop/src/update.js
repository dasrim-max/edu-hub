/* ===== 자동 업데이트 화면 (Windows 프로그램 0.5.9, 수정 106) =====
   새 판이 나오면 콩이 말풍선: 바뀐 것 목록(0.6.2~) + [설치] [나중에] [자세히]. [설치] → 받는 중 % → 확인값이 맞으면 조용히 설치하고 다시 켬.
   수업모드가 켜져 있으면 말풍선을 미루고, 꺼지면 알린다. 설정 → ⚙️ 프로그램에 [새 판 확인]·알려 주기 켜고 끄기.
   받기·확인·설치는 프로그램 본체(main.js)가 한다. */
(() => {
  const K = window.kongi, A = window.kongiApp;
  if (!K || !A?.updateCheck) return;
  const { el, $ } = K;
  const classMode = () => document.documentElement.classList.contains("classmode");
  let pend = null, waitT = 0, installing = false;

  function offer(info) {
    if (!info || installing) return;
    pend = info;
    clearTimeout(waitT);
    if (classMode()) { waitT = setTimeout(() => offer(info), 60 * 1000); return; }   // 수업 중에는 미룸
    // 이번 판에서 바뀐 것을 말풍선에 먼저 보여 주고 설치(0.6.2~, 릴리즈의 KongiTodo-Changes.json)
    const ch = Array.isArray(info.changes) ? info.changes : [], SHOW = 5;
    const list = ch.length ? "\n\n이번에 바뀐 것\n" + ch.slice(0, SHOW).map((x) => "• " + x).join("\n") + (ch.length > SHOW ? `\n… 그 밖에 ${ch.length - SHOW}가지 [자세히]` : "") + "\n\n" : ". ";
    K.say(`새 콩이가 나왔어요 (${info.current} → ${info.version})${list}설치할까요? 할 일은 그대로예요.`, 0, null, [
      ["설치", () => install(info.version)],
      ["나중에", () => { A.updateLater(info.version); K.say("내일 다시 알려 드릴게요", 3000); }],
      [ch.length ? "자세히" : "바뀐 것", () => A.openExternal(info.notes)],
    ]);
    // 바뀐 것 목록은 줄이 넘어가도 글머리(•) 뒤에 맞춰 줄을 맞춘다(0.6.4)
    if (ch.length) {
      const ul = el("ul", "updlist");
      ch.slice(0, SHOW).forEach((x) => ul.append(el("li", null, x)));
      if (ch.length > SHOW) ul.append(el("li", "more", `그 밖에 ${ch.length - SHOW}가지 [자세히]`));
      $("#bText").replaceChildren(el("div", null, `새 콩이가 나왔어요 (${info.current} → ${info.version})`), el("div", "updh", "이번에 바뀐 것"), ul, el("div", null, "설치할까요? 할 일은 그대로예요."));
    }
    paintBox();
  }

  async function install(version) {
    if (installing) return;
    installing = true;
    K.say("새 콩이를 받는 중이에요…", 0, null, []);
    const r = await A.updateInstall(version).catch((e) => ({ error: e.message }));
    if (r?.ok) { K.say("다 받았어요. 설치하고 다시 켤게요 👋", 0, null, []); return; }
    installing = false;
    K.say(r?.error || "설치하지 못했어요", 0, null, [["다시 해 보기", () => install(version)], ["닫기", () => K.hush()]]);
  }
  A.onUpdateProgress((pct) => { if (installing && pct >= 0) $("#bText").textContent = `새 콩이를 받는 중이에요… ${pct}%`; });
  A.onUpdateAvailable(offer);
  A.onUpdated((v) => K.say(`콩이를 ${v} 로 바꿨어요 ✓`, 8000));

  /* ----- 설정 → ⚙️ 프로그램: 새 판 확인 ----- */
  const box = el("div", "updbox");
  const sw = el("label", "syswitch"), cb = el("input"); cb.type = "checkbox";
  sw.append(cb, el("span", null, " 새 판이 나오면 콩이가 알려 주기"));
  const chk = el("button", "btn g sm", "새 판 확인"); chk.type = "button";
  const msg = el("small", "hint");
  const row = el("div", "acts left"); row.append(chk);
  box.append(sw, row, msg);
  ($("#progBox .hint") || $("#progBox"))?.before(box);

  async function paintBox(text) {
    const i = await A.updateInfo().catch(() => null);
    if (i) cb.checked = !!i.auto;
    if (text != null) { msg.textContent = text; return; }
    if (pend) msg.textContent = `새 판(${pend.version})이 있어요.`;
    else if (i?.last) msg.textContent = `마지막 확인: ${new Date(i.last).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}`;
    else msg.textContent = "";
  }
  cb.onchange = () => { A.updateSetAuto(cb.checked); };
  chk.onclick = async () => {
    chk.disabled = true; msg.textContent = "확인하는 중…";
    const r = await A.updateCheck().catch((e) => ({ error: e.message }));
    chk.disabled = false;
    if (r?.error) return paintBox(r.error);
    if (r.newer) { pend = (await A.updatePending().catch(() => null)) || { version: r.latest, current: r.current, notes: r.notes }; paintBox(); offer(pend); return; }
    paintBox(`지금 최신이에요 (${r.current})`);
  };
  paintBox();
  A.updatePending().then((p) => { if (p) { pend = p; paintBox(); } }).catch(() => {});
})();
