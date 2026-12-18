// 쌤허브 문제 만들기: 단원·차시 표(코드 안, DB 아님). 2022 개정 교육과정 국정 수학 1~2학년, 셈(덧셈·뺄셈·곱셈) 단원만.
// 근거: 운영 교사가 준 학기별 "수학과 진도표"(2026-12-18 확인, 단원·차시 번호·주제). docs/문제-만들기-공통.md 2장.
// 차시마다 교과서 문제를 옮기지 않고 "문제 유형"(quiz-kinds.js 의 id)만 정한다.
// kinds 가 빈 차시(모으기와 가르기·몇의 몇 배·□가 있는 식 등)는 숫자로 답하는 문제가 아직 없어 고르기 화면에 나오지 않는다(다음 단계).
// "수학이랑 확인해요"(REVIEW)는 그 단원 다른 차시의 유형을 모두 섞어 낸다.
// id 는 저장되므로 차시 번호가 바뀌어도 그대로 둔다(번호는 no 만 고친다). no 는 진도표 그대로의 글자("6~7").
// checked: 운영 교사가 진도표로 확인한 단원이면 true(아니면 고르기 화면에 "초안" 배지).
// 서버 사본: supabase/functions/_shared/quiz-curriculum.js (똑같아야 함)

const REVIEW = "review";
const L = (id, no, name, kinds = []) => ({ id, no: String(no), name, kinds });
const R = (id, no) => L(id, no, "수학이랑 확인해요 (단원 섞어서)", REVIEW);

/** 단원: REVIEW 차시에 단원의 다른 유형을 모두 넣는다 */
function U(id, no, name, lessons) {
  const all = [...new Set(lessons.flatMap((l) => (l.kinds === REVIEW ? [] : l.kinds)))];
  return { id, no, name, checked: true, lessons: lessons.map((l) => (l.kinds === REVIEW ? { ...l, kinds: all } : l)) };
}

export const CURRICULUM = [
  { grade: 1, sems: [
    { sem: 1, units: [
      U("m11-3", 3, "덧셈과 뺄셈", [
        L("m11-3:gather", "2~3", "모으기와 가르기"),
        L("m11-3:add1", 5, "덧셈을 알아볼까요", ["add.le9"]),
        L("m11-3:add2", "6~7", "덧셈을 해 볼까요", ["add.le9"]),
        L("m11-3:sub1", 8, "뺄셈을 알아볼까요", ["sub.le9"]),
        L("m11-3:sub2", "9~10", "뺄셈을 해 볼까요", ["sub.le9"]),
        L("m11-3:zero", 11, "0이 있는 덧셈과 뺄셈", ["add.zero", "sub.zero"]),
        L("m11-3:mix", 12, "덧셈과 뺄셈을 해 볼까요", ["add.le9", "sub.le9"]),
        R("m11-3:review", 13),
      ]),
    ] },
    { sem: 2, units: [
      U("m12-2", 2, "덧셈과 뺄셈(1)", [
        L("m12-2:add3", 2, "세 수의 덧셈", ["add.3n.le9"]),
        L("m12-2:sub3", 3, "세 수의 뺄셈", ["sub.3n.le9"]),
        L("m12-2:make10", "4~5", "10이 되는 더하기", ["add.make10"]),
        L("m12-2:from10", 6, "10에서 빼기", ["sub.from10"]),
        L("m12-2:with10", "7~8", "10을 만들어 더하기", ["add.3n.10"]),
        R("m12-2:review", 9),
      ]),
      U("m12-4", 4, "덧셈과 뺄셈(2)", [
        L("m12-4:add1", 2, "덧셈을 알아볼까요", ["add.1d.carry"]),
        L("m12-4:add2", "3~4", "덧셈을 해 볼까요", ["add.1d.carry"]),
        L("m12-4:add3", 5, "여러 가지 덧셈", ["add.1d.carry"]),
        L("m12-4:sub1", 6, "뺄셈을 알아볼까요", ["sub.teen.borrow"]),
        L("m12-4:sub2", "7~8", "뺄셈을 해 볼까요", ["sub.teen.borrow"]),
        L("m12-4:sub3", 9, "여러 가지 뺄셈", ["sub.teen.borrow"]),
        R("m12-4:review", 10),
      ]),
      U("m12-6", 6, "덧셈과 뺄셈(3)", [
        L("m12-6:add", "2~3", "덧셈을 알아볼까요", ["add.2d1d", "add.tens", "add.2d2d"]),
        L("m12-6:sub", "4~5", "뺄셈을 알아볼까요", ["sub.2d1d", "sub.tens", "sub.2d2d"]),
        L("m12-6:mix", "6~7", "덧셈과 뺄셈을 해 볼까요", ["add.2d1d", "add.tens", "add.2d2d", "sub.2d1d", "sub.tens", "sub.2d2d"]),
        R("m12-6:review", 8),
      ]),
    ] },
  ] },
  { grade: 2, sems: [
    { sem: 1, units: [
      U("m21-3", 3, "덧셈과 뺄셈", [
        L("m21-3:add1", 2, "여러 가지 방법으로 덧셈(1)", ["add.2d1d.carry"]),
        L("m21-3:add2", "3~4", "여러 가지 방법으로 덧셈(2)", ["add.2d2d.carry", "add.2d2d.carry2"]),
        L("m21-3:add3", 5, "덧셈을 해 볼까요", ["add.2d1d.carry", "add.2d2d.carry", "add.2d2d.carry2"]),
        L("m21-3:sub1", 6, "여러 가지 방법으로 뺄셈(1)", ["sub.tens1d", "sub.2d1d.borrow"]),
        L("m21-3:sub2", "7~8", "여러 가지 방법으로 뺄셈(2)", ["sub.tens2d", "sub.2d2d.borrow"]),
        L("m21-3:sub3", 9, "뺄셈을 해 볼까요", ["sub.tens1d", "sub.2d1d.borrow", "sub.tens2d", "sub.2d2d.borrow"]),
        L("m21-3:n3", 10, "세 수의 계산", ["n3.2d"]),
        L("m21-3:rel", 11, "덧셈과 뺄셈의 관계"),
        L("m21-3:box", 12, "□가 사용된 식"),
        R("m21-3:review", 13),
      ]),
      U("m21-6", 6, "곱셈", [
        L("m21-6:count", "2~3", "여러 가지 방법으로 세기·묶어 세기"),
        L("m21-6:times", "4~5", "몇의 몇 배"),
        L("m21-6:mul", 6, "곱셈을 알아볼까요", ["mul.intro"]),
        L("m21-6:expr", 7, "곱셈식으로 나타내 볼까요", ["mul.intro"]),
        R("m21-6:review", 8),
      ]),
    ] },
    { sem: 2, units: [
      U("m22-2", 2, "곱셈구구", [
        L("m22-2:d2", 2, "2단", ["mul.2"]),
        L("m22-2:d5", 3, "5단", ["mul.5"]),
        L("m22-2:d36", 4, "3단, 6단", ["mul.3", "mul.6"]),
        L("m22-2:d48", 5, "4단, 8단", ["mul.4", "mul.8"]),
        L("m22-2:d7", 6, "7단", ["mul.7"]),
        L("m22-2:d9", 7, "9단", ["mul.9"]),
        L("m22-2:d10", 8, "1단과 0의 곱", ["mul.1", "mul.0"]),
        L("m22-2:table", 9, "곱셈표 만들기", ["mul.all"]),
        L("m22-2:solve", 10, "곱셈구구로 문제 해결"),
        R("m22-2:review", 11),
      ]),
    ] },
  ] },
];
