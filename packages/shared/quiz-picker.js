// 쌤허브 문제 만들기: 교사 화면의 "문제 범위" 고르기 조각(학년 → 학기 → 단원 → 차시). 게임 앱의 설정 패널 안에 넣는다.
//   import { mountQuizPicker } from "/shared/quiz-picker.js";
//   const picker = mountQuizPicker({ root: "#quiz", value: saved.pack, onChange: (pack) => { saved.pack = pack; } });
//   picker.get()  → 지금 꾸러미(아무것도 안 골랐으면 null — 앱은 저장·시작 단추를 막는다)
//   picker.set(pack)  → 바깥에서 값 바꾸기
// 1~2학년은 학기 → 단원 → 차시, 3~6학년(성취기준)은 영역 → 소제목 → 성취기준으로 같은 틀에 보인다.
// 교과서가 여럿인 학년(5·6학년: 천재·아이스크림)은 학년 단추 아래에서 출판사를 고른다(학년마다 이 기기에 기억).
// 학년 단추로 학년을 바꿔도 고른 것은 남는다(1학년 + 2학년 함께). 학기·단원 체크 상자로 한꺼번에 고르고, 단원 이름을 누르면 차시가 펼쳐진다.
// 숫자로 답하는 문제가 없는 차시는 나오지 않는다. 아래 한 줄 요약은 packLabel 과 같다.
// 옛 꾸러미나 유형만 있는 꾸러미(kinds)는 요약에만 보이고, 교사가 차시를 고르면 차시 꾸러미로 바뀐다.
// 단원·차시 표가 코드 안에 있어 불러오는 중·오류 상태는 없다. 빈 상태는 "차시를 하나 이상 골라 주세요".
import { h } from "./ui.js";
import { ensureDesignCss } from "./design.js";
import { local } from "./local.js";
import { CURRICULUM, KINDS, LESSON, gradeLabel, kindsOf, lessonsOfSem, lessonsOfUnit, normPack, packLabel, semLabel } from "./quiz.js";

const EX = Object.fromEntries(KINDS.map((k) => [k.id, k.ex]));

/**
 * @param {object} o
 * @param {string|Element} o.root  그릴 곳
 * @param {object} [o.value]       처음 꾸러미(저장된 값). 없으면 아무것도 안 고른 상태
 * @param {(pack: object|null) => void} [o.onChange]
 * @param {number[]} [o.grades]    보여 줄 학년(기본: 표에 있는 학년 모두)
 */
export function mountQuizPicker({ root, value = null, onChange, grades } = {}) {
  ensureDesignCss();
  const host = typeof root === "string" ? document.querySelector(root) : root;
  if (!host) throw new Error("mountQuizPicker: root 를 찾지 못했어요.");
  const shown = CURRICULUM.filter((g) => !grades || grades.includes(g.grade));
  const gradeNums = [...new Set(shown.map((g) => g.grade))];
  const store = local("quiz");                       // 학년마다 고른 출판사 기억(이 기기만)
  const pubOf = { ...(store.get("pub", {}) || {}) };
  let sel = new Set();
  let extra = null;   // 차시가 아닌 꾸러미(옛 형식·유형만)
  let grade = gradeNums[0];
  const open = new Set();
  /** 지금 학년의 표(교과서가 여럿이면 고른 출판사, 없으면 첫 출판사) */
  const entriesOf = (n) => shown.filter((g) => g.grade === n);
  const entryOf = (n) => { const es = entriesOf(n); return es.find((g) => g.pub === pubOf[n]) || es[0]; };

  function load(pack) {
    const p = normPack(pack);
    sel = new Set(p?.lessons || []);
    extra = p && !p.lessons ? p : null;
    if (sel.size) { const g0 = LESSON[[...sel][0]].grade; grade = g0.grade; if (g0.pub) pubOf[g0.grade] = g0.pub; }
    for (const id of sel) open.add(LESSON[id].unit.id);
  }
  const current = () => (sel.size ? normPack({ lessons: [...sel] }) : extra);

  const el = h("div", { class: "ss-quiz" });
  host.replaceChildren(el);

  function check(ids, label) {
    const on = ids.filter((id) => sel.has(id)).length;
    const box = h("input", { type: "checkbox", "aria-label": label, checked: ids.length > 0 && on === ids.length,
      onchange: (e) => { ids.forEach((id) => (e.target.checked ? sel.add(id) : sel.delete(id))); changed(); } });
    box.indeterminate = on > 0 && on < ids.length;
    return box;
  }

  function draw() {
    const g = entryOf(grade);
    const tabs = h("div", { class: "ss-quiz__grades", role: "group", "aria-label": "학년" },
      gradeNums.map((n) => h("button", { type: "button", class: "ss-quiz__grade", "aria-pressed": String(n === grade),
        onclick: () => { grade = n; draw(); } }, gradeLabel(entryOf(n)), count(n) ? h("small", { text: ` ${count(n)}` }) : null)));
    const pubs = entriesOf(grade).filter((x) => x.pub);
    const pub = pubs.length > 1
      ? h("div", { class: "ss-quiz__pubs", role: "group", "aria-label": "교과서" }, h("span", { text: "교과서" }),
        pubs.map((x) => h("button", { type: "button", class: "ss-quiz__pubbtn", "aria-pressed": String(x === g),
          onclick: () => { pubOf[grade] = x.pub; store.set("pub", pubOf); draw(); } }, x.pubName)))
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
        return h("label", { class: "ss-quiz__lesson" }, check([id], name),
          h("span", { text: name }), h("small", { text: EX[l.kinds[0]] }));
      })) : null);
  }

  const count = (n) => [...sel].filter((id) => LESSON[id].grade.grade === n).length;
  function changed() {
    if (sel.size) extra = null;
    draw();
    onChange?.(current());
  }

  load(value);
  draw();
  return {
    el,
    get: current,
    set(pack) { load(pack); draw(); },
  };
}
