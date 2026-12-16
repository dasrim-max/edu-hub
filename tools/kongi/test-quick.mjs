// 실행: node tools/kongi/test-quick.mjs — 콩이 메모(폰)·콩이 직접 넣기의 한 줄 읽기
import assert from "node:assert/strict";
import { quickTodo, isPerson, toWho, submitLine } from "./quick.mjs";
const today = new Date(2026, 11, 7); // 2026-12-07(월)
const cases = [
  ["내일 3시 학년협의회", { title: "학년협의회", due: "2026-12-08", time: "15:00" }],
  ["12월 10일까지 알레르기 조사서 제출", { title: "알레르기 조사서 제출", due: "2026-12-10", time: null }],
  ["다음 주 화 오전 10시 연수 시청각실", { due: "2026-12-15", time: "10:00", place: "시청각실" }],
  ["중요 생기부 점검", { title: "생기부 점검", due: null, pri: 1 }],
  ["우유 급식 신청서 걷기", { title: "우유 급식 신청서 걷기", due: null, time: null }],
  ["방송부 예산 정리해서 제출 이은진 부장 내일까지", { title: "방송부 예산 정리해서 제출", due: "2026-12-08", place: "이은진 부장" }],
  ["교무부장님께 시간표 제출 금요일까지", { title: "시간표 제출", place: "교무부장" }],
  ["이은진 선생님에게 회신 내일", { title: "이은진 선생님 회신", place: "이은진 선생님" }],
  ["제출 서류 정리", { title: "제출 서류 정리", place: null }],
  ["3시 시청각실 학년협의회 제출", { place: "시청각실" }],
  ["보고서 제출 교무실 내일까지", { title: "보고서 제출", place: "교무실", due: "2026-12-08" }],
  ["방송부 예산 교무실로 제출", { title: "방송부 예산 제출", place: "교무실" }],
  ["이은진에게 회신서 보내기", { title: "회신서 보내기", place: "이은진" }],
  ["제출장소 행정실 12월 10일까지 통장 사본", { title: "통장 사본", place: "행정실", due: "2026-12-10" }],
  ["생활기록부 점검표 교무부 제출해주세요", { title: "생활기록부 점검표 제출", place: "교무부" }],
  ["예산안 제출 이은진", { title: "예산안 제출", place: "이은진" }],
  ["학생 명부 제출", { title: "학생 명부 제출", place: null }],
  ["보고서 메일로 제출", { place: null }],
  ["보고서 제출 완료", { title: "보고서 제출 완료", place: null }],
  ["12월 10일까지 알레르기 조사서 제출", { place: null }],
  ["27년도 방송부예산 제출 엑셀파일 제출 12월 15일까지 이은진부장", { place: "이은진부장", due: "2026-12-15" }],
  ["12월 15일까지 이은진부장에게 방송부예산 엑셀파일 제출", { place: "이은진부장", title: "방송부예산 엑셀파일 제출" }],
  ["12.11까지 김부장 제출", { place: "김부장", due: "2026-12-11" }],
  ["15일까지 교무부장에게 제출", { place: "교무부장" }],
  // 2026-12-16: "○○으로 보내주세요" → 이름 "… 제출", 제출처 ○○ · 목록 번호 빼기 · 문서 이름이 사람 이름으로 붙지 않게
  ["7. 장애인학대 성범죄 신고 연수 이수증 2반으로 보내주세요.", { title: "장애인학대 성범죄 신고 연수 이수증 제출", place: "2반" }],
  ["계획서 교무부장님께 보내주세요", { title: "계획서 제출", place: "교무부장" }],
  ["사진 보내주세요", { title: "사진 보내기", place: null }],
  ["이수증 메일로 보내주세요", { place: null }],
  // 수정 102: 교실이 이름(영상·작품 제목)의 일부일 때는 장소가 아님
  ["2-1 음악이 흐르는 교실 방송", { title: "2-1 음악이 흐르는 교실 방송", place: null }],
  ["「음악이 흐르는 교실」 방송 내일", { title: "「음악이 흐르는 교실」 방송", place: null }],
  ["교실 청소", { title: "교실 청소", place: null }],
  ["2-1 교실 청소", { title: "청소", place: "2-1 교실" }],
  ["본관 2층 교실에서 회의", { title: "회의", place: "본관 2층 교실" }],
  // 수정 103: 쉼표로 나눠 적기(순서 상관없음)
  ["2-1 음악이 흐르는 교실 방송, 내일 3시, 방송실", { title: "2-1 음악이 흐르는 교실 방송", due: "2026-12-08", time: "15:00", place: "방송실" }],
  ["방송실, 내일 3시, 2-1 음악이 흐르는 교실 방송", { title: "2-1 음악이 흐르는 교실 방송", due: "2026-12-08", place: "방송실" }],
  ["계획서 제출, 이은진 부장, 금요일까지", { title: "계획서 제출", place: "이은진 부장", due: "2026-12-11" }],
  ["알레르기 조사서, 동의서 제출 12월 10일까지", { title: "알레르기 조사서, 동의서 제출", due: "2026-12-10", place: null }],
  ["사과, 배, 귤 사기 내일", { title: "사과, 배, 귤 사기", place: null }],
];
let ok = 0;
for (const [t, want] of cases) {
  const got = quickTodo(t, today);
  for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${t} → ${k}: ${got[k]}`);
  ok++;
}
assert.equal(toWho("이은진 부장"), "에게"); assert.equal(toWho("교감님"), "께"); assert.equal(toWho("교무실"), "에"); assert.ok(!isPerson("시청각실"));
assert.equal(submitLine("이은진 부장", "방송부 예산 정리해서 제출"), "제출처: 이은진 부장"); assert.equal(submitLine("교무실", "보고서 제출"), "제출처: 교무실"); assert.equal(submitLine("이은진", "예산안 제출"), "제출처: 이은진"); assert.equal(submitLine("시청각실", "학년협의회"), "");
console.log(`quick: ${ok}/${cases.length} 통과`);
