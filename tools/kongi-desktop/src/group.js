// 👥 그룹 (Windows 프로그램 0.6.0, 2026-12-15) — 교사끼리 학년·업무 일정 함께 보기
// 규칙: docs/콩이-동기화-서버.md 11장(서버 kongi-sync 의 group_*), 지시서 tools/kongi/작업지시서-그룹-동기화.md
// 화면(시안 C, 선생님 결정 2026-12-15):
//  - 그룹 일정은 내 할 일과 섞지 않는다. 저장도 따로(이 PC: localStorage "kongi-group-items"), 개인 동기화에도 안 올림
//  - [전체] 탭 맨 아래에 보라색 그룹 블록: "처음 화면에 보이기"를 켠 그룹만, 남은 그룹 일정이 있을 때만
//  - [개인]·[학교]·[학급] 탭에는 안 나옴. [👥 그룹] 탭: 그룹 칩으로 고르기 + [⚙ 그룹] 관리(만들기·들어가기·구성원·코드·나가기)
//  - 만든 사람·관리자만 일정 넣기·고치기·지우기. 구성원은 보기 + "내가 끝냄"(나만 보임) + [내 할 일로 복사]
// 잠그기: 그룹 코드 → 찾기 값(서버로) + 그룹 열쇠(이 PC 에만). 코드는 Windows 보호 저장(main 의 sync:groups)
// 내 다른 PC: 개인 동기화에 gk_<그룹 id>(코드·이름)와 gd_<그룹 id 앞 8글자>_<일정 id>(내가 끝냄)를 내 열쇠로 잠가 싣는다
(() => {
  const K = window.kongi, A = window.kongiApp, S = window.kongiSync;
  if (!K || !A?.syncGroups || !S) return;
  const { el } = K;
  const SITE = "https://ssamhub.com";
  const kc = () => { if (!window.kcrypto) throw new Error("잠그기 기능을 불러오지 못했어요"); return window.kcrypto; };
  const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v && typeof v === "object" ? v : d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  /* ----- 상태 ----- */
  let G = {};                                   // gid → { code, name, show, myName, role, open, members }
  const keys = {};                              // gid → 그룹 열쇠(43글자)
  let I = lsGet("kongi-group-items", {});      // gid → { id → { p: 평문, e: 고친 시각 } }
  let OUT = lsGet("kongi-group-out", {});      // gid → { id → { p | null, e } } 올릴 차례(만든 사람·관리자)
  let CUR = lsGet("kongi-group-cur", {});      // gid → 받기 커서
  let D = lsGet("kongi-group-done", {});       // gd_… → 내가 끝낸 시각
  let seen = lsGet("kongi-group-seen", {});    // gid → 한 번이라도 받았는지(처음 받을 때는 "새 일정" 말풍선 없음)
  let mode = false, sub = "list", pick = localStorage.getItem("kongi-group-pick") || "";
  let form = null, opened = new Set(), doneOpen = false, made = "", msg = "", busyUi = false, members = null;
  const saveLocal = () => { lsSet("kongi-group-items", I); lsSet("kongi-group-out", OUT); lsSet("kongi-group-cur", CUR); lsSet("kongi-group-done", D); lsSet("kongi-group-seen", seen); };
  const saveG = () => A.syncSetGroups(Object.fromEntries(Object.entries(G).map(([gid, g]) => [gid, { code: g.code, name: g.name, show: g.show !== false, myName: g.myName || "" }]))).catch(() => {});
  const canEdit = (gid) => ["owner", "admin"].includes(G[gid]?.role);
  const ROLE = { owner: "만든 사람", admin: "관리자", member: "구성원" };
  const gdId = (gid, id) => `gd_${gid.slice(0, 8)}_${id}`;
  const okGd = (gid, id) => gdId(gid, id).length <= 64;
  const isDone = (gid, id) => !!D[gdId(gid, id)];
  const list = (gid) => Object.entries(I[gid] || {}).map(([id, x]) => ({ id, ...x.p }));
  const byDue = (a, b) => ((a.due || "9999") + (a.time || "99")).localeCompare((b.due || "9999") + (b.time || "99"));
  const openOf = (gid) => list(gid).filter((t) => !isDone(gid, t.id)).sort(byDue);
  const order = () => Object.keys(G).sort((a, b) => String(G[a].name).localeCompare(String(G[b].name), "ko"));
  const myName = () => localStorage.getItem("kongi-group-myname") || "";
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  async function setKey(gid) { if (!keys[gid] && G[gid]?.code) keys[gid] = (await kc().groupFromCode(G[gid].code)).key; return keys[gid]; }
  function err(e) { const x = new Error(e?.message || "잠시 문제가 생겼어요"); x.code = e?.code || ""; x.status = e?.status || 0; return x; }

  /* ----- 그룹을 이 PC 에서 내리기(나감·내보내짐·지워짐) ----- */
  function gone(gid, text) {
    const g = G[gid]; if (!g) return;
    for (const id of Object.keys(I[gid] || {})) { const d = gdId(gid, id); if (D[d]) { delete D[d]; if (okGd(gid, id)) S.put(d, null); } }
    delete G[gid]; delete keys[gid]; delete I[gid]; delete OUT[gid]; delete CUR[gid]; delete seen[gid];
    if (S.hasKey) S.put("gk_" + gid, null);
    if (pick === gid) pick = "";
    saveLocal(); saveG(); K.render();
    if (text) K.say(text, 8000, null, false);
  }

  /* ----- 주고받기(개인 동기화와 같은 cycle 안에서, sync.js 가 부름) ----- */
  async function pushGroup(gid) {
    const q = OUT[gid]; if (!q || !Object.keys(q).length) return;
    if (!canEdit(gid)) { delete OUT[gid]; saveLocal(); return; }
    const { seal, aadGroupItem } = kc(), key = await setKey(gid);
    const items = [];
    for (const [id, x] of Object.entries(q)) items.push(x.p === null ? { id, deleted: true, edited_at: x.e } : { id, cipher: await seal(key, x.p, aadGroupItem(gid, id)), edited_at: x.e });
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200);
      let r;
      try { r = await S.call({ action: "group_push", group_id: gid, items: chunk }); }
      catch (e) {
        if (e.code === "group_read_only") { delete OUT[gid]; saveLocal(); K.toast("이 그룹은 보기만 할 수 있어요"); return; }
        if (e.code === "not_member") return gone(gid, `「${G[gid].name}」 그룹에서 나왔어요`);
        if (e.code === "too_many_items") { delete OUT[gid]; saveLocal(); K.toast("그룹 일정이 너무 많아요(2000개). 지난 일정을 지워 주세요"); return; }
        throw e;
      }
      for (const x of chunk) delete q[x.id];
      if ((r.stale || []).length) CUR[gid] = "";   // 다른 사람이 더 나중에 고침 → 처음부터 다시 받아 맞춤
      saveLocal();
    }
  }
  async function pullGroup(gid) {
    const { open, aadGroupItem } = kc(), key = await setKey(gid);
    const box = (I[gid] ||= {}), fresh = [];
    let after = "", cursor = "";
    for (let i = 0; i < 20; i++) {
      let r;
      try { r = await S.call({ action: "group_pull", group_id: gid, ...(after ? { after } : CUR[gid] ? { since: CUR[gid] } : {}) }); }
      catch (e) { if (e.code === "not_member") return gone(gid, `「${G[gid].name}」 그룹에서 나왔어요`); throw e; }
      for (const it of r.items || []) {
        if (OUT[gid]?.[it.id]) continue;   // 아직 못 올린 내 고침이 먼저
        const ex = box[it.id];
        if (ex && ex.e >= it.edited_at && CUR[gid]) continue;
        if (it.deleted) {
          if (ex) { delete box[it.id]; const d = gdId(gid, it.id); if (D[d]) { delete D[d]; if (okGd(gid, it.id)) S.put(d, null); } }
          continue;
        }
        let p; try { p = await open(key, it.cipher, aadGroupItem(gid, it.id)); } catch { continue; }
        if (!p || typeof p !== "object" || !p.title) continue;
        if (!ex && seen[gid]) fresh.push(p);
        box[it.id] = { p: clean(p), e: it.edited_at };
      }
      if (r.cursor) cursor = r.cursor;
      if (r.more && r.cursor) { after = r.cursor; continue; }
      break;
    }
    if (cursor) CUR[gid] = cursor;
    seen[gid] = 1;
    saveLocal();
    if (fresh.length) {
      const g = G[gid];
      K.say(fresh.length === 1 ? `👥 ${g.name}에 새 일정: ${fresh[0].title}${fresh[0].due ? " · " + K.fmtDue(fresh[0]) : ""}` : `👥 ${g.name}에 새 일정 ${fresh.length}개가 왔어요`, 8000, null, false);
    }
  }
  // 그룹 평문 칸(docs 6번 할 일 칸에서 collect 빼고 by 더함)
  const FIELDS = ["title", "due", "time", "place", "pri", "note", "memo", "links", "created", "by"];
  function clean(p) {
    const o = {};
    for (const k of FIELDS) if (p[k] !== undefined && p[k] !== null && p[k] !== "") o[k] = p[k];
    o.title = String(o.title || "").slice(0, 300);
    if (o.due && !/^\d{4}-\d{2}-\d{2}$/.test(o.due)) delete o.due;
    if (o.time && !/^\d{2}:\d{2}$/.test(o.time)) delete o.time;
    if (o.links && !Array.isArray(o.links)) delete o.links;
    return o;
  }
  let listAt = 0;
  async function cycleGroups(force) {
    if (!S.linked) return;
    const { open, aadGroupName, aadGroupMember } = kc();
    if (force || Date.now() - listAt > 50000 || Object.values(G).some((g) => !g.role)) {
      const r = await S.call({ action: "group_list" });
      listAt = Date.now();
      const byId = new Map((r.groups || []).map((g) => [g.group_id, g]));
      for (const gid of Object.keys(G)) {
        const g = byId.get(gid);
        if (!g) { gone(gid, `「${G[gid].name}」 그룹에서 나왔어요`); continue; }
        Object.assign(G[gid], { role: g.role, open: g.open !== false, members: g.members || 0 });
        const key = await setKey(gid);
        try { const nm = await open(key, g.name_cipher, aadGroupName(gid)); if (nm && nm !== G[gid].name) { G[gid].name = String(nm).slice(0, 40); saveG(); } } catch {}
        try { if (g.my_name_cipher) { const mn = await open(key, g.my_name_cipher, aadGroupMember(gid)); if (mn) G[gid].myName = String(mn); } } catch {}
      }
    }
    for (const gid of Object.keys(G)) {
      if (S.hasKey && !S.has("gk_" + gid)) S.put("gk_" + gid, { group: true, code: G[gid].code, name: G[gid].name });
      await pushGroup(gid);
      if (G[gid]) await pullGroup(gid);
    }
    K.render();
  }
  S.ext.onCycle = () => cycleGroups(false).catch(() => {});
  S.ext.onLine = async (id, p) => {
    if (id.startsWith("gd_")) { if (p?.gdone) D[id] = p.at || Date.now(); else delete D[id]; saveLocal(); K.render(); return; }
    const gid = id.slice(3);
    if (!p || !p.group || G[gid]) return;   // 지움 표시는 group_list 로 확인(나간 것이면 다음 cycle 에서 내려감)
    if (!kc().normalizeRecoveryCode(p.code)) return;
    G[gid] = { code: p.code, name: String(p.name || "그룹").slice(0, 40), show: true, myName: "" };
    saveG(); listAt = 0;
  };
  S.ext.onCleared = () => {
    for (const gid of Object.keys(G)) S.put("gk_" + gid, { group: true, code: G[gid].code, name: G[gid].name });
    for (const [d, at] of Object.entries(D)) S.put(d, { gdone: true, at });
  };

  /* ----- 고치기(만든 사람·관리자) ----- */
  function putItem(gid, id, p) {
    const box = (I[gid] ||= {}), e = Math.max(Date.now(), (box[id]?.e || 0) + 1);
    if (p === null) delete box[id]; else box[id] = { p: clean(p), e };
    ((OUT[gid] ||= {})[id] = { p: p === null ? null : clean(p), e });
    saveLocal(); K.render(); S.now();
  }
  function toggleDone(gid, id) {
    const d = gdId(gid, id);
    if (D[d]) { delete D[d]; if (okGd(gid, id)) S.put(d, null); }
    else { D[d] = Date.now(); if (okGd(gid, id)) S.put(d, { gdone: true, at: D[d] }); }
    saveLocal(); K.render();
  }
  function copyMine(gid, t) {
    K.add({ title: t.title, due: t.due || null, time: (t.due && t.time) || null, place: t.place || null, note: [t.note, t.memo].filter(Boolean).join("\n") || null, links: t.links || null, pri: t.pri || null, cat: "school", from: `👥 ${G[gid]?.name || "그룹"}` });
    K.toast("내 할 일로 복사했어요 · 이제 내 것이라 그룹이 바뀌어도 그대로예요");
  }

  /* ----- 줄 하나(그룹 블록·그룹 탭 같이 씀) ----- */
  function row(gid, t, withTag) {
    const done = isDone(gid, t.id), key = gid + "|" + t.id, isOpen = opened.has(key);
    const li = el("li", "it grow" + (done ? " done" : "") + (isOpen ? " open" : ""));
    const ck = el("button", "ck"); ck.type = "button"; ck.setAttribute("aria-label", done ? "다시 할 일로(나만)" : "내가 끝냄(나만 보여요)");
    ck.onclick = () => toggleDone(gid, t.id);
    const tx = el("span", "tx");
    if (withTag) tx.append(el("span", "gtag", G[gid].name));
    if (t.pri && !done) tx.append(el("span", "pri p" + t.pri, t.pri === 2 ? "‼️" : "❗"));
    tx.append(t.title);
    const sub = [t.place, t.by].filter(Boolean).join(" · ");
    const dd = el("span", "dd " + K.pillTone({ ...t, done }), K.pillText({ ...t, done }));
    const toggle = () => { if (opened.has(key)) opened.delete(key); else opened.add(key); K.render(); };
    tx.onclick = toggle; dd.onclick = toggle; tx.setAttribute("role", "button"); tx.tabIndex = 0; tx.setAttribute("aria-expanded", String(isOpen));
    tx.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
    li.append(ck, tx, dd);
    if (sub && !isOpen) li.append(el("small", "gsub", sub));
    if (isOpen) {
      const det = el("div", "gdet");
      det.append(el("p", "drow", "🗓 " + K.fmtDue(t)));
      if (t.place) det.append(el("p", "drow", "📍 " + t.place));
      if (t.by) det.append(el("p", "drow", "✍ 넣은 사람: " + t.by));
      for (const s of [t.note, t.memo]) if (s) det.append(el("p", "dnote", s));
      for (const k of (t.links || []).filter((k) => /^https?:\/\//i.test(k?.url))) { const a = el("button", "btn g sm", "🔗 " + (k.label || k.url).slice(0, 40)); a.type = "button"; a.onclick = () => A.openExternal(k.url); det.append(a); }
      const acts = el("div", "syrow gacts");
      const dn = btn(done ? "다시 할 일로" : "✓ 내가 끝냄", done ? "btn g sm" : "btn sm"); dn.onclick = () => toggleDone(gid, t.id);
      const cp = btn("내 할 일로 복사", "btn g sm"); cp.onclick = () => copyMine(gid, t);
      acts.append(dn, cp);
      if (canEdit(gid)) {
        const fx = btn("고치기", "btn g sm"); fx.onclick = () => { mode = true; pick = gid; sub = "list"; resetKeep(); form = { gid, id: t.id, ...t }; K.render(); };
        const x = btn("지우기", "btn g sm delb");
        x.onclick = () => { const keep = I[gid]?.[t.id]?.p; putItem(gid, t.id, null); K.toast("그룹 일정을 지웠어요 · 모두에게서 사라져요", "되돌리기", () => keep && putItem(gid, t.id, keep)); };
        acts.append(fx, x);
      } else det.append(el("small", "hint", "내용은 만든 사람·관리자만 고칠 수 있어요 🔒"));
      det.append(acts);
      li.append(det);
    }
    return li;
  }
  const btn = (t, cls = "btn sm") => { const b = el("button", cls, t); b.type = "button"; return b; };
  // 그룹은 쌤허브(ssamhub.com)에 가입·교사 인증한 선생님끼리만(수정 113): 안내에 쌤허브 열기 단추
  const hubNote = (text) => {
    const w = el("div", "ghub"), go = btn("🌐 쌤허브 열기 (ssamhub.com)", "btn g sm");
    go.onclick = () => A.openExternal(SITE);
    w.append(el("small", "hint", text || "그룹은 쌤허브(ssamhub.com)에 가입하고 교사 인증한 선생님끼리만 쓸 수 있어요. 함께 쓸 선생님도 쌤허브에 가입한 뒤, 콩이를 쌤허브에 연결해야 들어올 수 있어요."), go);
    return w;
  };
  // 목록은 동기화 때마다 다시 그려진다 → 적던 글·글자 칸 위치를 기억했다가 되살림
  let keep = {}, keepFocus = "";
  function kp(i, k, def) {
    i.value = k in keep ? keep[k] : def || "";
    i.addEventListener("input", () => { keep[k] = i.value; });
    i.addEventListener("focus", () => { keepFocus = k; });
    if (keepFocus === k) setTimeout(() => { if (i.isConnected) { i.focus(); try { const n = i.value.length; i.setSelectionRange?.(n, n); } catch {} } }, 0);
    return i;
  }
  const resetKeep = () => { keep = {}; keepFocus = ""; };

  /* ----- [전체] 맨 아래 그룹 블록(시안 C) ----- */
  K.hooks.listEnd = (ul) => {
    if (mode || K.listFilter) return;
    for (const gid of order()) {
      const g = G[gid]; if (g.show === false) continue;
      const items = openOf(gid); if (!items.length) continue;
      const box = el("li", "gblock"), head = el("div", "gbh");
      head.append(el("span", "gbn1", "👥 " + g.name), el("span", "gbn", String(items.length)));
      const go = el("button", "gbgo", "그룹 탭에서 보기 ›"); go.type = "button";
      go.onclick = () => { mode = true; pick = gid; sub = "list"; K.render(); };
      head.append(go);
      const inner = el("ul", "gbl");
      items.slice(0, 5).forEach((t) => inner.append(row(gid, t, false)));
      if (items.length > 5) { const more = el("li", "moreli"), b = btn(`나머지 ${items.length - 5}개는 그룹 탭에서`, ""); b.onclick = go.onclick; more.append(b); inner.append(more); }
      box.append(head, inner); ul.append(box);
    }
  };

  /* ----- [👥 그룹] 탭 ----- */
  const cats = document.querySelector(".cats");
  const tab = btn("👥 그룹", "gtab"); tab.dataset.g = "1";
  if (cats) cats.append(tab);
  tab.onclick = () => { mode = true; sub = "list"; form = null; msg = ""; resetKeep(); K.render(); if (S.linked) cycleGroups(true).catch(() => {}); };
  document.addEventListener("click", (e) => { if (mode && e.target.closest?.(".cats button:not(.gtab), .tile")) { mode = false; form = null; } }, true);

  K.hooks.listView = (ul) => {
    document.documentElement.classList.toggle("kgmode", mode);   // 그룹 탭에서는 내 할 일 개수 칸(오늘·곧·미정·지난 일정)을 숨김
    if (!mode) return false;
    document.querySelectorAll(".cats button").forEach((b) => { const on = b === tab; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    document.querySelectorAll(".tile").forEach((b) => b.classList.remove("on"));
    ul.append(...paintTab());
    return true;
  };
  // 달력 보기(2026-12-17): [전체]에서는 처음 화면에 보이기를 켠 그룹, [👥 그룹] 탭에서는 모든 그룹의 남은 일정만(보라색)
  K.hooks.calItems = () => {
    document.documentElement.classList.toggle("kgmode", mode);
    if (mode) document.querySelectorAll(".cats button").forEach((b) => { const on = b === tab; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    const items = [];
    for (const gid of order()) {
      if (!mode && G[gid].show === false) continue;
      for (const t of openOf(gid)) if (t.due) items.push({ key: gid + "|" + t.id, d: t.due, time: t.time || "", label: t.title, pri: t.pri || 0, done: () => toggleDone(gid, t.id), row: (open) => { const k = gid + "|" + t.id, had = opened.has(k); if (open) opened.add(k); const li = row(gid, t, true); if (open && !had) opened.delete(k); return li; } });
    }
    return { only: mode, items };
  };
  const LI = (cls, ...xs) => { const li = el("li", cls); li.append(...xs); return li; };

  function paintTab() {
    if (!S.linked) {
      const go = btn("📱 폰 · 동기화 열기"); go.onclick = () => { K.accOpen?.("syncBox"); K.view("set"); };
      const e = el("li", "empty"); e.append(el("b", null, "그룹은 쌤허브에 가입한 선생님만 쓸 수 있어요"), el("span", null, "1) 쌤허브(ssamhub.com)에 가입하고 교사 인증 → 2) 설정 → 📱 폰 · 동기화에서 [쌤허브 연결]. 그러면 학년·부서 선생님과 일정을 함께 봐요."), go, hubNote("아직 가입하지 않았다면 쌤허브에서 카카오로 가입할 수 있어요."));
      return [e];
    }
    if (sub === "create") return paintCreate();
    if (sub === "join") return paintJoin();
    if (sub === "made") return paintCode(made, true);
    if (sub === "code") return paintCode(made, false);
    if (sub === "members") return paintMembers();
    const out = [];
    const ids = order();
    if (pick && !G[pick]) pick = "";
    if (!pick && ids.length) pick = ids[0];
    try { localStorage.setItem("kongi-group-pick", pick); } catch {}
    const chips = el("div", "gchips");
    for (const gid of ids) {
      const c = btn(`${G[gid].name} ${openOf(gid).length}`, "gchip" + (sub === "list" && gid === pick ? " on" : "")); c.setAttribute("aria-pressed", String(sub === "list" && gid === pick));
      c.onclick = () => { pick = gid; sub = "list"; form = null; K.render(); };
      chips.append(c);
    }
    const mg = btn("⚙ 그룹", "gchip set" + (sub === "manage" ? " on" : "")); mg.onclick = () => { sub = sub === "manage" ? "list" : "manage"; form = null; msg = ""; K.render(); };
    chips.append(mg);
    out.push(LI("gli", chips));
    if (msg) out.push(LI("gli", el("p", "symsg", msg)));
    if (sub === "manage" || !ids.length) return out.concat(paintManage(!ids.length));
    const g = G[pick];
    const hd = el("div", "ghd");
    hd.append(el("span", null, `${g.name} · 구성원 ${g.members || "?"}명 · ${canEdit(pick) ? (g.role === "owner" ? "내가 만든 그룹" : "관리자") : "보기만"}`));
    if (canEdit(pick) && !form) { const add = btn("＋ 일정", "btn sm"); add.onclick = () => { resetKeep(); form = { gid: pick }; K.render(); }; hd.append(add); }
    out.push(LI("gli", hd));
    if (form && form.gid === pick) out.push(LI("gli", paintForm()));
    const all = list(pick), open = all.filter((t) => !isDone(pick, t.id)).sort(byDue), done = all.filter((t) => isDone(pick, t.id)).sort(byDue);
    open.forEach((t) => out.push(row(pick, t, false)));
    if (!open.length) { const e = el("li", "empty"); e.append(el("b", null, all.length ? "남은 그룹 일정이 없어요" : "아직 그룹 일정이 없어요"), el("span", null, canEdit(pick) ? "[＋ 일정]으로 넣으면 구성원 모두에게 보여요." : "만든 사람·관리자가 일정을 넣으면 여기에 보여요.")); out.push(e); }
    if (done.length) {
      const gh = el("li", "gh donegh"); gh.append(el("span", null, "내가 끝낸 것 "), el("span", "n", String(done.length)));
      const tg = el("button", "allbtn", doneOpen ? "접기" : "보기"); tg.onclick = () => { doneOpen = !doneOpen; K.render(); }; gh.append(tg); out.push(gh);
      if (doneOpen) done.forEach((t) => out.push(row(pick, t, false)));
    }
    out.push(LI("gli", el("small", "hint", "동그라미 = 내가 끝냄(나만 보여요). 그룹 일정은 내 할 일과 따로 저장돼요.")));
    return out;
  }

  // 일정 넣기·고치기: 한 줄(할 일, 날짜, 장소)을 적으면 날짜·시각·장소 칸을 채움
  function paintForm() {
    const f = form, box = el("div", "gform");
    const ti = el("input"); ti.type = "text"; ti.maxLength = 300; ti.placeholder = "할 일, 날짜, 장소 · 예: 학년 협의회, 내일 3시, 6-1 교실"; ti.setAttribute("aria-label", "그룹 일정"); kp(ti, "f.t", f.title);
    const dt = el("input"); dt.type = "date"; dt.setAttribute("aria-label", "날짜"); kp(dt, "f.d", f.due);
    const tm = el("input"); tm.type = "time"; tm.setAttribute("aria-label", "시각"); kp(tm, "f.h", f.time);
    const pl = el("input"); pl.type = "text"; pl.maxLength = 60; pl.placeholder = "장소"; pl.setAttribute("aria-label", "장소"); kp(pl, "f.p", f.place);
    const mm = el("textarea"); mm.rows = 2; mm.maxLength = 2000; mm.placeholder = "메모(선택)"; mm.setAttribute("aria-label", "메모"); kp(mm, "f.m", f.memo || f.note);
    const touched = (f.touched ||= { d: !!f.id, t: !!f.id, p: !!f.id });
    dt.oninput = () => (touched.d = true); tm.oninput = () => (touched.t = true); pl.oninput = () => (touched.p = true);
    let found = null;
    const fill = (i, v) => { i.value = v || ""; keep[i === dt ? "f.d" : i === tm ? "f.h" : "f.p"] = i.value; };
    ti.oninput = () => { if (f.id) return; found = K.readQuick(ti.value); if (!touched.d) fill(dt, found.date); if (!touched.t) fill(tm, found.time); if (!touched.p) fill(pl, found.place); };
    const ok = btn(f.id ? "저장" : "넣기"), no = btn("취소", "btn g sm");
    const send = () => {
      const raw = ti.value.trim(); if (!raw) { ti.focus(); return; }
      const title = f.id ? raw : (K.cleanTitle(raw, (found || K.readQuick(raw)).cut) || raw);
      const p = { ...(f.id ? I[f.gid]?.[f.id]?.p : {}), title, due: dt.value || null, time: (dt.value && tm.value) || null, place: pl.value.trim() || null, memo: mm.value.trim() || null, note: null };
      if (!f.id) { p.created = Date.now(); p.by = G[f.gid].myName || myName() || ""; }
      putItem(f.gid, f.id || newId(), p);
      form = null; resetKeep(); K.render(); K.toast(f.id ? "그룹 일정을 고쳤어요" : `「${G[f.gid].name}」에 넣었어요 · 구성원 모두에게 보여요`);
    };
    ok.onclick = send; ti.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); send(); } };
    no.onclick = () => { form = null; resetKeep(); K.render(); };
    const r2 = el("div", "syrow"); r2.append(dt, tm, pl);
    const r3 = el("div", "syrow"); r3.append(ok, no);
    box.append(ti, r2, mm, r3);
    if (!keepFocus) setTimeout(() => ti.isConnected && !ti.value && ti.focus(), 30);
    return box;
  }

  // ⚙ 그룹 관리
  function paintManage(empty) {
    const out = [];
    if (empty) { const e = el("li", "empty"); e.append(el("b", null, "아직 그룹이 없어요"), el("span", null, "학년·부서 선생님과 일정을 함께 봐요. 만든 사람이 알려 준 그룹 코드로 들어가거나, 직접 만들어 코드를 알려 주세요."), hubNote()); out.push(e); }
    for (const gid of order()) {
      const g = G[gid], card = el("div", "gcard"), top = el("div", "gct");
      top.append(el("b", null, g.name), el("span", "grole" + (canEdit(gid) ? "" : " m"), ROLE[g.role] || "…"));
      card.append(top, el("small", "hint", `구성원 ${g.members || "?"}명 · 내 이름 "${g.myName || myName() || "?"}"` + (canEdit(gid) ? (g.open ? " · 새로 들어오기 열림" : " · 새로 들어오기 막힘") : "")));
      const sw = el("label", "syswitch"), cb = el("input"); cb.type = "checkbox"; cb.checked = g.show !== false;
      cb.onchange = () => { g.show = cb.checked; saveG(); K.toast(cb.checked ? "[전체] 화면 아래에 이 그룹 일정이 보여요" : "이 그룹 일정은 [👥 그룹] 탭에서만 보여요"); };
      sw.append(cb, el("span", null, " 처음 화면에 보이기"));
      card.append(sw);
      const acts = el("div", "syrow");
      const mb = btn("구성원", "btn g sm"); mb.onclick = () => { made = gid; sub = "members"; members = null; K.render(); loadMembers(gid); };
      const cd = btn("코드 보기", "btn g sm"); cd.onclick = () => { made = gid; sub = "code"; K.render(); };
      const rn = btn("내 이름 바꾸기", "btn g sm"); rn.onclick = () => renameMe(gid, card);
      acts.append(mb, cd, rn);
      if (canEdit(gid)) { const op = btn(g.open ? "들어오기 막기" : "들어오기 열기", "btn g sm"); op.onclick = () => act(async () => { await S.call({ action: "group_set", group_id: gid, open: !g.open }); g.open = !g.open; K.toast(g.open ? "새로 들어오기를 열었어요" : "새로 들어오기를 막았어요 · 이미 들어온 선생님은 그대로예요"); }); acts.append(op); }
      const lv = btn("나가기", "btn g sm delb");
      lv.onclick = () => confirmIn(card, `「${g.name}」에서 나갈까요?`, g.role === "owner" ? "만든 사람이 나가면 가장 먼저 들어온 관리자(없으면 구성원)가 넘겨받아요. 이 PC 의 그룹 일정은 사라져요." : "이 PC 의 그룹 일정은 사라져요. 코드를 다시 넣으면 들어올 수 있어요(막혀 있지 않으면).", "나가기", () => act(async () => { await S.call({ action: "group_leave", group_id: gid }); gone(gid, `「${g.name}」에서 나왔어요`); }));
      acts.append(lv);
      if (g.role === "owner") { const dl = btn("그룹 지우기", "btn g sm delb"); dl.onclick = () => confirmIn(card, `「${g.name}」을 지울까요?`, "그룹 일정과 구성원이 모두 지워져요. 되돌릴 수 없어요.", "지우기", () => act(async () => { await S.call({ action: "group_delete", group_id: gid }); gone(gid, `「${g.name}」 그룹을 지웠어요`); })); acts.append(dl); }
      card.append(acts);
      out.push(LI("gli", card));
    }
    const mk = btn("＋ 그룹 만들기"), jn = btn("그룹 들어가기", "btn g sm");
    mk.onclick = () => { resetKeep(); sub = "create"; msg = ""; K.render(); };
    jn.onclick = () => { resetKeep(); peek = null; sub = "join"; msg = ""; K.render(); };
    const r = el("div", "syrow gtwo"); r.append(mk, jn);
    out.push(LI("gli", r), LI("gli", el("small", "hint", "그룹 일정은 이 PC 에서 그룹 코드로 잠가 올려요(쌤허브 운영자도 못 읽어요). 학생 이름·자료 제출은 그룹에 넣을 수 없어요.")));
    return out;
  }
  async function act(fn) {
    if (busyUi) return; busyUi = true; msg = "";
    try { await fn(); saveG(); } catch (e) { msg = e.message; } finally { busyUi = false; K.render(); }
  }
  function confirmIn(host, title, text, ok, fn) {
    host.querySelector(".syask")?.remove();
    const w = el("div", "syask"); w.append(el("b", null, title), el("small", "hint", text));
    const r = el("div", "syrow"), y = btn(ok, "btn sm"), n = btn("취소", "btn g sm");
    y.onclick = () => { w.remove(); fn(); }; n.onclick = () => w.remove();
    r.append(y, n); w.append(r); host.append(w);
  }
  function renameMe(gid, host) {
    host.querySelector(".syask")?.remove();
    const w = el("div", "syask"), inp = el("input"); inp.type = "text"; inp.maxLength = 30; inp.value = G[gid].myName || myName(); inp.setAttribute("aria-label", "그룹에서 보일 내 이름");
    const r = el("div", "syrow"), y = btn("바꾸기", "btn sm"), n = btn("취소", "btn g sm");
    y.onclick = () => { const v = inp.value.trim(); if (!v) return inp.focus(); act(async () => { const { seal, aadGroupMember } = kc(); await S.call({ action: "group_rename_me", group_id: gid, my_name_cipher: await seal(await setKey(gid), v, aadGroupMember(gid)) }); G[gid].myName = v; K.toast("이름을 바꿨어요"); }); };
    n.onclick = () => w.remove();
    r.append(y, n); w.append(el("b", null, "그룹에서 보일 내 이름"), inp, r); host.append(w); inp.focus();
  }

  // 만들기
  function nameInput(ph, v, label) { const i = el("input"); i.type = "text"; i.maxLength = label === "group" ? 40 : 30; i.placeholder = ph; i.setAttribute("aria-label", ph); return kp(i, sub + "." + label, v); }
  function paintCreate() {
    const box = el("div", "gform"), gn = nameInput("그룹 이름 · 예: 6학년, 정보부", "", "group"), mn = nameInput("내 이름 · 예: 6-1 김쌤", myName(), "me");
    const ok = btn("만들기"), no = btn("취소", "btn g sm");
    ok.onclick = () => {
      const name = gn.value.trim(), me = mn.value.trim();
      if (!name) return gn.focus(); if (!me) return mn.focus();
      act(async () => {
        const { newGroupCode, groupFromCode, seal, aadGroupName, aadGroupMember } = kc();
        const code = newGroupCode(), { join, key } = await groupFromCode(code), gid = crypto.randomUUID();
        try { await S.call({ action: "group_create", group_id: gid, join, name_cipher: await seal(key, name, aadGroupName(gid)), my_name_cipher: await seal(key, me, aadGroupMember(gid)) }); }
        catch (e) { throw e.code === "too_many_groups" ? new Error("그룹은 10개까지 들 수 있어요. 안 쓰는 그룹에서 나가 주세요.") : e; }
        try { localStorage.setItem("kongi-group-myname", me); } catch {}
        G[gid] = { code, name, show: true, myName: me, role: "owner", open: true, members: 1 }; keys[gid] = key; seen[gid] = 1;
        if (S.hasKey) S.put("gk_" + gid, { group: true, code, name });
        made = gid; pick = gid; sub = "made"; saveLocal();
      });
    };
    no.onclick = () => { sub = "manage"; K.render(); };
    const r = el("div", "syrow"); r.append(ok, no);
    box.append(el("b", null, "새 그룹 만들기"), gn, mn, el("small", "hint", "내 이름은 구성원 목록과 내가 넣은 일정에 보여요. 실명 대신 \"6-1 담임\"처럼 적어도 돼요."), r);
    if (msg) box.append(el("p", "symsg", msg));
    if (!keepFocus) setTimeout(() => gn.isConnected && gn.focus(), 30);
    return [LI("gli", box)];
  }
  // 코드 + 초대 QR
  function paintCode(gid, isNew) {
    const g = G[gid]; if (!g) { sub = "manage"; return paintTab(); }
    const code = kc().normalizeRecoveryCode(g.code), shown = code.match(/.{4}/g).join("-"), url = `${SITE}/kongi-group.html#g=${code}`;
    const box = el("div", "gform");
    box.append(el("b", null, isNew ? `✓ 「${g.name}」을 만들었어요` : `「${g.name}」 그룹 코드`), el("small", "hint", "이 코드를 학년·부서 선생님께 메신저로 알려 주세요. 선생님은 PC 콩이 → [👥 그룹] → ⚙ 그룹 → [그룹 들어가기]에 넣으면 돼요."), el("p", "sycode", shown), hubNote("들어올 선생님도 쌤허브(ssamhub.com)에 가입·교사 인증하고 콩이를 쌤허브에 연결해 둬야 해요. 초대 주소를 함께 보내면 쌤허브 화면에서 들어오는 순서를 볼 수 있어요."));
    const qr = el("div", "syqr");
    try {
      const q = qrcode(0, "M"); q.addData(url); q.make();
      const n = q.getModuleCount(), m = 2, size = n + m * 2; let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
      qr.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="160" height="160" shape-rendering="crispEdges" role="img" aria-label="그룹 초대 QR"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
    } catch { qr.textContent = "QR 을 만들지 못했어요."; }
    const cp = btn("코드 복사"), cu = btn("초대 주소 복사", "btn g sm"), ok = btn(isNew ? "다 했어요" : "닫기", "btn g sm");
    const copy = (v, t) => navigator.clipboard.writeText(v).then(() => K.toast(t), () => K.toast("복사하지 못했어요"));
    cp.onclick = () => copy(shown, "그룹 코드를 복사했어요"); cu.onclick = () => copy(url, "초대 주소를 복사했어요");
    ok.onclick = () => { sub = isNew ? "list" : "manage"; K.render(); };
    const r = el("div", "syrow"); r.append(cp, cu, ok);
    box.append(qr, el("p", "warnbox", "⚠ 이 코드를 아는 인증 교사는 누구나 들어올 수 있어요. 학년·부서 선생님께만 알려 주세요. 다 모이면 [들어오기 막기]를 눌러 두면 안전해요."), r);
    return [LI("gli", box)];
  }
  // 들어가기: 코드(또는 초대 주소) → 미리 보기 → 내 이름 → 들어가기
  let peek = null;
  function paintJoin() {
    const box = el("div", "gform");
    if (!peek) {
      const inp = el("input"); inp.type = "text"; inp.placeholder = "XXXX-XXXX-XXXX-XXXX-XXXX-XXXX 또는 초대 주소"; inp.autocomplete = "off"; inp.setAttribute("aria-label", "그룹 코드"); kp(inp, "join.code", "");
      const ok = btn("찾기"), no = btn("취소", "btn g sm");
      const go = () => act(async () => {
        const { groupCodeFrom, groupFromCode, open, aadGroupName } = kc();
        const code = groupCodeFrom(inp.value); if (!code) throw new Error("그룹 코드가 맞지 않아요. 24글자를 다시 확인해 주세요.");
        const { join, key } = await groupFromCode(code);
        let r; try { r = await S.call({ action: "group_peek", join }); }
        catch (e) { throw e.code === "group_not_found" ? new Error("그룹을 찾지 못했어요. 코드를 확인하거나, 들어오기가 막혀 있는지 만든 선생님께 물어보세요.") : e.code === "too_many_tries" ? new Error("틀린 코드를 너무 많이 넣었어요. 10분 뒤 다시 해 주세요.") : e; }
        let name = "그룹"; try { name = String(await open(key, r.name_cipher, aadGroupName(r.group_id))).slice(0, 40); } catch {}
        peek = { code, join, key, gid: r.group_id, name, role: r.role };
      });
      ok.onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); go(); } };
      no.onclick = () => { sub = "manage"; K.render(); };
      const r = el("div", "syrow"); r.append(ok, no);
      box.append(el("b", null, "그룹 들어가기"), inp, el("small", "hint", "만든 선생님이 알려 준 24글자예요. 띄어쓰기·줄표는 상관없고, 초대 주소를 붙여 넣어도 돼요."), r);
      if (!keepFocus) setTimeout(() => inp.isConnected && inp.focus(), 30);
    } else {
      const mn = nameInput("내 이름 · 예: 6-3 이쌤", myName(), "me");
      const ok = btn(peek.role ? "다시 연결하기" : "들어가기"), no = btn("취소", "btn g sm");
      ok.onclick = () => {
        const me = mn.value.trim(); if (!me) return mn.focus();
        act(async () => {
          const { seal, aadGroupMember } = kc(), p = peek;
          let r; try { r = await S.call({ action: "group_join", join: p.join, my_name_cipher: await seal(p.key, me, aadGroupMember(p.gid)) }); }
          catch (e) { throw e.code === "group_full" ? new Error("그룹이 꽉 찼어요(50명).") : e.code === "too_many_groups" ? new Error("그룹은 10개까지 들 수 있어요.") : e.code === "group_not_found" ? new Error("그룹을 찾지 못했어요. 들어오기가 막혔을 수 있어요.") : e; }
          try { localStorage.setItem("kongi-group-myname", me); } catch {}
          const gid = r.group_id || p.gid;
          G[gid] = { code: p.code, name: p.name, show: true, myName: me, role: r.role || "member", open: true, members: 0 }; keys[gid] = p.key;
          if (S.hasKey) S.put("gk_" + gid, { group: true, code: p.code, name: p.name });
          peek = null; pick = gid; sub = "list"; listAt = 0;
          K.toast(`「${p.name}」에 들어왔어요`);
          setTimeout(() => cycleGroups(true).catch(() => {}), 50);
        });
      };
      no.onclick = () => { peek = null; sub = "manage"; K.render(); };
      const r = el("div", "syrow"); r.append(ok, no);
      box.append(el("b", null, `「${peek.name}」에 들어갈까요?`), mn, el("small", "hint", "내 이름은 구성원 목록과 내가 넣은 일정에 보여요."), r);
    }
    if (msg) box.append(el("p", "symsg", msg));
    return [LI("gli", box)];
  }
  // 구성원
  async function loadMembers(gid) {
    try {
      const { open, aadGroupMember } = kc(), key = await setKey(gid);
      const r = await S.call({ action: "group_members", group_id: gid });
      members = [];
      for (const m of r.members || []) { let n = "(이름 없음)"; try { n = String(await open(key, m.name_cipher, aadGroupMember(gid))); } catch {} members.push({ ...m, name: n }); }
    } catch (e) { members = []; msg = e.message; if (e.code === "not_member") gone(gid, `「${G[gid]?.name}」 그룹에서 나왔어요`); }
    K.render();
  }
  function paintMembers() {
    const gid = made, g = G[gid]; if (!g) { sub = "manage"; return paintTab(); }
    const box = el("div", "gform"), ul = el("ul", "rlist");
    box.append(el("b", null, `「${g.name}」 구성원`));
    if (!members) ul.append(el("li", "perm-note", "불러오는 중…"));
    else if (!members.length) ul.append(el("li", "perm-note", msg || "구성원이 없어요"));
    else for (const m of members.sort((a, b) => ["owner", "admin", "member"].indexOf(a.role) - ["owner", "admin", "member"].indexOf(b.role))) {
      const li = el("li", "perm"), t = el("span");
      t.append(el("b", null, m.name + (m.me ? " (나)" : "")), el("small", null, ROLE[m.role] || m.role));
      li.append(t);
      if (!m.me && g.role === "owner" && m.role !== "owner") {
        const ad = btn(m.role === "admin" ? "관리자 빼기" : "관리자로", "btn g sm");
        ad.onclick = () => act(async () => { await S.call({ action: "group_member_set", group_id: gid, user_id: m.user_id, role: m.role === "admin" ? "member" : "admin" }); members = null; loadMembers(gid); });
        li.append(ad);
      }
      if (!m.me && m.role !== "owner" && (g.role === "owner" || (g.role === "admin" && m.role === "member"))) {
        const kk = btn("내보내기", "btn g sm delb");
        kk.onclick = () => confirmIn(box, `${m.name} 선생님을 내보낼까요?`, "그 선생님 PC 에서 이 그룹 일정이 사라져요. 코드를 알고 있어 다시 들어올 수 있으니, 필요하면 [들어오기 막기]도 눌러 주세요.", "내보내기", () => act(async () => { await S.call({ action: "group_kick", group_id: gid, user_id: m.user_id }); members = null; loadMembers(gid); }));
        li.append(kk);
      }
      ul.append(li);
    }
    const back = btn("닫기", "btn g sm"); back.onclick = () => { sub = "manage"; msg = ""; K.render(); };
    const r = el("div", "syrow"); r.append(back);
    box.append(ul, r);
    if (msg && members?.length) box.append(el("p", "symsg", msg));
    return [LI("gli", box)];
  }

  /* ----- 시작 ----- */
  async function load() {
    const v = await A.syncGroups().catch(() => ({}));
    G = {};
    for (const [gid, g] of Object.entries(v || {})) if (g?.code && /^[0-9a-f-]{36}$/i.test(gid)) G[gid] = { code: g.code, name: String(g.name || "그룹"), show: g.show !== false, myName: g.myName || "" };
    for (const gid of Object.keys(I)) if (!G[gid]) delete I[gid];   // 코드가 없는 그룹 일정은 남기지 않음
    saveLocal(); K.render();
  }
  window.addEventListener("kongi:sync-state", () => { if (!S.linked) { for (const k of Object.keys(keys)) delete keys[k]; } load(); });
  load();
})();
