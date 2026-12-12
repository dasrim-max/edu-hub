// 실행: node tools/kongi/test-quick.mjs — 콩이 메모(폰)·콩이 직접 넣기의 한 줄 읽기
import assert from "node:assert/strict";
import { quickTodo } from "./quick.mjs";
const today = new Date(2026, 11, 7); // 2026-12-07(월)
const cases = [
  ["내일 3시 학년협의회", { title: "학년협의회", due: "2026-12-08", time: "15:00" }],
  ["12월 10일까지 알레르기 조사서 제출", { title: "알레르기 조사서 제출", due: "2026-12-10", time: null }],
  ["다음 주 화 오전 10시 연수 시청각실", { due: "2026-12-15", time: "10:00", place: "시청각실" }],
  ["중요 생기부 점검", { title: "생기부 점검", due: null, pri: 1 }],
  ["우유 급식 신청서 걷기", { title: "우유 급식 신청서 걷기", due: null, time: null }],
];
let ok = 0;
for (const [t, want] of cases) {
  const got = quickTodo(t, today);
  for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${t} → ${k}: ${got[k]}`);
  ok++;
}
console.log(`quick: ${ok}/${cases.length} 통과`);
