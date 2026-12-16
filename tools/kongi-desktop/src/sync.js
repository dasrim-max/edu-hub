// 📱 폰 · 동기화 (Windows 프로그램 0.5.0, 2026-12-13) — 쌤허브 로그인·교사 인증 교사만
// 규칙: docs/콩이-동기화-서버.md (서버 함수 kongi-sync, 잠그기 apps/kongi-memo/js/kcrypto.js → vendor/kcrypto.js)
//  - [쌤허브 연결]: link_start → 기본 브라우저로 연결 화면 → link_poll 로 출입증(프로그램 main 만 가짐)
//  - 열쇠: 첫 PC 는 복구 코드를 만들어 종이에 적게 하고, 둘째 PC 는 복구 코드를 넣는다. 열쇠는 이 PC 에만(서버로 안 감)
//  - [폰 연결]: 콩이 메모 주소(…/kongi-memo/#k=<열쇠>)를 QR 로 → 폰 카메라로 찍기
//  - 폰 메모함: 폰에서 적은 한 줄이 새 할 일로 들어오고 서버에서 지워짐(inbox_ack)
//  - 내 할 일 동기화(켜고 끌 수 있음): 바뀐 할 일만 잠가 push, 1분마다·창을 볼 때 pull. 나중에 고친 쪽이 이김
//  - 올리지 않는 것: 쪽지 원문·보낸 이, 자료 제출 내용(명단·번호·한글 양식), 학생·교직원 명단, 알림 기록
(() => {
  const K = window.kongi, A = window.kongiApp;
  if (!K || !A?.syncCall) return;
  const { el, $ } = K;
  const SITE = "https://ssamhub.com";
  const kcrypto = async () => { if (!window.kcrypto) throw new Error("잠그기 기능을 불러오지 못했어요"); return window.kcrypto; };

  /* ----- 이 PC 에 두는 동기화 기록(할 일 내용 없음: id·고친 시각·내용 지문만) ----- */
  const META = "kongi-sync-meta";
  const fresh = () => ({ on: true, cursor: "", shadow: {}, last: 0, bad: [], xs: {}, xq: {} });
  let meta = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(META) || "{}") }; } catch { return fresh(); } })();
  const saveMeta = () => { try { localStorage.setItem(META, JSON.stringify(meta)); } catch {} };
  meta.xs ||= {}; meta.xq ||= {};
  let st = { linked: false, key: "", name: "" };
  // 👥 그룹(0.6.0, src/group.js): 내 개인 동기화에 그룹 코드(gk_…)·내 완료(gd_…) 줄을 함께 싣는다.
  //  - 이 줄은 할 일 목록에 섞지 않고 group.js 로 넘긴다. "내 할 일도 맞추기"가 꺼져 있어도 오간다
  //  - meta.xs = 이 줄들의 고친 시각, meta.xq = 올릴 차례(값 또는 null = 지움)
  const X = /^g[kd]_/;
  const ext = { onLine: null, onCycle: null, onCleared: null };

  async function call(body) {
    const r = await A.syncCall(body);
    if (!r?.ok) { const e = new Error(r?.data?.message || "잠시 문제가 생겼어요. 조금 뒤 다시 해 주세요."); e.status = r?.status || 0; e.code = r?.data?.error || ""; throw e; }
    return r.data;
  }

  /* ----- 잠가 올리는 칸(docs 6번) ----- */
  const FIELDS = ["title", "due", "time", "place", "cat", "pri", "info", "note", "memo", "links", "steps", "done", "doneAt", "created"];
  function plain(t) {
    const o = { id: t.id };
    for (const k of FIELDS) {
      const v = t[k];
      if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) continue;
      o[k] = k === "steps" ? v.map((s) => ({ id: s.id, title: s.title || "", due: s.due || null, time: s.time || null, done: !!s.done, ...(s.place ? { place: s.place } : {}), ...(s.note ? { note: s.note } : {}) })) : v;
    }
    if (t.collect) o.collect = true;   // 자료 제출이라는 표시만
    return o;
  }
  const finger = (t) => JSON.stringify(plain(t));
  // 서버에서 온 것을 이 PC 의 할 일에 합치기: 위 칸만 바꾸고 나머지(쪽지 원문·자료 제출·알림 기록)는 그대로
  function merge(local, p) {
    const t = local ? { ...local } : { id: p.id, done: false, info: false, alerted: [], created: Date.now() };
    const moved = local && (local.due !== p.due || local.time !== p.time);
    for (const k of FIELDS) { if (k in p) t[k] = p[k]; else if (k !== "created") delete t[k]; }
    if (t.done === undefined) t.done = false;
    if (t.info === undefined) t.info = false;
    if (p.collect && !t.collect) t.remoteCollect = true; else delete t.remoteCollect;
    if (moved) t.alerted = [];
    return t;
  }

  /* ----- 주고받기 ----- */
  let busy = false, again = false, quiet = false, lastErr = "";
  async function pushChanges() {
    const { seal, aadItem } = await kcrypto();
    const now = Date.now(), out = [], seen = new Set();
    for (const t of K.todos) {
      if (!t?.id || !/^[A-Za-z0-9_-]{1,64}$/.test(t.id)) continue;
      seen.add(t.id);
      const h = finger(t), sh = meta.shadow[t.id];
      if (sh && !sh.d && sh.h === h) continue;
      const e = Math.max(now, (sh?.e || 0) + 1);
      out.push({ id: t.id, h, e, cipher: await seal(st.key, plain(t), aadItem(t.id)) });
    }
    for (const [id, sh] of Object.entries(meta.shadow)) if (!seen.has(id) && !sh.d) out.push({ id, e: Math.max(now, sh.e + 1), deleted: true });
    for (let i = 0; i < out.length; i += 200) {
      const chunk = out.slice(i, i + 200);
      const r = await call({ action: "push", items: chunk.map((x) => (x.deleted ? { id: x.id, deleted: true, edited_at: x.e } : { id: x.id, cipher: x.cipher, edited_at: x.e })) });
      const stale = new Set(r.stale || []);
      for (const x of chunk) if (!stale.has(x.id)) meta.shadow[x.id] = x.deleted ? { e: x.e, d: 1 } : { h: x.h, e: x.e };
      saveMeta();
    }
  }
  async function pushExtra() {
    const ids = Object.keys(meta.xq); if (!ids.length || !st.key) return;
    const { seal, aadItem } = await kcrypto();
    const now = Date.now(), out = [];
    for (const id of ids) {
      const v = meta.xq[id], e = Math.max(now, (meta.xs[id] || 0) + 1);
      out.push(v === null ? { id, deleted: true, edited_at: e } : { id, cipher: await seal(st.key, v, aadItem(id)), edited_at: e });
    }
    for (let i = 0; i < out.length; i += 200) {
      const chunk = out.slice(i, i + 200);
      const r = await call({ action: "push", items: chunk });
      for (const x of chunk) { meta.xs[x.id] = x.edited_at; delete meta.xq[x.id]; }   // stale 이면 다른 기기 것이 더 새것 → 받기로 맞춰짐
      saveMeta(); void r;
    }
  }
  async function pull() {
    const { open, aadItem, AAD_INBOX } = await kcrypto();
    const items = [], inbox = new Map();
    let after = "", cursor = "";
    for (let i = 0; i < 50; i++) {
      const r = await call({ action: "pull", ...(after ? { after } : meta.cursor ? { since: meta.cursor } : {}), inbox: true });
      items.push(...(r.items || []));
      for (const m of r.inbox || []) inbox.set(m.id, m);
      if (r.cursor) cursor = r.cursor;
      if (r.more && r.cursor) { after = r.cursor; continue; }
      break;
    }
    // 그룹 코드·내 완료 줄 → group.js
    for (const it of items) {
      if (!X.test(it.id) || (meta.xs[it.id] || 0) >= it.edited_at || it.id in meta.xq) continue;
      let p = null;
      if (!it.deleted) { try { p = await open(st.key, it.cipher, aadItem(it.id)); } catch { continue; } }
      meta.xs[it.id] = it.edited_at;
      try { await ext.onLine?.(it.id, p); } catch {}
    }
    // 내 할 일 동기화
    if (meta.on && items.length) {
      const list = K.todos.slice(); let changed = 0;
      for (const it of items) {
        if (X.test(it.id)) continue;
        const sh = meta.shadow[it.id];
        if (sh && sh.e >= it.edited_at) continue;
        const idx = list.findIndex((t) => t.id === it.id);
        if (it.deleted) { if (idx >= 0) { list.splice(idx, 1); changed++; } meta.shadow[it.id] = { e: it.edited_at, d: 1 }; continue; }
        let p; try { p = await open(st.key, it.cipher, aadItem(it.id)); } catch { continue; }   // 다른 열쇠로 잠긴 줄은 건너뜀
        const t = merge(idx >= 0 ? list[idx] : null, p);
        if (idx >= 0) list[idx] = t; else list.push(t);
        meta.shadow[it.id] = { h: finger(t), e: it.edited_at }; changed++;
      }
      if (changed) { quiet = true; try { K.setTodos(list); } finally { quiet = false; } }
    }
    if (meta.on && cursor) meta.cursor = cursor;
    // 폰 메모함 → 새 할 일
    const ack = [];
    for (const m of inbox.values()) {
      if (meta.bad.includes(m.id)) continue;
      let p; try { p = await open(st.key, m.cipher, AAD_INBOX); } catch { meta.bad.push(m.id); continue; }
      const t = { title: String(p.title || p.text || "폰 메모").slice(0, 200), cat: ["me", "school", "class"].includes(p.cat) ? p.cat : "me", from: "📱 폰" };
      if (p.due) t.due = p.due; if (p.time) t.time = p.time; if (p.place) t.place = p.place;
      if (p.pri) t.pri = p.pri; if (p.text && p.text !== t.title) t.src = String(p.text).slice(0, 2000);
      // 콩이 메모 v1.7~: 말로 넣은 긴 줄의 세부 — note(메모)·steps(단계). 단계가 있으면 일정 = 남은 첫 단계(직접 넣기 묶음과 같게)
      if (typeof p.note === "string" && p.note.trim()) t.note = p.note.trim().slice(0, 2000);
      const day = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null), hm = (v) => (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : null);
      const steps = (Array.isArray(p.steps) ? p.steps : []).slice(0, 30).filter((s) => s && String(s.title || "").trim())
        .map((s, i) => ({ id: `ph${Date.now().toString(36)}${i}${Math.random().toString(36).slice(2, 6)}`, title: String(s.title).trim().slice(0, 200), due: day(s.due), time: day(s.due) ? hm(s.time) : null, done: false, ...(s.place ? { place: String(s.place).slice(0, 60) } : {}) }));
      if (steps.length >= 2) { t.steps = steps; const nx = steps.find((s) => s.due) || steps[0]; t.due = nx.due || t.due || null; t.time = nx.due ? nx.time : t.time || null; }
      quiet = true; try { K.add(t); } finally { quiet = false; }
      ack.push(m.id);
    }
    if (ack.length) {
      await call({ action: "inbox_ack", ids: ack });
      K.say(`📱 폰에서 할 일 ${ack.length}개가 왔어요`, 6000);
    }
    saveMeta();
  }
  async function cycle() {
    if (!st.linked) return;   // 그룹은 잠금 열쇠(복구 코드) 없이도 쓸 수 있다
    if (busy) { again = true; return; }
    busy = true;
    try {
      if (st.key) {
        if (meta.on && meta.cursor) await pushChanges();   // 처음(받은 적 없음)은 먼저 받고 올린다 → 다른 기기의 것을 덮지 않게
        await pull();
        if (meta.on) await pushChanges();
        await pushExtra();
      }
      if (ext.onCycle) await ext.onCycle();
      meta.last = Date.now(); lastErr = ""; saveMeta();
    } catch (e) {
      lastErr = e.message;
      if (e.status === 401) { st.linked = false; lastErr = "쌤허브 연결이 끊겼어요. 다시 연결해 주세요. (PC 의 할 일은 그대로예요)"; }
    } finally {
      busy = false; paint();
      if (again) { again = false; setTimeout(cycle, 800); }
    }
  }
  let soon = 0;
  K.hooks.saved = () => { if (quiet || !st.linked || !st.key || !meta.on) return; clearTimeout(soon); soon = setTimeout(cycle, 1000); };   // 수정 114: 고치고 1초 뒤 올림(폰에 빨리 보이게, 2.5초 → 1초)
  setInterval(cycle, 60 * 1000);
  let lastFocus = 0;
  window.addEventListener("focus", () => { if (Date.now() - lastFocus > 15000) { lastFocus = Date.now(); cycle(); } });

  // group.js 가 쓰는 것
  window.kongiSync = {
    call, ext,
    get linked() { return !!st.linked; }, get hasKey() { return !!st.key; },
    has: (id) => id in meta.xs || id in meta.xq,
    put(id, v) { if (!X.test(id)) return; meta.xq[id] = v; saveMeta(); clearTimeout(soon); soon = setTimeout(cycle, 1500); },
    now: () => cycle(),
  };

  /* ----- 설정 칸: 📱 폰 · 동기화 ----- */
  const sec = el("section"); sec.id = "syncBox"; sec.dataset.acc = "📱"; sec.dataset.accT = "폰 · 동기화";
  const body = el("div", "sybody");
  sec.append(body);
  const anchor = document.getElementById("progBox");
  if (anchor) anchor.before(sec); else $('[data-view="set"]')?.append(sec);
  K.accAdd?.(sec, () => (st.linked ? (st.key ? "연결됨" : "열쇠 만들기") : "쌤허브 연결"));

  const btn = (t, cls = "btn sm") => { const b = el("button", cls, t); b.type = "button"; return b; };
  const row = (...xs) => { const r = el("div", "syrow"); r.append(...xs); return r; };
  let view = "main", linking = null, recovery = "", devs = null;

  function paint() {
    body.replaceChildren();
    if (view === "linking") return paintLinking();
    if (view === "recovery") return paintRecovery();
    if (view === "enter") return paintEnter();
    if (view === "phone") return paintPhone();
    if (!st.linked) {
      body.append(el("p", "hint", "쌤허브에 로그인·교사 인증한 선생님만 쓸 수 있어요. 폰에서 적은 할 일이 이 PC 로 오고, 원하면 내 할 일을 다른 PC·폰과 맞춰요."),
        el("small", "hint", "할 일은 이 PC 에서 잠가서 올려요(쌤허브 운영자도 못 읽어요). 학생·교직원 명단과 자료 제출 체크는 올리지 않아요."));
      const go = btn("쌤허브 연결"); go.onclick = startLink;
      body.append(row(go));
      if (lastErr) body.append(el("p", "symsg", lastErr));
      return;
    }
    if (!st.key) {
      body.append(el("p", "hint", "✓ 쌤허브에 연결됐어요. 이제 할 일을 잠글 열쇠를 정해요."));
      const mk = btn("처음이에요 · 열쇠 만들기"), en = btn("복구 코드 넣기", "btn g sm");
      mk.onclick = makeKey; en.onclick = () => { view = "enter"; paint(); };
      body.append(row(mk, en), el("small", "hint", "다른 PC 에서 이미 동기화를 켰다면 그때 적어 둔 복구 코드를 넣으세요."));
      return;
    }
    body.append(el("p", "syok", `✓ 쌤허브에 연결됨 · ${st.name || "이 PC"}`));
    const ph = btn("📱 폰 연결"); ph.onclick = () => { stopWatch(); view = "phone"; paint(); };
    const now = btn("지금 맞추기", "btn g sm"); now.onclick = () => { now.disabled = true; cycle().finally(() => { now.disabled = false; }); };
    body.append(row(ph, now));
    const sw = el("label", "syswitch"), cb = el("input"); cb.type = "checkbox"; cb.checked = !!meta.on;
    cb.onchange = async () => {
      if (cb.checked) { meta.on = true; meta.cursor = ""; saveMeta(); cycle(); paint(); return; }
      meta.on = false; saveMeta();
      const clear = await askBox("내 할 일 동기화를 끌까요?", "이 PC 의 할 일은 그대로예요. 쌤허브에 올라간 잠근 할 일도 지울 수 있어요.", ["서버 것도 지우기", "끄기만"]);
      if (clear === 0) { try { await call({ action: "items_clear" }); meta.xs = {}; ext.onCleared?.(); K.toast("쌤허브의 잠근 할 일을 지웠어요"); } catch (e) { K.toast(e.message); } }
      meta.shadow = {}; meta.cursor = ""; saveMeta(); paint();
    };
    sw.append(cb, el("span", null, " 내 할 일도 다른 기기와 맞추기"));
    body.append(sw);
    const info = meta.last ? `마지막으로 맞춘 때: ${new Date(meta.last).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : "아직 맞추지 않았어요";
    body.append(el("small", "hint", info + (meta.on ? "" : " · 지금은 폰 메모만 받아요")));
    if (lastErr) body.append(el("p", "symsg", lastErr));
    if (meta.bad.length) {
      const p = el("p", "symsg", `열지 못한 폰 메모 ${meta.bad.length}개 — 다른 열쇠로 잠겨 있어요(폰을 이 PC 의 [📱 폰 연결] QR 로 다시 연결해 주세요). `);
      const del = btn("지우기", "btn g sm");
      del.onclick = async () => { try { await call({ action: "inbox_ack", ids: meta.bad }); meta.bad = []; saveMeta(); paint(); } catch (e) { K.toast(e.message); } };
      p.append(del); body.append(p);
    }
    // 연결된 기기
    body.append(el("p", "lab", "연결된 기기"));
    const ul = el("ul", "rlist");
    if (!devs) { ul.append(el("li", "perm-note", "불러오는 중…")); loadDevs(); }
    else if (!devs.length) ul.append(el("li", "perm-note", "연결된 기기가 없어요"));
    else for (const d of devs) {
      const li = el("li", "perm"), t = el("span");
      t.append(el("b", null, (d.kind === "phone" ? "📱 " : "💻 ") + d.name + (d.me ? " (이 PC)" : "")), el("small", null, `마지막 사용 ${new Date(d.last_seen).toLocaleDateString("ko-KR")}`));
      const x = btn("끊기", "btn g sm");
      x.onclick = async () => {
        if ((await askBox(`'${d.name}' 연결을 끊을까요?`, d.me ? "이 PC 가 쌤허브와 끊겨요. PC 의 할 일은 그대로예요." : "그 기기는 바로 동기화·폰 메모를 쓸 수 없어요.", ["끊기", "취소"])) !== 0) return;
        try { await call({ action: "revoke", device_id: d.id }); if (d.me) { await A.syncForget("token"); st.linked = false; window.dispatchEvent(new Event("kongi:sync-state")); } devs = null; paint(); } catch (e) { K.toast(e.message); }
      };
      li.append(t, x); ul.append(li);
    }
    body.append(ul);
    const forget = btn("이 PC 의 열쇠·연결 지우기", "btn g sm");
    forget.onclick = async () => {
      if ((await askBox("이 PC 의 열쇠와 연결을 지울까요?", "복구 코드를 적어 두지 않았다면 쌤허브의 잠근 할 일을 다시 열 수 없어요. PC 의 할 일은 그대로예요.", ["지우기", "취소"])) !== 0) return;
      try { await call({ action: "revoke", device_id: devs?.find((d) => d.me)?.id }); } catch {}
      await A.syncForget("all"); meta = fresh(); saveMeta(); st = { linked: false, key: "", name: "" }; devs = null; view = "main"; paint(); window.dispatchEvent(new Event("kongi:sync-state"));
    };
    body.append(row(forget));
  }
  async function loadDevs() {
    try { devs = (await call({ action: "devices" })).devices || []; }
    catch (e) { devs = []; lastErr = e.message; if (e.status === 401) st.linked = false; }
    paint();
  }

  // 쌤허브 연결: 기본 브라우저로 연결 화면 → 2초마다 기다림(5분)
  async function startLink() {
    lastErr = "";
    let r; try { r = await call({ action: "link_start" }); } catch (e) { lastErr = e.message; return paint(); }
    linking = { code: r.code, secret: r.secret, url: r.url, until: Date.now() + (r.expires_in || 300) * 1000 };
    view = "linking"; paint();
    A.openExternal(r.url);
    const tick = async () => {
      if (!linking || view !== "linking") return;
      if (Date.now() > linking.until) { linking = null; view = "main"; lastErr = "연결 시간(5분)이 지났어요. 다시 눌러 주세요."; return paint(); }
      try {
        const p = await call({ action: "link_poll", code: linking.code, secret: linking.secret });
        if (p.status === "approved") { linking = null; await refresh(); view = "main"; K.toast("쌤허브에 연결됐어요"); paint(); return; }
        if (p.status === "expired") { linking = null; view = "main"; lastErr = p.message || "연결 번호가 지났어요. 다시 눌러 주세요."; return paint(); }
      } catch (e) { if (e.status === 403) { linking = null; view = "main"; lastErr = e.message; return paint(); } }
      setTimeout(tick, 2000);
    };
    setTimeout(tick, 2000);
  }
  function paintLinking() {
    body.append(el("p", "hint", "브라우저에 쌤허브 연결 화면이 열렸어요. 로그인(처음이면 교사 인증)하고 [연결]을 눌러 주세요."), el("p", "syok", "기다리는 중… (5분)"));
    const again2 = btn("브라우저 다시 열기", "btn g sm"); again2.onclick = () => linking && A.openExternal(linking.url);
    const cancel = btn("취소", "btn g sm"); cancel.onclick = () => { linking = null; view = "main"; paint(); };
    body.append(row(again2, cancel));
  }
  // 열쇠: 복구 코드에서 만든다(첫 PC). 코드는 한 번만 보여 줌
  async function makeKey() {
    const { newRecoveryCode, keyFromRecoveryCode } = await kcrypto();
    recovery = newRecoveryCode();
    const key = await keyFromRecoveryCode(recovery);
    await A.syncSetKey(key); st.key = key;
    view = "recovery"; paint();
  }
  function paintRecovery() {
    body.append(el("p", "hint", "복구 코드예요. 종이에 적어 두세요. 다른 PC 를 연결하거나 이 PC 를 바꿀 때 필요해요. 이 화면을 닫으면 다시 볼 수 없어요."),
      el("p", "sycode", recovery));
    const ok = btn("적었어요"); ok.onclick = () => { recovery = ""; view = "main"; meta.cursor = ""; saveMeta(); paint(); cycle(); };
    body.append(row(ok));
  }
  function paintEnter() {
    const inp = el("input"); inp.type = "text"; inp.placeholder = "XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"; inp.setAttribute("aria-label", "복구 코드"); inp.autocomplete = "off";
    const msg = el("small", "hint", "다른 PC 에서 적어 둔 24글자예요. 띄어쓰기·줄표는 아무렇게나 넣어도 돼요.");
    const ok = btn("넣기"), cancel = btn("취소", "btn g sm");
    ok.onclick = async () => {
      const { normalizeRecoveryCode, keyFromRecoveryCode } = await kcrypto();
      if (!normalizeRecoveryCode(inp.value)) { msg.textContent = "복구 코드가 맞지 않아요. 24글자를 다시 확인해 주세요."; return; }
      const key = await keyFromRecoveryCode(inp.value);
      await A.syncSetKey(key); st.key = key; meta.cursor = ""; meta.bad = []; saveMeta();
      view = "main"; paint(); cycle(); K.toast("열쇠를 넣었어요");
    };
    cancel.onclick = () => { view = "main"; paint(); };
    body.append(el("p", "lab", "복구 코드"), inp, msg, row(ok, cancel));
    setTimeout(() => inp.focus(), 50);
  }
  // 폰 연결 QR: 주소의 # 뒤 열쇠는 서버로 가지 않는다
  // 순서를 번호로 보여 주고, 폰이 쌤허브 로그인까지 마치면(기기 목록에 새 폰이 생기면) "✓ 연결됐어요" 로 바꾼다
  let phoneOs = localStorage.getItem("kongi-phone-os") || "android", phoneWatch = null;
  function stopWatch() { if (phoneWatch) { clearInterval(phoneWatch.t); phoneWatch = null; } }
  function paintPhone() {
    const url = `${SITE}/kongi-memo/#k=${st.key}`;
    const box = el("div", "syqr");
    try {
      const q = qrcode(0, "M"); q.addData(url); q.make();
      const n = q.getModuleCount(), m = 2, size = n + m * 2; let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
      box.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="220" height="220" shape-rendering="crispEdges" role="img" aria-label="콩이 메모 폰 연결 QR"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
    } catch { box.textContent = "QR 을 만들지 못했어요."; }

    // 안드로이드 | 아이폰
    const seg = el("div", "syseg");
    for (const [k, t] of [["android", "안드로이드"], ["iphone", "아이폰"]]) {
      const b = btn(t, "btn sm" + (phoneOs === k ? "" : " g")); b.setAttribute("aria-pressed", String(phoneOs === k));
      b.onclick = () => { phoneOs = k; localStorage.setItem("kongi-phone-os", k); paint(); };
      seg.append(b);
    }
    const got = phoneWatch?.got;
    const steps = el("ol", "systeps");
    const step = (txt, done) => { const li = el("li", done ? "on" : null, (done ? "✓ " : "") + txt); steps.append(li); };
    if (phoneOs === "android") {
      step("폰 기본 카메라로 위 QR 을 찍어요 → \"콩이 메모\"가 열려요(미리 열어 둘 필요 없어요)", !!got);
      step("[쌤허브 로그인으로 연결] 을 눌러 로그인해요(처음 한 번만)", !!got);
      step("연결되면 나오는 [📲 앱으로 설치] 를 눌러요", false);
      step("다음부터는 폰 홈 화면의 콩이 메모 아이콘만 누르면 돼요(로그인·QR 다시 없음)", false);
    } else {
      // 아이폰: 홈 화면 앱은 사파리와 저장 공간이 따로라, 홈 화면 앱 안에서 QR 을 찍어 연결한다(콩이 메모 v1.2)
      step("폰 기본 카메라로 위 QR 을 찍어요 → 사파리에서 \"콩이 메모\"가 열려요", !!got);
      step("사파리 공유 단추 → [홈 화면에 추가] → [추가]", !!got);
      step("홈 화면의 콩이 메모 아이콘을 열고 [📷 QR 찍기] 로 위 QR 을 한 번 더 찍어요", !!got);
      step("[쌤허브 로그인으로 연결] 을 눌러 로그인해요(처음 한 번만). 다음부터는 아이콘만 누르면 돼요", !!got);
    }
    body.append(seg, box, steps);
    if (got) body.append(el("p", "syok", `✓ ${got} 연결됐어요! ` + (phoneOs === "android" ? "이제 [📲 앱으로 설치] 를 눌러 주세요." : "다음부터는 홈 화면 아이콘만 누르면 돼요.")));
    else body.append(el("small", "hint", "폰에서 로그인까지 마치면 여기에 \"✓ 연결됐어요\" 가 떠요."));
    body.append(el("small", "hint", "폰에서 적은 할 일은 1분 안에 이 PC 로 와요(콩이 창을 열면 바로). 이 QR 에는 잠금 열쇠가 들어 있어요 — 다른 사람에게 보여 주지 마세요."),
      el("small", "hint", "이미 연결했는데 메모가 안 오면: 폰 콩이 메모의 ⋯ → [📷 QR 다시 찍기] 로 이 QR 을 다시 찍어요."));
    const back = btn("닫기", "btn g sm"); back.onclick = () => { stopWatch(); view = "main"; devs = null; paint(); };
    body.append(row(back));

    // 새 폰이 생기는지 3초마다(5분까지) 본다
    if (!phoneWatch) {
      phoneWatch = { base: null, got: "", n: 0, t: 0 };
      const tick = async () => {
        const w = phoneWatch; if (!w) return;
        if (view !== "phone" || ++w.n > 100) return stopWatch();
        let list; try { list = (await call({ action: "devices" })).devices || []; } catch { return; }
        if (phoneWatch !== w) return;
        const phones = list.filter((d) => d.kind === "phone");
        if (!w.base) { w.base = new Set(phones.map((d) => d.id)); return; }
        const fresh = phones.find((d) => !w.base.has(d.id));
        if (fresh) { w.got = fresh.name; stopWatch(); phoneWatch = { got: fresh.name }; K.toast(`📱 ${fresh.name} 연결됐어요`); if (view === "phone") paint(); }
      };
      phoneWatch.t = setInterval(tick, 3000); tick();
    }
  }
  // 고르기 상자(공통 확인 창 대신 콩이 화면 안에서): 고른 번호를 돌려줌, 닫으면 -1
  function askBox(title, text, opts) {
    return new Promise((res) => {
      const wrap = el("div", "syask");
      wrap.append(el("b", null, title), el("small", "hint", text));
      const r = row();
      opts.forEach((o, i) => { const b = btn(o, i === 0 ? "btn sm" : "btn g sm"); b.onclick = () => { wrap.remove(); res(i); }; r.append(b); });
      wrap.append(r); body.prepend(wrap); wrap.scrollIntoView?.({ block: "nearest" });
    });
  }

  async function refresh() { const s = await A.syncState().catch(() => null); if (s) st = { linked: !!s.linked, key: s.key || "", name: s.name || "" }; devs = null; window.dispatchEvent(new Event("kongi:sync-state")); }
  refresh().then(() => { paint(); setTimeout(cycle, 4000); });
  new MutationObserver(() => { if (sec.classList.contains("open") && view === "main") { devs = null; paint(); } }).observe(sec, { attributes: true, attributeFilter: ["class"] });
})();
