// 쌤허브 문제 만들기: 단원·차시 표(코드 안, DB 아님). 2022 개정 교육과정 국정 수학 1~2학년, 셈(덧셈·뺄셈·곱셈) 단원만.
// 차시마다 교과서 문제를 옮기지 않고 "문제 유형"(quiz-kinds.js 의 id)만 정한다. kinds 가 빈 차시(도입·모으기와 가르기·놀이 등)는
// 숫자로 답하는 문제가 없어 고르기 화면에 나오지 않는다.
// id 는 저장되므로 차시 번호가 바뀌어도 그대로 둔다(번호는 no 만 고친다).
// checked: 운영 교사가 교사용 지도서 차례로 확인한 단원이면 true. false 인 단원은 조사 자료로 만든 초안이다(docs/문제-만들기-공통.md 2장).
// 서버 사본: supabase/functions/_shared/quiz-curriculum.js (똑같아야 함)

const L = (id, no, name, kinds = []) => ({ id, no, name, kinds });

export const CURRICULUM = [
  { grade: 1, sems: [
    { sem: 1, units: [
      { id: "m11-3", no: 3, name: "덧셈과 뺄셈", checked: false, lessons: [
        L("m11-3:gather", 2, "모으기와 가르기"),
        L("m11-3:add", 3, "덧셈 알아보기·하기", ["add.le9"]),
        L("m11-3:sub", 5, "뺄셈 알아보기·하기", ["sub.le9"]),
        L("m11-3:zero", 7, "0이 있는 덧셈과 뺄셈", ["add.zero", "sub.zero"]),
        L("m11-3:mix", 8, "덧셈과 뺄셈 하기", ["add.le9", "sub.le9"]),
      ] },
    ] },
    { sem: 2, units: [
      { id: "m12-2", no: 2, name: "덧셈과 뺄셈(1)", checked: false, lessons: [
        L("m12-2:n3", 2, "세 수의 덧셈과 뺄셈", ["n3.le9"]),
        L("m12-2:make10", 3, "10이 되는 더하기", ["add.make10"]),
        L("m12-2:from10", 4, "10에서 빼기", ["sub.from10"]),
        L("m12-2:add3", 5, "10을 만들어 세 수 더하기", ["add.3n.10"]),
      ] },
      { id: "m12-4", no: 4, name: "덧셈과 뺄셈(2)", checked: false, lessons: [
        L("m12-4:add", 2, "받아올림이 있는 (몇)+(몇)", ["add.1d.carry"]),
        L("m12-4:sub", 4, "받아내림이 있는 (십몇)−(몇)", ["sub.teen.borrow"]),
      ] },
      { id: "m12-6", no: 6, name: "덧셈과 뺄셈(3)", checked: false, lessons: [
        L("m12-6:add1", 2, "(몇십몇)+(몇)", ["add.2d1d"]),
        L("m12-6:add2", 3, "(몇십)+(몇십), (몇십몇)+(몇십몇)", ["add.tens", "add.2d2d"]),
        L("m12-6:sub1", 4, "(몇십몇)−(몇)", ["sub.2d1d"]),
        L("m12-6:sub2", 5, "(몇십)−(몇십), (몇십몇)−(몇십몇)", ["sub.tens", "sub.2d2d"]),
      ] },
    ] },
  ] },
  { grade: 2, sems: [
    { sem: 1, units: [
      { id: "m21-3", no: 3, name: "덧셈과 뺄셈", checked: false, lessons: [
        L("m21-3:add1", 2, "여러 가지 방법으로 덧셈하기(1)", ["add.2d1d.carry"]),
        L("m21-3:add2", 3, "여러 가지 방법으로 덧셈하기(2)", ["add.2d2d.carry"]),
        L("m21-3:add3", 5, "덧셈하기", ["add.2d2d.carry", "add.2d2d.carry2"]),
        L("m21-3:sub1", 6, "여러 가지 방법으로 뺄셈하기(1)", ["sub.tens1d", "sub.2d1d.borrow"]),
        L("m21-3:sub2", 7, "여러 가지 방법으로 뺄셈하기(2)", ["sub.tens2d", "sub.2d2d.borrow"]),
        L("m21-3:sub3", 9, "뺄셈하기", ["sub.2d2d.borrow"]),
        L("m21-3:n3", 10, "세 수의 계산", ["n3.2d"]),
        L("m21-3:rel", 11, "덧셈과 뺄셈의 관계"),
        L("m21-3:box", 12, "□가 있는 식"),
      ] },
      { id: "m21-6", no: 6, name: "곱셈", checked: false, lessons: [
        L("m21-6:count", 2, "여러 가지 방법으로 세기·묶어 세기"),
        L("m21-6:times", 4, "몇의 몇 배", ["mul.intro"]),
        L("m21-6:expr", 5, "곱셈식", ["mul.intro"]),
      ] },
    ] },
    { sem: 2, units: [
      { id: "m22-2", no: 2, name: "곱셈구구", checked: false, lessons: [
        L("m22-2:d2", 2, "2단", ["mul.2"]),
        L("m22-2:d5", 3, "5단", ["mul.5"]),
        L("m22-2:d36", 4, "3단, 6단", ["mul.3", "mul.6"]),
        L("m22-2:d48", 5, "4단, 8단", ["mul.4", "mul.8"]),
        L("m22-2:d7", 6, "7단", ["mul.7"]),
        L("m22-2:d9", 7, "9단", ["mul.9"]),
        L("m22-2:d10", 9, "1단과 0의 곱", ["mul.1", "mul.0"]),
        L("m22-2:table", 10, "곱셈표", ["mul.all"]),
      ] },
    ] },
  ] },
];
