// 쌤허브 문제 만들기: 교사 화면의 "문제 범위" 고르기 조각(학년 → 학기 → 단원 → 차시). 게임 앱의 설정 패널 안에 넣는다.
//   import { mountQuizPicker } from "/shared/quiz-picker.js";
//   const picker = mountQuizPicker({ root: "#quiz", value: saved.pack, onChange: (pack) => { saved.pack = pack; } });
//   picker.get()  → 지금 꾸러미(아무것도 안 골랐으면 null — 앱은 저장·시작 단추를 막는다)
//   picker.set(pack)  → 바깥에서 값 바꾸기
// 1~2학년은 학기 → 단원 → 차시, 3~6학년(성취기준)은 영역 → 소제목 → 성취기준으로 같은 틀에 보인다.
// 학년 단추는 1~6학년. 3~6학년은 그 아래에서 교과서(출판사)나 "교육과정 성취기준"을 고른다(학년마다 이 기기에 기억).
// 학년 단추로 학년을 바꿔도 고른 것은 남는다(1학년 + 2학년 함께). 학기·단원 체크 상자로 한꺼번에 고르고, 단원 이름을 누르면 차시가 펼쳐진다.
// 숫자로 답하는 문제가 없는 차시는 나오지 않는다. 아래 한 줄 요약은 packLabel 과 같다.
// 옛 꾸러미나 유형만 있는 꾸러미(kinds)는 요약에만 보이고, 교사가 차시를 고르면 차시 꾸러미로 바뀐다.
// 단원·차시 표가 코드 안에 있어 불러오는 중·오류 상태는 없다. 빈 상태는 "차시를 하나 이상 골라 주세요".
// 문제 미리 보기(2026-12-18, 운영 교사 확인): 차시마다 "미리 보기" 단추 → 오른쪽 옆 창(넓게, 바탕 반투명, 뒤 화면을 그대로 누름)에
// 그 차시 문제 4개. 정답은 숨김(정답 보기), 다른 문제 보기, 이전·다음 차시, 이 차시 고르기. 옆 창을 띄운 채 다른 차시 미리 보기를 누르면
// 문제만 바뀐다. 끄려면 { preview: false }.
import { h } from "./ui.js";
import { ensureDesignCss } from "./design.js";
import { local } from "./local.js";
import { openDrawer } from "./dialog.js";
import { renderQuestion } from "./quiz-answer.js";
import { CURRICULUM, KINDS, LESSON, PUB_BUTTON, gradeLabel, kindsOf, lessonsOfSem, lessonsOfUnit, makeQuestion, normPack, packLabel, semLabel } from "./quiz.js";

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
 */
export function mountQuizPicker({ root, value = null, onChange, grades, oneGrade = false, preview = true } = {}) {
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
  let extra = null;   // 차시가 아닌 꾸러미(옛 형식·유형만)
  let grade = gradeNums[0];
  const open = new Set();
  let notice = "";   // oneGrade 로 풀었을 때 한 번 보이는 안내
  /** 표 이름: "2학년", "5학년 천재", "5~6 성취기준" */
  const tableName = (g) => (g.std ? gradeLabel(g) : `${g.grade}학년${g.pubShort ? ` ${g.pubShort}` : ""}`);
  /** 지금 학년의 표(교과서가 여럿이면 고른 출판사, 없으면 첫 출판사) */
  const entriesOf = (n) => shown.filter((g) => realGrades(g).includes(n));
  const entryOf = (n) => { const es = entriesOf(n); return es.find((g) => srcOf(g) === pubOf[n]) || es[0]; };

  function load(pack) {
    const p = normPack(pack);
    sel = new Set(p?.lessons || []);
    extra = p && !p.lessons ? p : null;
    if (sel.size) { const g0 = LESSON[[...sel][0]].grade; grade = realGrades(g0)[0]; pubOf[grade] = srcOf(g0); }
    for (const id of sel) open.add(LESSON[id].unit.id);
  }
  const current = () => (sel.size ? normPack({ lessons: [...sel] }) : extra);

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
    const list = h("div", { class: "ss-quiz__list" }, (g?.sems || []).map((s) => {
      const all = lessonsOfSem(g.key, s.sem);
      if (!all.length) return null;
      return h("section", { class: "ss-quiz__sem" },
        h("label", { class: "ss-quiz__semhead" }, check(all, `${gradeLabel(g)} ${semLabel(s)} 전체`), `${semLabel(s)} 전체`),
        s.units.map((u) => unit(u, g.std)));
    }));
    const p = current();
    const sum = h("div", { class: "ss-quiz__foot", "aria-live": "polite" },
      notice ? h("small", { class: "ss-quiz__notice", text: notice }) : null,
      p ? h("b", { class: "ss-quiz__sum", text: packLabel(p) }) : h("b", { class: "ss-quiz__sum is-empty", text: "차시를 하나 이상 골라 주세요" }),
      h("small", { class: "ss-quiz__ex", text: p ? `예: ${kindsOf(p).slice(0, 4).map((k) => EX[k]).join(", ")}` : "고르기 전에는 문제를 낼 수 없어요." }));
    el.replaceChildren(...[tabs, pub, list, sum].filter(Boolean));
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
    if (sel.size) extra = null;
    draw();
    onChange?.(current());
  }

  // ── 문제 미리 보기(옆 창)
  const pv = { m: null, id: null, show: false };
  const lessonTitle = (id) => { const { unit: u, lesson: l, grade: g } = LESSON[id]; return g.std ? `${l.no} ${l.name}` : `${u.no}단원 ${l.no}차시 ${l.name}`; };
  const tableLessons = (id) => { const g = LESSON[id].grade; return g.sems.flatMap((s) => lessonsOfSem(g.key, s.sem)); };
  /** 정답 글자(분수는 [n/d] — renderQuestion 이 쌓아 그림) */
  function answerText(q) {
    const a = q.a, u = typeof q.u === "string" ? q.u : "";
    if (q.f === "frac") { const [n, d] = a; if (d === 1) return `${n}`; const w = Math.floor(n / d), r = n % d; return `[${n}/${d}]${w && r ? ` = [${w} ${r}/${d}]` : ""}`; }
    if (q.f === "two") return `${a[0]}${q.u?.[0] || ""} ${a[1]}${q.u?.[1] || ""}`;
    return `${a}${u}`;
  }
  function cards(id) {
    const kinds = kindsOf({ lessons: [id] }), start = Math.floor(Math.random() * kinds.length);
    return Array.from({ length: 4 }, (_, i) => {   // 유형이 여럿이면 서로 다른 유형으로(계산·이야기·그림·객관식이 골고루)
      const q = makeQuestion({ v: 2, kinds: [kinds[(start + i) % kinds.length]] });
      const card = h("div", { class: "ss-quizpv__q" }, renderQuestion(h("div"), q));
      if (q.f === "choice") card.append(h("div", { class: "ss-quizpv__opts" }, q.c.map((c) => renderQuestion(h("span", { class: "ss-quizpv__opt" }), { s: c }))));
      const ans = renderQuestion(h("div", { class: "ss-quizpv__ans" }), { s: `정답 ${answerText(q)}` });
      ans.hidden = !pv.show;
      card.append(ans);
      return card;
    });
  }
  function fillPreview() {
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
    pv.id = id;
    const { unit: u, grade: g } = LESSON[id];
    if (realGrades(g).includes(grade) && entryOf(grade) === g) open.add(u.id);   // 이전·다음으로 넘어가면 그 단원을 펼쳐 둠
    if (!pv.m) {
      pv.m = openDrawer({ title: "", wide: true, modeless: true, see: true, onClose: () => { pv.m = null; pv.id = null; watch?.disconnect(); draw(); } });
      // 고르기 화면이 닫히면(설정 팝업을 닫는 등) 옆 창도 닫는다
      watch = new MutationObserver(() => { if (!el.isConnected) pv.m?.close(); });
      watch.observe(document.body, { childList: true, subtree: true });
    }
    fillPreview();
    draw();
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
