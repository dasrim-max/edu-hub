// 📎 PC 파일 붙이기 (Windows 프로그램 0.6.1, 수정 111, 2026-12-15)
//  - 할 일을 펼치면 [📎 파일 붙이기]·[📁 폴더] 단추, 또는 파일을 할 일 줄에 끌어다 놓기
//  - 붙인 파일 이름 단추를 누르면 기본 프로그램(한글·엑셀 등)으로 열림. 없으면 "파일을 찾지 못했어요"
//  - 경로는 이 PC 의 할 일(t.files)에만. 폰·다른 PC 동기화(sync.js 의 FIELDS 에 없음)와 그룹에는 올리지 않음
//  - 프로그램·바로 가기·스크립트 파일은 main.js 가 막음
(() => {
  const K = window.kongi, A = window.kongiApp;
  if (!K || !A?.openLink) return;
  const { el } = K;
  const MAX = 10;
  const BLOCK = /\.(exe|com|bat|cmd|msi|msp|scr|pif|cpl|lnk|url|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|reg|jar|appref-ms|application|gadget|inf|scf|sys|dll)$/i;
  const baseName = (p) => String(p).split(/[\\/]/).filter(Boolean).pop() || p;
  const btn = (t, cls = "btn g sm") => { const b = el("button", cls, t); b.type = "button"; return b; };

  function attach(id, files) {
    const t = K.todos.find((x) => x.id === id); if (!t) return;
    const have = new Set((t.files || []).map((f) => f.path.toLowerCase()));
    const add = files.filter((f) => f.path && !have.has(f.path.toLowerCase()));
    if (!add.length) { K.toast("이미 붙인 파일이에요"); return; }
    const all = (t.files || []).concat(add);
    if (all.length > MAX) K.toast(`파일은 할 일 하나에 ${MAX}개까지 붙일 수 있어요`);
    K.openIds.add(id);
    K.updTodo(id, { files: all.slice(0, MAX) });
    K.toast(add.length === 1 ? `📎 ${add[0].name} 을 붙였어요` : `📎 파일 ${add.length}개를 붙였어요`);
  }
  function detach(id, path) {
    const t = K.todos.find((x) => x.id === id); if (!t) return;
    const keep = (t.files || []).filter((f) => f.path !== path);
    const before = t.files;
    K.updTodo(id, { files: keep.length ? keep : null });
    K.toast("파일 연결을 뺐어요(PC 의 파일은 그대로예요)", "되돌리기", () => K.updTodo(id, { files: before }));
  }

  // 펼친 할 일 안: 붙인 파일 단추 + [📎 파일 붙이기] [📁 폴더]
  function box(t) {
    const w = el("div", "drow files");
    w.append(el("span", "di", "📎"));
    const v = el("span", "dv fbox");
    for (const f of t.files || []) {
      const chip = el("span", "fchip");
      const o = btn((f.dir ? "📁 " : "📄 ") + f.name, "fopen"); o.title = f.path;
      o.onclick = async (e) => { e.stopPropagation(); const r = await A.openLink(f.path); if (r?.error) { K.toast(r.error); o.classList.add("miss"); } };
      const x = btn("×", "fx"); x.setAttribute("aria-label", f.name + " 연결 빼기");
      x.onclick = (e) => { e.stopPropagation(); detach(t.id, f.path); };
      chip.append(o, x); v.append(chip);
    }
    const pf = btn("📎 파일 붙이기"), pd = btn("📁 폴더");
    const pick = async (folder) => { const r = await A.pickFiles(folder); if (r?.blocked) K.toast("프로그램·바로 가기 파일은 붙일 수 없어요"); if (r?.files?.length) attach(t.id, r.files); };
    pf.onclick = (e) => { e.stopPropagation(); pick(false); };
    pd.onclick = (e) => { e.stopPropagation(); pick(true); };
    const r = el("span", "fadd"); r.append(pf, pd);
    v.append(r);
    if (!(t.files || []).length) v.append(el("small", "fhint", "파일을 이 할 일 줄에 끌어다 놓아도 돼요"));
    w.append(v);
    // 없어진 파일은 흐리게
    if ((t.files || []).length) A.fileCheck(t.files.map((f) => f.path)).then((res) => { res.forEach((s, i) => { if (s?.missing) v.querySelectorAll(".fopen")[i]?.classList.add("miss"); }); }).catch(() => {});
    return w;
  }
  const prev = K.hooks.detail;
  K.hooks.detail = (t, line) => {
    const a = prev ? prev(t, line) : null, b = box(t);
    if (!a) return b;
    const w = el("div"); w.append(a, b); return w;
  };

  // 끌어 놓기: 할 일 줄 위에 놓으면 그 할 일에. 다른 곳에 놓으면 창이 파일로 바뀌지 않게 막기만
  let over = null;
  const rowOf = (e) => e.target?.closest?.("#list li.it[data-id]");
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
  document.addEventListener("dragover", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    const li = rowOf(e);
    e.dataTransfer.dropEffect = li ? "copy" : "none";
    if (li !== over) { over?.classList.remove("fdrop"); over = li; li?.classList.add("fdrop"); }
  });
  document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) { over?.classList.remove("fdrop"); over = null; } });
  document.addEventListener("drop", async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    over?.classList.remove("fdrop"); over = null;
    const li = rowOf(e);
    if (!li) { K.toast("파일은 할 일 줄 위에 놓아 주세요"); return; }
    const files = [], bad = [];
    for (const f of e.dataTransfer.files) {
      const p = A.pathOf(f); if (!p) continue;
      if (BLOCK.test(p)) { bad.push(f.name); continue; }
      files.push({ path: p, name: baseName(p) });
    }
    const id = li.dataset.id;
    const st = files.length ? await A.fileCheck(files.map((f) => f.path)).catch(() => []) : [];
    files.forEach((f, i) => { if (st[i]?.dir) f.dir = true; });
    if (bad.length) K.toast("프로그램·바로 가기 파일은 붙일 수 없어요");
    if (files.length) attach(id, files);
  });
})();
