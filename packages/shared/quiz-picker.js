// 쌤허브 문제 만들기: 교사 화면의 "문제 범위" 고르기 조각(학년 → 학기 → 단원 → 차시). 게임 앱의 설정 패널 안에 넣는다.
//   import { mountQuizPicker } from "/shared/quiz-picker.js";
//   const picker = mountQuizPicker({ root: "#quiz", value: saved.pack, onChange: (pack) => { saved.pack = pack; } });
//   picker.get()  → 지금 꾸러미(아무것도 안 골랐으면 null — 앱은 저장·시작 단추를 막는다)
//   picker.set(pack)  → 바깥에서 값 바꾸기
// 1~2학년은 학기 → 단원 → 차시, 3~6학년(성취기준)은 영역 → 소제목 → 성취기준으로 같은 틀에 보인다.
// 학년 단추는 1~6학년. 3~6학년은 그 아래에서 교과서(출판사)나 "교육과정 성취기준"을 고른다(학년마다 이 기기에 기억).
// 학년 단추로 학년을 바꿔도 고른 것은 남는다(1학년 + 2학년 함께). 학기·단원 체크 상자로 한꺼번에 고르고, 학기 이름을 누르면 단원이,
// 단원 이름을 누르면 차시가 펼쳐진다(학기는 처음에 접힘 — 고른 차시가 있는 학기와 학기가 하나뿐인 표는 펼침, 2026-12-19 섬피스 요청).
// 숫자로 답하는 문제가 없는 차시는 나오지 않는다. 아래 한 줄 요약은 packLabel 과 같다.
// 옛 꾸러미나 유형만 있는 꾸러미(kinds)는 요약에만 보이고, 교사가 차시를 고르면 차시 꾸러미로 바뀐다.
// 단원·차시 표가 코드 안에 있어 불러오는 중·오류 상태는 없다. 빈 상태는 "차시를 하나 이상 골라 주세요".
// 문제 미리 보기(2026-12-18, 운영 교사 확인): 차시마다 "미리 보기" 단추 → 오른쪽 옆 창(넓게, 바탕 반투명, 뒤 화면을 그대로 누름)에
// 그 차시 문제 4개. 정답은 숨김(정답 보기), 다른 문제 보기, 이전·다음 차시, 이 차시 고르기. 옆 창을 띄운 채 다른 차시 미리 보기를 누르면
// 문제만 바뀐다. 끄려면 { preview: false }.
// 문제 꾸러미(2026-12-19, docs/문제-꾸러미-설계.md): { sb: hub.sb } 를 주면 위에 [수학 자동 문제 | 내 문제 세트] 단추가 생기고,
// "내 문제 세트"에서 포털 문제 꾸러미의 내 세트를 체크로 고른다(20개까지, 수학 차시와 함께 고르면 반반). 세트도 "미리 보기"(문제 4개).
// 꾸러미에는 세트 id 만 들어가고(pack.sets), 문제는 서버가 loadSets 로 읽는다. sb 가 없으면 지금처럼 수학만.
import { h } from "./ui.js";
import { ensureDesignCss } from "./design.js";
import { local } from "./local.js";
import { openDrawer } from "./dialog.js";
import { renderQuestion } from "./quiz-answer.js";
import { CURRICULUM, KINDS, LESSON, MAX_SETS, PUB_BUTTON, answerText, gradeLabel, kindsOf, lessonsOfSem, lessonsOfUnit, makeQuestion, normPack, packLabel, semLabel, setQuestion } from "./quiz.js";

const EX = Object.fromEntries(KINDS.map((k) => [k.id, k.ex]));

/**
 * @param {object} o
 * @param {string|Element} o.root  그릴 곳
 * @param {object} [o.value]       처음 꾸러미(저장된 값). 없으면 아무것도 안 고른 상태
 * @param {(pack: object|null) => void} [o.onChange]
 * @param {number[]} [o.grades]    보여 줄 학년(기본: 표에 있는 학년 모두)
 * @param {boolean} [o.oneGrade]   true 면 한 표(한 학년의 한 교과서, 또는 성취기준)에서만 고른다. 다른 표에서 처음 체크하면
 *                                 앞서 고른 것을 풀고 안내한다. 서버는 normPack(pack, { oneGrade: true }) 로 같은 검사
 * @param {boolean} [o.preview=true] 차시마다 "미리 보기" 단추(옆 창에 그 차시 문제 4개)
 * @param {object} [o.sb]          hub.sb(로그인한 교사). 주면 "내 문제 세트"(문제 꾸러미)도 고를 수 있다
 */
export function mountQuizPicker({ root, value = null, onChange, grades, oneGrade = false, preview = true, sb = null } = {}) {
  ensureDesignCss();
  const host = typeof root === "string" ? document.querySelector(root) : root;
  if (!host) throw new Error("mountQuizPicker: root 를 찾지 못했어요.");
  // 성취기준 표(grade 34·56)는 학년 단추가 아니라 그 학년들(grades: [3, 4])의 교과서 단추 옆에 "교육과정 성취기준"으로 보인다
  const realGrades = (g) => g.grades || [g.grade];
  const shown = CURRICULUM.filter((g) => !grades || grades.includes(g.grade) || realGrades(g).some((n) => grades.includes(n)));
  const gradeNums = [...new Set(shown.flatMap(realGrades))].sort((a, b) => a - b);
  const srcOf = (g) => g.pub || "std";              // 출판사 또는 성취기준
  const store = local("quiz");                       // 학년마다 고른 출판사 기억(이 기기만)
  const pubOf = { ...(store.get("pub", {}) || {}) };
  let sel = new Set();
  let setSel = [];        // 고른 문제 꾸러미 세트 id(순서 유지)
  let mode = "math";      // "math" | "sets"
  const sets = { list: null, err: "", items: {} };   // 내 세트 목록(처음 "내 문제 세트"를 누를 때 읽음), 미리 보기용 문제
  let extra = null;   // 차시가 아닌 꾸러미(옛 형식·유형만)
  let grade = gradeNums[0];
  const open = new Set();
  const semOpen = new Set();   // 펼친 학기 "표 key:학기"
  const semKey = (g, s) => `${g.key}:${s.sem}`;
  let notice = "";   // oneGrade 로 풀었을 때 한 번 보이는 안내
  /** 표 이름: "2학년", "5학년 천재", "5~6 성취기준" */
  const tableName = (g) => (g.std ? gradeLabel(g) : `${g.grade}학년${g.pubShort ? ` ${g.pubShort}` : ""}`);
  /** 지금 학년의 표(교과서가 여럿이면 고른 출판사, 없으면 첫 출판사) */
  const entriesOf = (n) => shown.filter((g) => realGrades(g).includes(n));
  const entryOf = (n) => { const es = entriesOf(n); return es.find((g) => srcOf(g) === pubOf[n]) || es[0]; };

  function load(pack) {
    const p = normPack(pack);
    sel = new Set(p?.lessons || []);
    setSel = p?.sets ? [...p.sets] : [];
    extra = p && !p.lessons && !p.sets ? p : null;
    if (setSel.length && !sel.size && sb) mode = "sets";
    if (sel.size) { const g0 = LESSON[[...sel][0]].grade; grade = realGrades(g0)[0]; pubOf[grade] = srcOf(g0); }
    for (const id of sel) { open.add(LESSON[id].unit.id); semOpen.add(semKey(LESSON[id].grade, LESSON[id].sem)); }
  }
  const current = () => (sel.size || setSel.length ? normPack({ lessons: [...sel], sets: setSel }) : extra);

  const el = h("div", { class: "ss-quiz" });
  host.replaceChildren(el);

  function check(ids, label) {
    const on = ids.filter((id) => sel.has(id)).length;
    const box = h("input", { type: "checkbox", "aria-label": label, checked: ids.length > 0 && on === ids.length,
      onchange: (e) => toggle(ids, e.target.checked) });
    box.indeterminate = on > 0 && on < ids.length;
    return box;
  }
  function toggle(ids, on) {
    notice = "";
    if (on && oneGrade && ids.length) {   // 다른 표에서 처음 고르면 앞서 고른 것을 푼다
      const key = LESSON[ids[0]].grade.key, others = [...sel].filter((id) => LESSON[id].grade.key !== key);
      if (others.length) {
        const was = [...new Set(others.map((id) => tableName(LESSON[id].grade)))].join(", ");
        others.forEach((id) => sel.delete(id));
        notice = `한 학년만 고를 수 있어요. ${was}에서 고른 것은 풀었어요.`;
      }
    }
    ids.forEach((id) => (on ? sel.add(id) : sel.delete(id))); changed();
  }

  function draw() {
    const modes = sb ? h("div", { class: "ss-quiz__modes", role: "group", "aria-label": "문제 종류" },
      [["math", "수학 자동 문제", sel.size], ["sets", "내 문제 세트", setSel.length]].map(([v, t, n]) => h("button", { type: "button", class: "ss-quiz__grade", "aria-pressed": String(mode === v),
        onclick: () => { mode = v; if (v === "sets" && !sets.list) loadSets(); draw(); } }, t, n ? h("small", { text: ` ${n}` }) : null))) : null;
    if (mode === "sets") { el.replaceChildren(...[modes, setList(), foot()].filter(Boolean)); return; }
    const g = entryOf(grade);
    const tabs = h("div", { class: "ss-quiz__grades", role: "group", "aria-label": "학년" },
      gradeNums.map((n) => h("button", { type: "button", class: "ss-quiz__grade", "aria-pressed": String(n === grade),
        onclick: () => { grade = n; draw(); } }, `${n}학년`, count(n) ? h("small", { text: ` ${count(n)}` }) : null)));
    const pubs = entriesOf(grade);
    const pub = pubs.length > 1
      ? h("div", { class: "ss-quiz__pubs", role: "group", "aria-label": "교과서 또는 성취기준" }, h("span", { text: "기준" }),
        pubs.map((x) => h("button", { type: "button", class: "ss-quiz__pubbtn", "aria-pressed": String(x === g),
          "aria-label": x.pubName || "교육과정 성취기준",
          onclick: () => { pubOf[grade] = srcOf(x); store.set("pub", pubOf); draw(); } }, PUB_BUTTON[x.pub] || x.pubName || "성취기준")))
      : g?.pubName ? h("p", { class: "ss-quiz__pub", text: `교과서: ${g.pubName}` }) : null;
    const sems = (g?.sems || []).filter((s) => lessonsOfSem(g.key, s.sem).length);
    const list = h("div", { class: "ss-quiz__list" }, sems.map((s) => {
      const all = lessonsOfSem(g.key, s.sem), k = semKey(g, s);
      const isOpen = sems.length === 1 || semOpen.has(k);
      const on = all.filter((id) => sel.has(id)).length;
      const units = s.units.filter((u) => lessonsOfUnit(u.id).length).length;
      return h("section", { class: `ss-quiz__sem${isOpen ? " is-open" : ""}` },
        h("div", { class: "ss-quiz__unithead ss-quiz__semhead" },
          check(all, `${gradeLabel(g)} ${semLabel(s)} 전체`),
          sems.length === 1 ? h("span", { class: "ss-quiz__semname" }, semLabel(s), h("small", { text: `${units}${g.std ? "개" : "단원"}` }))
            : h("button", { type: "button", class: "ss-quiz__tog", "aria-expanded": String(isOpen),
              onclick: () => { isOpen ? semOpen.delete(k) : semOpen.add(k); draw(); } },
              semLabel(s), h("small", { text: on ? `${on}차시 고름 · ${units}${g.std ? "개" : "단원"}` : `${units}${g.std ? "개" : "단원"}` }))),
        isOpen ? s.units.map((u) => unit(u, g.std)) : null);
    }));
    el.replaceChildren(...[modes, tabs, pub, list, foot()].filter(Boolean));
  }
  function foot() {
    const p = current();
    const ex = p?.lessons || p?.kinds ? `예: ${kindsOf(p).slice(0, 4).map((k) => EX[k]).join(", ")}${p.sets ? " + 세트 문제(반반)" : ""}` : p?.sets ? "고른 세트에서 문제를 내요." : "고르기 전에는 문제를 낼 수 없어요.";
    return h("div", { class: "ss-quiz__foot", "aria-live": "polite" },
      notice ? h("small", { class: "ss-quiz__notice", text: notice }) : null,
      p ? h("b", { class: "ss-quiz__sum", text: packLabel(p) }) : h("b", { class: "ss-quiz__sum is-empty", text: sb ? "차시나 문제 세트를 하나 이상 골라 주세요" : "차시를 하나 이상 골라 주세요" }),
      h("small", { class: "ss-quiz__ex", text: ex }));
  }

  // ── 내 문제 세트(문제 꾸러미)
  async function loadSets() {
    sets.err = ""; sets.list = null; draw();
    try {
      const { listMySets } = await import("./quiz-sets.js");
      const { data: { user } } = await sb.auth.getUser();
      sets.list = await listMySets(sb, user?.id);
    } catch (e) { sets.err = e?.message || "세트를 불러오지 못했어요."; sets.list = null; }
    draw();
  }
  function setList() {
    if (sets.err) return h("div", { class: "ss-alert ss-alert--error ss-errbox", role: "alert" }, h("span", { class: "ss-errbox__text", text: sets.err }),
      h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "다시 시도", onclick: loadSets }));
    if (!sets.list) return h("div", { class: "ss-loading", role: "status" }, h("span", { class: "ss-spinner", "aria-hidden": "true" }), h("span", { text: "내 세트를 불러오는 중이에요" }));
    const link = h("a", { class: "ss-btn ss-btn--sm", href: "/sets.html", target: "_blank", rel: "noopener", text: "문제 꾸러미에서 만들기 ↗" });
    const known = new Set(sets.list.map((r) => r.id));
    const gone = setSel.filter((id) => !known.has(id));   // 지운 세트(꾸러미에는 남아 있음)
    if (!sets.list.length) return h("div", { class: "ss-quiz__list" }, h("div", { class: "ss-empty" }, h("b", { text: "아직 내 문제 세트가 없어요" }),
      h("span", { text: "포털 \"문제 꾸러미\"에서 직접 입력하거나 엑셀·표를 붙여 넣어 만들어요. 만든 뒤 [다시 읽기]를 눌러 주세요." })),
      h("div", { class: "ss-quiz__pubs" }, link, h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "다시 읽기", onclick: loadSets })));
    return h("div", { class: "ss-quiz__list" },
      h("div", { class: "ss-quiz__pubs" }, link, h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "다시 읽기", onclick: loadSets })),
      gone.length ? h("p", { class: "ss-quiz__notice", text: `지워진 세트 ${gone.length}개가 골라져 있어요(문제를 내지 않아요).` },
        h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "빼기", onclick: () => { setSel = setSel.filter((id) => known.has(id)); changed(); } })) : null,
      sets.list.map((r) => {
        const on = setSel.includes(r.id), name = r.title;
        const row = h("label", { class: "ss-quiz__lesson" },
          h("input", { type: "checkbox", checked: on, "aria-label": name, onchange: (e) => toggleSet(r.id, e.target.checked) }),
          h("span", { text: name }), h("small", { text: `${r.item_count}문제` }));
        return preview ? h("div", { class: "ss-quiz__lrow" }, row,
          h("button", { type: "button", class: "ss-quiz__eye", "aria-pressed": String(pv.set === r.id), "aria-label": `${name} 문제 미리 보기`, onclick: () => showSetPreview(r) }, "미리 보기")) : row;
      }));
  }
  function toggleSet(id, on) {
    notice = "";
    if (on && !setSel.includes(id)) {
      if (setSel.length >= MAX_SETS) { notice = `문제 세트는 ${MAX_SETS}개까지 고를 수 있어요.`; draw(); return; }
      setSel.push(id);
    } else if (!on) setSel = setSel.filter((x) => x !== id);
    changed();
  }

  function unit(u, std) {
    const ids = lessonsOfUnit(u.id);
    if (!ids.length) return null;
    const isOpen = open.has(u.id);
    const on = ids.filter((id) => sel.has(id)).length;
    return h("div", { class: `ss-quiz__unit${isOpen ? " is-open" : ""}` },
      h("div", { class: "ss-quiz__unithead" },
        check(ids, std ? `${u.no} ${u.name} 전체` : `${u.no}단원 ${u.name} 전체`),
        h("button", { type: "button", class: "ss-quiz__tog", "aria-expanded": String(isOpen),
          onclick: () => { isOpen ? open.delete(u.id) : open.add(u.id); draw(); } },
          std ? `${u.no} ${u.name}` : `${u.no}. ${u.name}`, h("small", { text: `${on ? `${on}/` : ""}${ids.length}${std ? "개" : "차시"}` })),
        u.checked ? null : h("span", { class: "ss-badge ss-quiz__draft", text: "초안", title: "운영 교사가 진도표로 아직 확인하지 않은 단원이에요" })),
      isOpen ? h("div", { class: "ss-quiz__lessons" }, ids.map((id) => {
        const l = LESSON[id].lesson;
        const name = std ? `${l.no} ${l.name}` : `${l.no}차시 ${l.name}`;
        const row = h("label", { class: "ss-quiz__lesson" }, check([id], name), h("span", { text: name }), h("small", { text: EX[l.kinds[0]] }));
        return preview ? h("div", { class: "ss-quiz__lrow" }, row,
          h("button", { type: "button", class: "ss-quiz__eye", "aria-pressed": String(pv.id === id), "aria-label": `${name} 문제 미리 보기`,
            onclick: () => showPreview(id) }, "미리 보기")) : row;
      })) : null);
  }

  const count = (n) => [...sel].filter((id) => realGrades(LESSON[id].grade).includes(n)).length;
  function changed() {
    if (sel.size || setSel.length) extra = null;
    draw();
    onChange?.(current());
  }

  // ── 문제 미리 보기(옆 창)
  const pv = { m: null, id: null, set: null, show: false };
  const lessonTitle = (id) => { const { unit: u, lesson: l, grade: g } = LESSON[id]; return g.std ? `${l.no} ${l.name}` : `${u.no}단원 ${l.no}차시 ${l.name}`; };
  const tableLessons = (id) => { const g = LESSON[id].grade; return g.sems.flatMap((s) => lessonsOfSem(g.key, s.sem)); };
  function cards(id) {
    const kinds = kindsOf({ lessons: [id] }), start = Math.floor(Math.random() * kinds.length);
    return Array.from({ length: 4 }, (_, i) => {   // 유형이 여럿이면 서로 다른 유형으로(계산·이야기·그림·객관식이 골고루)
      const q = makeQuestion({ v: 2, kinds: [kinds[(start + i) % kinds.length]] });
      const card = h("div", { class: "ss-quizpv__q" }, renderQuestion(h("div"), q));
      if (q.f === "choice") card.append(h("div", { class: "ss-quizpv__opts" }, q.c.map((c) => renderQuestion(h("span", { class: "ss-quizpv__opt" }), { s: c }))));
      const ans = renderQuestion(h("div", { class: "ss-quizpv__ans" }), { s: `정답 ${answerText(q, { rich: true })}${typeof q.u === "string" ? q.u : ""}` });
      ans.hidden = !pv.show;
      card.append(ans);
      return card;
    });
  }
  function fillPreview() {
    if (pv.set) return fillSetPreview();
    const id = pv.id, all = tableLessons(id), at = all.indexOf(id), m = pv.m;
    m.setTitle(`미리 보기 · ${lessonTitle(id)}`);
    const grid = h("div", { class: "ss-quizpv__cards" }, cards(id));
    const ansBtn = h("button", { type: "button", class: "ss-btn ss-btn--sm", "aria-pressed": String(pv.show), text: pv.show ? "정답 숨기기" : "정답 보기",
      onclick: () => { pv.show = !pv.show; ansBtn.setAttribute("aria-pressed", String(pv.show)); ansBtn.textContent = pv.show ? "정답 숨기기" : "정답 보기";
        grid.querySelectorAll(".ss-quizpv__ans").forEach((x) => { x.hidden = !pv.show; }); } });
    m.body.replaceChildren(h("div", { class: "ss-quizpv" },
      h("div", { class: "ss-quizpv__bar" }, ansBtn,
        h("button", { type: "button", class: "ss-btn ss-btn--sm", text: "다른 문제 보기", onclick: () => grid.replaceChildren(...cards(id)) })),
      grid));
    const picked = sel.has(id);
    m.foot.replaceChildren(
      h("button", { type: "button", class: "ss-btn ss-btn--sm", text: "‹ 이전 차시", disabled: at <= 0 || null, onclick: () => showPreview(all[at - 1]) }),
      h("button", { type: "button", class: "ss-btn ss-btn--sm", text: "다음 차시 ›", disabled: at >= all.length - 1 || null, onclick: () => showPreview(all[at + 1]) }),
      h("button", { type: "button", class: `ss-btn${picked ? "" : " ss-btn--main"}`, text: picked ? "고른 차시에서 빼기" : "이 차시 고르기",
        onclick: () => { toggle([id], !picked); fillPreview(); } }));
    m.foot.hidden = false;
  }
  function showPreview(id) {
    pv.id = id; pv.set = null;
    const { unit: u, grade: g } = LESSON[id];
    if (realGrades(g).includes(grade) && entryOf(grade) === g) { open.add(u.id); semOpen.add(semKey(g, LESSON[id].sem)); }   // 이전·다음으로 넘어가면 그 단원을 펼쳐 둠
    openPv();
    fillPreview();
    draw();
  }
  function openPv() {
    if (pv.m) return;
    pv.m = openDrawer({ title: "", wide: true, modeless: true, see: true, onClose: () => { pv.m = null; pv.id = null; pv.set = null; watch?.disconnect(); draw(); } });
    // 고르기 화면이 닫히면(설정 팝업을 닫는 등) 옆 창도 닫는다
    watch = new MutationObserver(() => { if (!el.isConnected) pv.m?.close(); });
    watch.observe(document.body, { childList: true, subtree: true });
  }
  // 세트 미리 보기: 세트 문제 중 4개(정답 숨김), 다른 문제 보기, 이 세트 고르기
  async function showSetPreview(r) {
    pv.set = r.id; pv.id = null; pv.setRow = r;
    openPv(); draw();
    const m = pv.m;
    m.setTitle(`미리 보기 · ${r.title}`);
    if (!sets.items[r.id]) {
      m.body.replaceChildren(h("div", { class: "ss-loading", role: "status" }, h("span", { class: "ss-spinner", "aria-hidden": "true" }), h("span", { text: "문제를 불러오는 중이에요" })));
      m.foot.hidden = true;
      try { const { loadItems } = await import("./quiz-sets.js"); sets.items[r.id] = await loadItems(sb, r.id); }
      catch (e) { if (pv.set === r.id) m.body.replaceChildren(h("div", { class: "ss-alert ss-alert--error", role: "alert", text: e?.message || "불러오지 못했어요." })); return; }
    }
    if (pv.set === r.id && pv.m === m) fillSetPreview();
  }
  function setCards(items) {
    const pick = [...items].sort(() => Math.random() - 0.5).slice(0, 4);
    return pick.map((it) => {
      const q = setQuestion(it);
      const card = h("div", { class: "ss-quizpv__q" }, h("div", { text: q.s }));
      if (q.f === "choice") card.append(h("div", { class: "ss-quizpv__opts" }, q.c.map((c) => h("span", { class: "ss-quizpv__opt", text: c }))));
      const ans = h("div", { class: "ss-quizpv__ans", text: `정답 ${q.f === "text" ? q.a.join(" 또는 ") : q.a}` });
      ans.hidden = !pv.show;
      card.append(ans);
      return card;
    });
  }
  function fillSetPreview() {
    const r = pv.setRow, items = sets.items[r.id] || [], m = pv.m;
    m.setTitle(`미리 보기 · ${r.title}`);
    if (!items.length) { m.body.replaceChildren(h("div", { class: "ss-empty" }, h("b", { text: "문제가 없는 세트예요" }))); m.foot.hidden = true; return; }
    const grid = h("div", { class: "ss-quizpv__cards" }, setCards(items));
    const ansBtn = h("button", { type: "button", class: "ss-btn ss-btn--sm", "aria-pressed": String(pv.show), text: pv.show ? "정답 숨기기" : "정답 보기",
      onclick: () => { pv.show = !pv.show; ansBtn.setAttribute("aria-pressed", String(pv.show)); ansBtn.textContent = pv.show ? "정답 숨기기" : "정답 보기";
        grid.querySelectorAll(".ss-quizpv__ans").forEach((x) => { x.hidden = !pv.show; }); } });
    m.body.replaceChildren(h("div", { class: "ss-quizpv" },
      h("div", { class: "ss-quizpv__bar" }, ansBtn, items.length > 4 ? h("button", { type: "button", class: "ss-btn ss-btn--sm", text: "다른 문제 보기", onclick: () => grid.replaceChildren(...setCards(items)) }) : null),
      grid));
    const picked = setSel.includes(r.id);
    m.foot.replaceChildren(h("button", { type: "button", class: `ss-btn${picked ? "" : " ss-btn--main"}`, text: picked ? "고른 세트에서 빼기" : "이 세트 고르기",
      onclick: () => { toggleSet(r.id, !picked); fillSetPreview(); } }));
    m.foot.hidden = false;
  }
  let watch = null;

  load(value);
  draw();
  return {
    el,
    get: current,
    set(pack) { load(pack); draw(); },
  };
}
