// 쌤허브 문제 만들기: 객관식(quiz-kinds-mc.js) 차시 연결(2026-12-18). quiz-curriculum-2.js 의 mergeMore 가 마지막에 applyMc 로 합친다.
//   MC_UNITS   새 단원(3-1 분수와 소수, 3-2 분수 — 숫자 답 문제가 없어 표에 없던 단원)
//   MC_LESSONS 있던 단원에 더할 차시(크기 비교·크기가 같은 분수·배수)
//   MC_KINDS   있던 차시에 더할 유형(어림·배수·약수·가능성·간단한 비·수의 범위·성취기준)
//   GEO_WITH   도형 그림 문제(quiz-kinds-geo.js): 글 문제 유형이 있는 차시마다 같은 내용의 그림 유형을 함께 넣는 규칙(2026-12-18)
//   (3-2 원, 6-2 공간과 입체 단원은 MC_UNITS 에 새로)
// 근거: 운영 교사가 준 진도표(천재 박만구·한대희, 아이스크림), 지학사 티솔루션 차시 목록. 차시 id 는 저장되므로 바꾸지 않는다.
// 서버 사본: supabase/functions/_shared/quiz-curriculum-mc.js (똑같아야 함)

const L = (id, no, name, kinds = []) => ({ id, no: String(no), name, kinds });
const R = (id, no) => L(id, no, "수학이랑 확인해요 (단원 섞어서)", []);   // 단원 확인: applyMc 가 단원 유형을 모두 모음
const U = (id, no, name, lessons) => ({ id, no, name, checked: true, lessons });

const FUNIT = ["mc.cmp.funit"], FSAME = ["mc.cmp.fsame"], DEC1 = ["mc.cmp.dec1"];
const KIND3 = ["mc.fr.kind"], CONV = ["mc.fr.toMixed", "mc.fr.toImp"], FCMP = ["mc.cmp.fmix", "mc.cmp.fsame"];
const BIG = ["mc.cmp.big"], DEC = ["mc.cmp.dec", "mc.max.dec"];
const EQ = ["mc.fr.equiv"], FDIFF = ["mc.cmp.fdiff"], FD = ["mc.cmp.fd"];
const CHANCE = ["mc.chance", "mc.chance.num"], RSIMPLE = ["mc.ratio.simple"];
const CIRC_R = ["g.circ.r"], CUBES = ["g.cubes"];

/** 표 열쇠(학년+출판사) → 학기 → 새 단원 */
export const MC_UNITS = {
  "3jh": {
    1: [U("jh31-6", 6, "분수와 소수", [L("jh31-6:unit", 5, "단위분수의 크기 비교", FUNIT), L("jh31-6:same", 6, "분모가 같은 분수의 크기 비교", FSAME), L("jh31-6:dec", 9, "소수의 크기 비교", DEC1), R("jh31-6:review", 12)])],
    2: [U("jh32-2", 2, "원", [L("jh32-2:r", "2~3", "원의 중심, 반지름, 지름", CIRC_R), R("jh32-2:review", 8)]), U("jh32-5", 5, "분수", [L("jh32-5:kind", 5, "진분수와 가분수", KIND3), L("jh32-5:mixed", 6, "대분수", [...KIND3, ...CONV]), L("jh32-5:cmp", 7, "분모가 같은 분수의 크기 비교", FCMP), R("jh32-5:review", 10)])],
  },
  "3cj": {
    1: [U("cj31-6", 6, "분수와 소수", [L("cj31-6:cmp", 6, "분수의 크기 비교", [...FUNIT, ...FSAME]), L("cj31-6:dec", 9, "소수의 크기 비교", DEC1), R("cj31-6:review", 12)])],
    2: [U("cj32-3", 3, "원", [L("cj32-3:r", 2, "원의 중심, 반지름, 지름", CIRC_R), R("cj32-3:review", 8)]), U("cj32-5", 5, "분수", [L("cj32-5:kind", 5, "진분수, 가분수", KIND3), L("cj32-5:mixed", 6, "대분수", [...KIND3, ...CONV]), L("cj32-5:cmp", 7, "분수의 크기 비교", FCMP), R("cj32-5:review", 10)])],
  },
  "3cj2": {
    1: [U("cj231-6", 6, "분수와 소수", [L("cj231-6:unit", "5~6", "단위분수의 크기 비교", FUNIT), L("cj231-6:same", 7, "분모가 같은 분수의 크기 비교", FSAME), L("cj231-6:dec", 10, "소수의 크기 비교", DEC1), R("cj231-6:review", 13)])],
    2: [U("cj232-3", 3, "원", [L("cj232-3:r", 2, "원 알아보기", CIRC_R), R("cj232-3:review", 8)]), U("cj232-4", 4, "분수", [L("cj232-4:kind", "5~6", "여러 가지 분수", KIND3), L("cj232-4:conv", 7, "대분수와 가분수를 바꾸어 나타내기", CONV), L("cj232-4:cmp", 8, "분모가 같은 분수의 크기 비교", FCMP), R("cj232-4:review", 11)])],
  },
  "3ic": {
    1: [U("ic31-6", 6, "분수와 소수", [L("ic31-6:same", 6, "분모가 같은 분수의 크기 비교", FSAME), L("ic31-6:unit", 7, "단위분수의 크기 비교", FUNIT), L("ic31-6:dec", 10, "소수의 크기 비교", DEC1), R("ic31-6:review", 13)])],
    2: [U("ic32-3", 3, "원", [L("ic32-3:r", "2~3", "원의 중심, 반지름, 지름", CIRC_R), R("ic32-3:review", 9)]), U("ic32-4", 4, "분수", [L("ic32-4:kind", 5, "진분수와 가분수", KIND3), L("ic32-4:mixed", 6, "대분수", [...KIND3, ...CONV]), L("ic32-4:cmp", 7, "분모가 같은 분수의 크기 비교", FCMP), R("ic32-4:review", 10)])],
  },
};

/** 글 문제 유형 → 함께 넣을 그림 유형 (그 유형이 있는 모든 차시·성취기준에) */
export const GEO_WITH = {
  "perim": ["g.rect.per", "g.reg.per"], "perim.reg": ["g.reg.per"], "perim.quad": ["g.rect.per"],
  "area.rect": ["g.rect.area"], "area.para": ["g.para.area"], "area.tri": ["g.tri.area"], "area.trap": ["g.trap.area"], "area.rhom": ["g.rhom.area"],
  "area.poly": ["g.para.area", "g.tri.area", "g.trap.area", "g.rhom.area"],
  "ang.add": ["g.ang.line"], "ang.t3": ["g.ang.tri"], "ang.q4": ["g.ang.quad"], "ang.tri": ["g.ang.tri", "g.ang.quad"],
  "circ.c": ["g.circ.c"], "circ.a": ["g.circ.a"], "surface": ["g.box.surf"], "volume": ["g.box.vol"],
};

/** 6-2 공간과 입체(쌓기나무 개수) — 표 열쇠 → 단원 */
const CUBE_UNITS = {
  "6jh": U("jh62-3", 3, "공간과 입체", [L("jh62-3:count", "5~7", "쌓은 모양과 쌓기나무의 개수", CUBES), R("jh62-3:review", 10)]),
  "6cj": U("cj62-2", 2, "공간과 입체", [L("cj62-2:count", "4~7", "쌓은 모양과 쌓기나무의 개수", CUBES), R("cj62-2:review", 11)]),
  "6cj2": U("cj262-3", 3, "공간과 입체", [L("cj262-3:count", "4~8", "쌓기나무의 개수", CUBES), R("cj262-3:review", 12)]),
  "6ic": U("ic62-3", 3, "공간과 입체", [L("ic62-3:count", "3~6", "만든 모양과 쌓기나무의 개수", CUBES), R("ic62-3:review", 10)]),
};
for (const [key, u] of Object.entries(CUBE_UNITS)) ((MC_UNITS[key] ||= {})[2] ||= []).push(u);

/** 단원 id → 더할 차시 */
export const MC_LESSONS = {
  // 4-1 큰 수: 수의 크기 비교
  "jh41-1": [L("jh41-1:cmp", 7, "수의 크기 비교", BIG)],
  "cj41-2": [L("cj41-2:cmp", 8, "수의 크기 비교", BIG)],
  "cj241-1": [L("cj241-1:cmp", 8, "수의 크기 비교", BIG)],
  "ic41-1": [L("ic41-1:cmp", 8, "수의 크기 비교", BIG)],
  // 4-2 소수의 덧셈과 뺄셈: 소수의 크기 비교
  "jh42-3": [L("jh42-3:cmp", 4, "소수의 크기 비교", DEC)],
  "cj42-4": [L("cj42-4:cmp", 4, "소수의 크기 비교", DEC)],
  "cj242-3": [L("cj242-3:cmp", 6, "소수의 크기 비교", DEC)],
  "ic42-3": [L("ic42-3:cmp", 6, "소수의 크기 비교", DEC)],
  // 5-1 약분과 통분: 크기가 같은 분수, 분수의 크기 비교, 분수와 소수의 크기 비교
  ...Object.fromEntries(["cj51-4", "ic51-4", "jh51-4", "cj251-4"].map((u) => [u, [
    L(`${u}:eq`, "2~3", "크기가 같은 분수", EQ), L(`${u}:cmp`, 6, "분수의 크기 비교", FDIFF), L(`${u}:fd`, 7, "분수와 소수의 크기 비교", FD)]])),
  // 5-1 약수와 배수(한대희): 배수
  "cj251-2": [L("cj251-2:mul", 3, "배수", ["mc.mult"])],
};

/** 차시 id → 더할 유형 */
export const MC_KINDS = {
  // 어림셈 차시
  "jh31-1:est": ["mc.est.as"], "cj31-2:est": ["mc.est.as"],
  "jh31-4:est": ["mc.est.mul"], "jh32-1:est": ["mc.est.mul"], "ic32-1:est": ["mc.est.mul"], "ic41-3:est": ["mc.est.mul"],
  // 배수·약수
  "cj51-2:mul": ["mc.mult"], "ic51-2:mul": ["mc.mult"], "jh51-2:div": ["mc.mult", "mc.factor"],
  "cj51-2:div": ["mc.factor"], "ic51-2:div": ["mc.factor"], "cj251-2:div": ["mc.factor"],
  // 수의 범위(활용 차시)
  "cj52-1:range": ["mc.range"], "ic52-1:range": ["mc.range"], "jh52-1:use": ["mc.range"], "cj252-1:range": ["mc.range"],
  // 가능성
  "cj52-6:chance": CHANCE, "ic52-6:chance": CHANCE, "jh52-6:chance": CHANCE, "cj252-6:chance": CHANCE,
  // 간단한 자연수의 비
  "cj62-4:simple": RSIMPLE, "ic62-4:simple": RSIMPLE, "jh62-4:simple": RSIMPLE, "cj262-4:simple": RSIMPLE,
  // 성취기준
  "4수01-02": BIG, "4수01-08": ["mc.est.as", "mc.est.mul"], "4수01-10": [...KIND3, ...CONV], "4수01-11": [...FUNIT, ...FSAME, "mc.cmp.fmix"],
  "4수01-12": DEC1, "4수01-14": DEC,
  "6수01-02": ["mc.range"], "6수01-04": ["mc.factor"], "6수01-05": ["mc.mult"], "6수01-06": EQ, "6수01-07": FDIFF, "6수01-12": FD,
  "6수02-04": RSIMPLE, "6수04-04": ["mc.chance"], "6수04-05": ["mc.chance.num"],
  // 도형 그림(성취기준): 원의 반지름·지름, 쌓기나무
  "4수03-06": CIRC_R, "6수03-09": CUBES,
};

const byNo = (a, b) => parseInt(a.no, 10) - parseInt(b.no, 10);
const isReview = (l) => l.id.endsWith(":review");

/** 표에 객관식 단원·차시·유형을 합친 새 배열. 바뀐 단원의 "확인" 차시는 단원 유형을 다시 모은다 */
export function applyMc(tables) {
  const keyOf = (g) => (g.pub ? `${g.grade}${g.pub}` : String(g.grade));
  const seen = new Set();
  const out = tables.map((g) => {
    const addU = MC_UNITS[keyOf(g)] || {};
    const sems = g.sems.map((s) => {
      const units = [...s.units, ...(addU[s.sem] || [])].map((u) => {
        const more = MC_LESSONS[u.id] || [];
        let changed = more.length > 0 || (addU[s.sem] || []).includes(u);
        if (more.length) seen.add(u.id);
        let lessons = [...u.lessons, ...more].map((l) => {
          const k = MC_KINDS[l.id], geo = l.kinds.flatMap((x) => GEO_WITH[x] || []);
          if (!k && !geo.length) return l;
          if (k) seen.add(l.id);
          changed = true;
          return { ...l, kinds: [...new Set([...l.kinds, ...(k || []), ...geo])] };
        });
        if (!changed) return u;
        const body = lessons.filter((l) => !isReview(l)), rv = lessons.filter(isReview);
        if (more.length) body.sort(byNo);
        const all = [...new Set(body.flatMap((l) => l.kinds))];
        lessons = [...body, ...rv.map((l) => ({ ...l, kinds: all }))];
        return { ...u, lessons };
      });
      if (addU[s.sem]) units.sort(byNo);
      return { ...s, units };
    });
    for (const sem of Object.keys(addU).map(Number)) if (!sems.some((s) => s.sem === sem)) throw new Error(`${keyOf(g)} 에 ${sem}학기가 없음`);
    return { ...g, sems };
  });
  const missing = [...Object.keys(MC_LESSONS), ...Object.keys(MC_KINDS)].filter((id) => !seen.has(id));
  if (missing.length) throw new Error(`객관식 연결: 표에 없는 id ${missing.join(", ")}`);
  return out;
}
