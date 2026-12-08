import { suggestTodo } from "./deadline.mjs";
const today = new Date(2026, 11, 7);
console.log("today weekday", "일월화수목금토"[today.getDay()]);
const cases = [
 ["26.12.2 알레르기 안내\n김준희\n학부모 알레르기 조사서를 12월 10일(목)까지 행정실로 제출해 주세요.", "2026-12-10"],
 ["[사회자 모집] 위로와 울림 연수\n이은진\n연수 일시: 12. 18.(금) 15:00\n신청은 12. 11.(금) 17시까지 회신 바랍니다.", "2026-12-11"],
 ["관내전보 가실분들 구글 시트 공유 드립니당\n금요일까지 입력 부탁드려요", "2026-12-11"],
 ["2027학년도 교육과정 설문\n설문 기간: 12.8.(화)~12.15.(화)\n많은 참여 바랍니다.", "2026-12-15"],
 ["학생 휴대전화 분실물 안내\n분실물 보관 중입니다.", null],
 ["생기부 점검 일정\n1차 점검 2027. 1. 8. 까지 완료", "2027-01-08"],
 ["성적 입력 마감: 12/22 오후 4시", "2026-12-22"],
 ["내일 오전 10시까지 회신 부탁드립니다", "2026-12-08"],
 ["다음 주 수요일까지 제출", "2026-12-16"],
 ["평균 3.5점 이상인 학생 명단", null],
 ["방과후 강사 계약 서류 이번 주 중으로 제출", "2026-12-11"],
 ["1월 5일(화)까지 겨울방학 계획서 제출", "2027-01-05"],
];
let ok = 0;
for (const [t, want] of cases) {
  const r = suggestTodo(t, today);
  const pass = r.due === want; ok += pass;
  console.log(pass ? "OK  " : "FAIL", JSON.stringify({ title: r.title, due: r.due, time: r.time, sure: r.sure }), pass ? "" : "want " + want, pass ? "" : JSON.stringify(r.candidates));
}
console.log(ok + "/" + cases.length);
const kinds = [
 ["학생 휴대전화 분실물 안내\n3층 교무실에 보관 중입니다.", "info"],
 ["갤럭시 스마트워치 찾습니다.\n보신 분은 연락 주세요", "info"],
 ["선생님 좋은 아침입니다. 오늘도 힘내세요!", "info"],
 ["다면평가연수자료입니다. 살펴봐주시기 바랍니다.", "todo"],
 ["샘 아뜰리에 무대 배치도 수합되었으면 보내주세요", "todo"],
 ["다문화이해교육연수 이수 실적 입력 안내\n12월 12일까지 입력 바랍니다", "due"],
];
let ok2=0;
for (const [t,want] of kinds){const r=suggestTodo(t,today);const pass=r.kind===want;ok2+=pass;console.log(pass?"OK  ":"FAIL",r.kind,"|",r.title);}
console.log("kind "+ok2+"/"+kinds.length);
const pick = "선생님 좋은 아침입니다.\n스파이크 프라임 배우러 가고 싶어요\n1. 16일 수요일 오후 시간 가능하실까요? 어려우시면 23일, 30일 수요일 모두 가능합니다.\n2. 1,2,5,6반 배우러 갈거에요\n살펴보시고 연락주세요.";
const r = suggestTodo(pick, today);
console.log(r.kind, "|", r.title, "|", r.options.map(o=>o.date+" "+o.match).join(" / "));
for (const t of ["서류는 3일 이내 제출", "20일까지 입력 바랍니다", "12월 1일~3일"]) { const x=suggestTodo(t,today); console.log(t,"→",x.kind,x.due); }
