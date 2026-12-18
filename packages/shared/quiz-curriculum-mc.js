// 쌤허브 문제 만들기: 객관식(quiz-kinds-mc.js) 차시 연결(2026-12-18). quiz-curriculum-2.js 의 mergeMore 가 마지막에 applyMc 로 합친다.
//   MC_UNITS   새 단원(3-1 분수와 소수, 3-2 분수 — 숫자 답 문제가 없어 표에 없던 단원)
//   MC_LESSONS 있던 단원에 더할 차시(크기 비교·크기가 같은 분수·배수)
//   MC_KINDS   있던 차시에 더할 유형(어림·배수·약수·가능성·간단한 비·수의 범위·성취기준)
//   WORD_WITH  이야기 문제(quiz-kinds-word.js): 계산 유형 → 이야기 유형. 교과서 단원은 "문제 해결·활용" 차시와 단원 확인 차시에만, 성취기준은 그 계산이 있는 곳에
//   GEO_WITH   도형 그림 문제(quiz-kinds-geo.js): 글 문제 유형이 있는 차시마다 같은 내용의 그림 유형을 함께 넣는 규칙(2026-12-18)
//   (3-2 원·그림그래프, 6-1 각기둥과 각뿔, 6-2 공간과 입체·원기둥 단원은 MC_UNITS 에 새로)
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

/** 그래프 읽기·합동과 대칭 단원(도형 더하기, 2026-12-18) — [표 열쇠, 학기, 단원] */
const BAR = ["g.bar"], LINEG = ["g.lineg"], CONG = ["g.cong"], SYM = ["g.sym"];
const PIC = ["g.pic"], PCOUNT = ["solid.count"], PNET = ["g.pnet"], CNET = ["g.cnet"];
const NET = ["g.net"], RATIO = ["g.band", "g.pie"], VIEW = ["g.view"], PSYM = ["g.psym"];
for (const [key, sem, u] of [
  ["4jh", 1, U("jh41-5", 5, "막대그래프", [L("jh41-5:read", "2~3", "막대그래프 알아보기·살펴보기", BAR), L("jh41-5:use", 7, "막대그래프 활용하기", BAR), R("jh41-5:review", 10)])],
  ["4cj", 1, U("cj41-6", 6, "막대그래프", [L("cj41-6:read", "2~3", "막대그래프, 막대그래프를 통해 알아보기", BAR), R("cj41-6:review", 9)])],
  ["4cj2", 1, U("cj241-5", 5, "자료와 막대그래프", [L("cj241-5:read", 2, "막대그래프 알아보기", BAR), L("cj241-5:read2", 4, "막대그래프로 자료 해석하기", BAR), R("cj241-5:review", 9)])],
  ["4ic", 1, U("ic41-5", 5, "막대그래프", [L("ic41-5:read", "2~3", "막대그래프 알아보기·내용 알아보기", BAR), L("ic41-5:use", 7, "막대그래프를 생활에 활용하기", BAR), R("ic41-5:review", 10)])],
  ["4jh", 2, U("jh42-5", 5, "꺾은선그래프", [L("jh42-5:read", "2~3", "꺾은선그래프 알아보기·살펴보기", LINEG), L("jh42-5:use", 7, "꺾은선그래프 활용하기", LINEG), R("jh42-5:review", 10)])],
  ["4cj", 2, U("cj42-6", 6, "꺾은선그래프", [L("cj42-6:read", "2~3", "꺾은선그래프 알아보기", LINEG), R("cj42-6:review", 9)])],
  ["4cj2", 2, U("cj242-5", 5, "자료와 꺾은선 그래프", [L("cj242-5:read", 2, "꺾은선그래프 알아보기", LINEG), L("cj242-5:read2", 4, "꺾은선그래프로 자료 해석하기", LINEG), R("cj242-5:review", 10)])],
  ["4ic", 2, U("ic42-5", 5, "꺾은선그래프", [L("ic42-5:read", "2~3", "꺾은선그래프 알아보기·내용 알아보기", LINEG), L("ic42-5:use", 7, "꺾은선그래프를 생활에 활용하기", LINEG), R("ic42-5:review", 10)])],
  ["5jh", 2, U("jh52-3", 3, "합동과 대칭", [L("jh52-3:cong", "2~3", "도형의 합동, 합동인 도형의 성질", CONG), L("jh52-3:sym", "4~5", "선대칭도형과 그 성질", SYM), R("jh52-3:review", 10)])],
  ["5cj", 2, U("cj52-3", 3, "합동과 대칭", [L("cj52-3:cong", "2~3", "합동, 서로 합동인 두 도형의 성질", CONG), L("cj52-3:sym", "4~5", "선대칭도형과 그 성질", SYM), R("cj52-3:review", 12)])],
  ["5cj2", 2, U("cj252-3", 3, "합동과 대칭", [L("cj252-3:cong", "2~3", "도형의 합동, 합동인 도형의 성질", CONG), L("cj252-3:sym", "4~5", "선대칭도형과 그 성질", SYM), R("cj252-3:review", 10)])],
  ["5ic", 2, U("ic52-3", 3, "합동과 대칭", [L("ic52-3:cong", "2~3", "도형의 합동, 합동인 도형의 성질", CONG), L("ic52-3:sym", "4~6", "선대칭도형과 그 성질", SYM), R("ic52-3:review", 12)])],
  // 5-2 직육면체(전개도), 6-1 띠그래프와 원그래프(도형 나머지, 2026-12-18)
  ["5jh", 2, U("jh52-5", 5, "직육면체", [L("jh52-5:net", "5~6", "정육면체·직육면체의 전개도", NET), R("jh52-5:review", 9)])],
  ["5cj", 2, U("cj52-5", 5, "직육면체", [L("cj52-5:net", "6~7", "정육면체·직육면체의 전개도", NET), R("cj52-5:review", 10)])],
  ["5cj2", 2, U("cj252-5", 5, "직육면체", [L("cj252-5:net", "6~7", "정육면체·직육면체의 전개도", NET), R("cj252-5:review", 10)])],
  ["5ic", 2, U("ic52-5", 5, "직육면체", [L("ic52-5:net", "5~6", "정육면체·직육면체의 전개도", NET), R("ic52-5:review", 9)])],
  ["6jh", 1, U("jh61-5", 5, "띠그래프와 원그래프", [L("jh61-5:read", "2~3", "띠그래프와 원그래프 알아보기·살펴보기", RATIO), L("jh61-5:use", 7, "목적에 맞는 그래프", RATIO), R("jh61-5:review", 10)])],
  ["6cj", 1, U("cj61-6", 6, "여러 가지 그래프", [L("cj61-6:read", 2, "띠그래프와 원그래프 알아보기", RATIO), L("cj61-6:read2", 4, "띠그래프와 원그래프 해석하기", RATIO), R("cj61-6:review", 12)])],
  ["6cj2", 1, U("cj261-5", 5, "자료와 여러 가지 그래프", [L("cj261-5:read", 2, "띠그래프와 원그래프 알아보기", RATIO), L("cj261-5:read2", "5~6", "띠그래프와 원그래프로 자료 해석하기", RATIO), R("cj261-5:review", 12)])],
  ["6ic", 1, U("ic61-5", 5, "여러 가지 그래프", [L("ic61-5:read", 2, "띠그래프와 원그래프 알아보기", RATIO), L("ic61-5:read2", 6, "띠그래프와 원그래프 해석하기", RATIO), L("ic61-5:use", 7, "여러 가지 그래프 활용하기", RATIO), R("ic61-5:review", 11)])],
  // 3-2 그림그래프, 6-1 각기둥과 각뿔, 6-2 원기둥·원뿔·구(남은 수학, 2026-12-18)
  ["3jh", 2, U("jh32-6", 6, "그림그래프", [L("jh32-6:read", "2~3", "그림그래프 알아보기·살펴보기", PIC), L("jh32-6:use", 6, "그림그래프 활용하기", PIC), R("jh32-6:review", 9)])],
  ["3cj", 2, U("cj32-6", 6, "그림그래프", [L("cj32-6:read", "2~3", "그림그래프, 그림그래프를 통해 알아보기", PIC), R("cj32-6:review", 8)])],
  ["3cj2", 2, U("cj232-6", 6, "자료와 그림그래프", [L("cj232-6:read", 3, "그림그래프 알아보기", PIC), L("cj232-6:read2", 5, "그림그래프로 자료 해석하기", PIC), R("cj232-6:review", 9)])],
  ["3ic", 2, U("ic32-6", 6, "그림그래프", [L("ic32-6:read", "2~3", "그림그래프 알아보기·내용 알아보기", PIC), R("ic32-6:review", 8)])],
  ["6jh", 1, U("jh61-2", 2, "각기둥과 각뿔", [L("jh61-2:prism", "2~4", "각기둥 알아보기", PCOUNT), L("jh61-2:net", "5~6", "각기둥의 전개도", PNET), L("jh61-2:pyr", "7~8", "각뿔 알아보기", PCOUNT), R("jh61-2:review", 11)])],
  ["6cj", 1, U("cj61-2", 2, "각기둥과 각뿔", [L("cj61-2:prism", 3, "각기둥의 이름과 구성 요소", PCOUNT), L("cj61-2:net", "4~5", "각기둥의 전개도", PNET), L("cj61-2:pyr", 7, "각뿔의 이름과 구성 요소", PCOUNT), R("cj61-2:review", 10)])],
  ["6cj2", 1, U("cj261-2", 2, "각기둥과 각뿔", [L("cj261-2:prism", "2~4", "각기둥 알아보기", PCOUNT), L("cj261-2:net", "5~6", "각기둥의 전개도", PNET), L("cj261-2:pyr", "7~8", "각뿔 알아보기", PCOUNT), R("cj261-2:review", 12)])],
  ["6ic", 1, U("ic61-2", 2, "각기둥과 각뿔", [L("ic61-2:prism", "2~4", "각기둥 알아보기", PCOUNT), L("ic61-2:net", "5~6", "각기둥의 전개도", PNET), L("ic61-2:pyr", "7~8", "각뿔 알아보기", PCOUNT), L("ic61-2:play", 10, "구성 요소의 수를 더하고 빼기", PCOUNT), R("ic61-2:review", 11)])],
  ["6jh", 2, U("jh62-6", 6, "원기둥, 원뿔, 구", [L("jh62-6:net", 3, "원기둥의 전개도", CNET), R("jh62-6:review", 9)])],
  ["6cj", 2, U("cj62-6", 6, "원기둥, 원뿔, 구", [L("cj62-6:net", "3~4", "원기둥의 전개도", CNET), R("cj62-6:review", 9)])],
  ["6cj2", 2, U("cj262-6", 6, "원기둥, 원뿔, 구", [L("cj262-6:net", "3~4", "원기둥의 전개도", CNET), R("cj262-6:review", 9)])],
  ["6ic", 2, U("ic62-6", 6, "원기둥, 원뿔, 구", [L("ic62-6:net", "3~4", "원기둥의 전개도", CNET), R("ic62-6:review", 10)])],
]) ((MC_UNITS[key] ||= {})[sem] ||= []).push(u);

/** 계산 유형 → 이야기 문제 유형 */
const W = (ids, w) => Object.fromEntries(ids.map((id) => [id, w]));
export const WORD_WITH = {
  ...W(["add.2d1d.carry", "add.2d2d.carry", "add.2d2d.carry2"], ["w.add2"]),
  ...W(["sub.tens1d", "sub.2d1d.borrow", "sub.tens2d", "sub.2d2d.borrow"], ["w.sub2"]),
  ...W(["add3.c0", "add3.c1", "add3.c2"], ["w.add3"]), ...W(["sub3.b0", "sub3.b1", "sub3.b2"], ["w.sub3"]),
  ...W(["mul.t1", "mul.21", "mul.21.n0", "mul.21.ct", "mul.21.co", "mul.21.c2"], ["w.mul21"]),
  ...W(["mul.31", "mul.31.c0", "mul.31.c1", "mul.31.c2"], ["w.mul31"]),
  ...W(["mul.1x2", "mul.2x10", "mul.22"], ["w.mul22"]), ...W(["mul.3x10", "mul.3x2", "mul.32"], ["w.mul32"]),
  ...W(["div.basic"], ["w.div"]),
  ...W(["div.t1", "div.t1.n", "div.t1.c", "div.21", "div.21.n", "div.21.c", "div.31e", "div.31"], ["w.div1"]),
  ...W(["div.21r", "div.21r.n", "div.21r.c", "div.31r"], ["w.divr"]),
  ...W(["div.t", "div.22", "div.22.q1", "div.22.q2e", "div.22.q2r", "div.2by2", "div.3by2"], ["w.div2"]),
  ...W(["mix.as", "mix.md", "mix.asm", "mix.asd", "mix.all"], ["w.mix"]),
  ...W(["fr.add.same", "fr.sub.same", "fr.add.msame", "fr.sub.msame", "fr.sub.whole", "fr.sub.one", "fr.add.same.lt1", "fr.add.same.gt1", "fr.sub.msame.nb", "fr.sub.msame.b"], ["w.fr.same"]),
  ...W(["fr.add.diff", "fr.sub.diff", "fr.add.mdiff", "fr.sub.mdiff", "fr.add.diff.lt1", "fr.add.diff.gt1", "fr.sub.mdiff.nb", "fr.sub.mdiff.b"], ["w.fr.diff"]),
  ...W(["fr.mul.fn", "fr.mul.nf", "fr.mul.mn", "fr.mul.nm", "fr.mul.ff", "fr.mul.mixed", "fr.mul.three"], ["w.fr.mul"]),
  ...W(["dec.add1", "dec.add2", "dec.sub1", "dec.sub2"], ["w.dec.as"]),
  ...W(["dec.mul.dn", "dec.mul.nd", "dec.mul.dd", "dec.mul.dn1", "dec.mul.dn2", "dec.mul.nd1", "dec.mul.nd2", "dec.mul.ddx"], ["w.dec.mul"]),
  ...W(["dec.div.dn", "dec.divnn", "dec.div.dn.e", "dec.div.dn.ne", "dec.div.dn.lt1", "dec.div.dn.z", "dec.div.dn.0"], ["w.dec.div"]),
};
const PROBLEM = /문제|활용|해결/;   // 이야기 문제를 넣을 차시 이름
const wordsOf = (kinds) => [...new Set(kinds.flatMap((k) => WORD_WITH[k] || []))];
/** 이야기 문제 넣기: 성취기준은 그 계산이 있는 차시마다, 교과서 단원은 문제 해결·활용 차시와 확인 차시에 */
function addWords(u, std) {
  if (std) return { ...u, lessons: u.lessons.map((l) => { const w = wordsOf(l.kinds); return w.length ? { ...l, kinds: [...new Set([...l.kinds, ...w])] } : l; }) };
  const w = wordsOf(u.lessons.filter((l) => !isReview(l)).flatMap((l) => l.kinds));
  if (!w.length) return u;
  return { ...u, lessons: u.lessons.map((l) => (isReview(l) || PROBLEM.test(l.name) ? { ...l, kinds: [...new Set([...l.kinds, ...w])] } : l)) };
}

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
  // 6-2 공간과 입체: 어느 방향에서·위·앞·옆에서 본 모양
  "jh62-3": [L("jh62-3:view", "2~3", "어느 방향에서 보았는지, 위·앞·옆에서 본 모양", VIEW)],
  "cj62-2": [L("cj62-2:view", "2~3", "바라본 방향에 따라 보이는 모습, 여러 방향에서 본 모양", VIEW)],
  "cj262-3": [L("cj262-3:view", "2~3", "어느 방향에서 본 모양", VIEW)],
  "ic62-3": [L("ic62-3:view", 2, "어느 방향에서 보았는지", VIEW)],
  // 5-2 합동과 대칭: 점대칭도형
  "jh52-3": [L("jh52-3:psym", "6~7", "점대칭도형과 그 성질", PSYM)],
  "cj52-3": [L("cj52-3:psym", "7~8", "점대칭도형과 그 성질", PSYM)],
  "cj252-3": [L("cj252-3:psym", "6~7", "점대칭도형과 그 성질", PSYM)],
  "ic52-3": [L("ic52-3:psym", "7~9", "점대칭도형과 그 성질", PSYM)],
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
  "4수03-06": CIRC_R, "6수03-09": [...CUBES, "g.cubes.top"], "6수03-10": ["g.cubes.top", "g.view"],
  "6수03-01": ["g.cong"], "6수03-02": ["g.sym", "g.psym"], "6수03-04": ["g.net"], "6수04-02": ["g.band", "g.pie"], "4수04-01": ["g.pic", "g.bar"], "6수03-05": ["solid.count"], "6수03-06": ["g.pnet"], "6수03-08": ["g.cnet"], "4수04-02": ["g.lineg"],
  // 6-2 공간과 입체: 위에서 본 모양에 수를 쓴 쌓기나무
  "jh62-3:count": ["g.cubes.top"], "cj62-2:count": ["g.cubes.top"], "cj262-3:count": ["g.cubes.top"], "ic62-3:count": ["g.cubes.top"],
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
        if (!changed) return addWords(u, g.std);
        const body = lessons.filter((l) => !isReview(l)), rv = lessons.filter(isReview);
        if (more.length) body.sort(byNo);
        const all = [...new Set(body.flatMap((l) => l.kinds))];
        lessons = [...body, ...rv.map((l) => ({ ...l, kinds: all }))];
        return addWords({ ...u, lessons }, g.std);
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
