// 문제 꾸러미 가져오기·세트 문제 시험: node --test packages/shared/quiz-import.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { rowsToItems, parseTsv, TEMPLATE_CSV, MAX_ITEMS } from "./quiz-import.js";
import { normPack, makeQuestion, setQuestion, isRight, publicQuestion, answerText, packLabel, cleanAnswer } from "./quiz.js";
import { parseCsv } from "./util.js";

test("쌤허브 양식(CSV)을 그대로 읽음", () => {
  const { items, problems } = rowsToItems(parseCsv(TEMPLATE_CSV.replace(/^\ufeff/, "")));
  assert.deepEqual(problems, []);
  assert.deepEqual(items, [
    { kind: "short", prompt: "우리나라에서 가장 높은 산은?", answers: ["백두산", "백두"] },
    { kind: "choice", prompt: "동해와 접하지 않은 도는?", choices: ["강원도", "경상북도", "전라남도", "경상남도"], answers: ["전라남도"] },
    { kind: "ox", prompt: "독도는 우리나라 가장 동쪽 끝 섬이다.", answers: ["O"] },
  ]);
});

test("붙여 넣은 표(탭)·제목 없는 표·종류 비움·번호/동그라미 정답·고칠 줄", () => {
  const rows = parseTsv("물이 얼면 부피는?\t늘어난다\t줄어든다\t\t\t\t③\n\t\t\t\t\t\t\n고체는?\t얼음\t물\t\t\t\t①\n지구는 둥글다\t\t\t\t\t\t○\n빈 정답\t\t\t\t\t\t\n수도는?\t\t\t\t\t\t서울|서울특별시");
  const fixed = rows.map((r) => ["", ...r]);   // 제목 없는 양식: 첫 칸이 종류(비움)
  const { items, problems } = rowsToItems(fixed);
  assert.deepEqual(items.map((i) => i.kind), ["choice", "ox", "short"]);
  assert.deepEqual(items[0].answers, ["얼음"]);
  assert.deepEqual(items[1].answers, ["O"]);
  assert.deepEqual(items[2].answers, ["서울", "서울특별시"]);
  assert.deepEqual(problems.map((p) => [p.row, p.msg]), [[1, "정답이 보기에 없어요(보기 글자나 번호로 적어 주세요)"], [5, "정답이 없어요"]]);   // 1줄: 보기 2개인데 ③
});

test("제목 줄 칸 순서를 따름, 100문제까지", () => {
  const rows = [["문제", "정답", "종류"], ["1+1 은?", "2", "단답"], ["하늘은 파랗다", "X", "OX"]];
  assert.deepEqual(rowsToItems(rows).items, [{ kind: "short", prompt: "1+1 은?", answers: ["2"] }, { kind: "ox", prompt: "하늘은 파랗다", answers: ["X"] }]);
  const many = [["문제", "정답"], ...Array.from({ length: 105 }, (_, i) => [`문제 ${i}`, "답"])];
  const r = rowsToItems(many);
  assert.equal(r.items.length, MAX_ITEMS);
  assert.match(r.problems[0].msg, /100문제까지/);
});

test("세트 문제: 단답 채점(띄어쓰기·대소문자 무시)·객관식·OX, 학생에게 정답 안 보냄", () => {
  const id = "11111111-1111-4111-8111-111111111111", bad = "x";
  const p = normPack({ sets: [id, bad, id] });
  assert.deepEqual(p, { v: 2, sets: [id] });
  assert.equal(packLabel(p), "내 문제 세트 1개");
  const sets = { [id]: rowsToItems(parseCsv(TEMPLATE_CSV.replace(/^\ufeff/, ""))).items };
  let s = 3; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const q = makeQuestion(p, rnd, { sets });
    seen.add(q.k);
    const pub = publicQuestion(q, 1);
    assert.ok(!("a" in pub) && pub.s === q.t, q.k);
    assert.ok(isRight(q, q.f === "text" ? cleanAnswer(` ${q.a[0].toUpperCase()} `) : q.a), q.k);
    assert.ok(answerText(q).length > 0);
  }
  assert.deepEqual([...seen].sort(), ["set.choice", "set.ox", "set.short"]);
  const short = setQuestion({ kind: "short", prompt: "산", answers: ["백두 산", "Mt. Baekdu"] });
  assert.ok(isRight(short, "백두산") && isRight(short, "mt.baekdu") && !isRight(short, "한라산") && !isRight(short, ""));
  const mixed = { v: 2, lessons: ["cj51-5:a1"], sets: [id] }, ks = new Set();
  for (let i = 0; i < 40; i++) ks.add(makeQuestion(mixed, rnd, { sets }).k.startsWith("set.") ? "set" : "math");
  assert.deepEqual([...ks].sort(), ["math", "set"]);   // 수학 차시와 섞임
  assert.ok(!makeQuestion({ v: 2, sets: [id] }, rnd).k.startsWith("set."));   // 세트 문제를 못 받으면 기본 수학 문제
});
